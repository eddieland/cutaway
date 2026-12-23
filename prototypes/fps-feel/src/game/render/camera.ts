// The first-person camera rig: how movement and gunfire read on screen.
//
// Two rules shape everything here. First, mouse look has no latency: game.viewYaw and game.viewPitch go to the camera
// raw every rendered frame, and every effect is an additive offset on top that always returns to zero. Second, every
// effect is a function of real time, never of frame count: each one is a second-order system advanced by its exact
// closed-form solution, so the rig looks identical at 60 and at 240 Hz and survives any frame hitch.
//
// Three shapes cover every effect (numbers from docs/FEEL.md section 4):
//   follow  a critically damped spring chasing a target (FOV, wall-run roll, lean): no overshoot, no snap.
//   punch   an overdamped spring kicked by an impulse (recoil, damage flinch): fast attack, slow release, stacks.
//   bounce  a lightly underdamped spring kicked by an impulse (landing, jump, mantle): dips, returns, settles once.
//
// Nothing here writes to the simulation, uses world.rng, or allocates per frame. No three import: the rig only touches
// the camera through the Game contract, which also lets it run headless under a test.

import { clamp, rngMake, rngNext, saturate } from '../../sim/math.ts'
import {
    GRAPPLE_ATTACHED,
    WEAPON_COUNT,
    WEAPON_KICKSHOT,
    WEAPON_LANCE,
    WEAPON_STITCH,
    WEAPON_THUMPER,
} from '../../sim/types.ts'
import type { SimEvent } from '../../sim/types.ts'
import type { Frame, Game, System } from '../api.ts'

const DEG = Math.PI / 180
const TAU = Math.PI * 2

// ---- springs --------------------------------------------------------------------------------------------------------

type Spring = { x: number; v: number }

const makeSpring = (): Spring => ({ x: 0, v: 0 })

/** Rate of a critically damped spring that covers 90% of a step in `ms`: (1 + wt) e^-wt = 0.1 at wt = 3.89. */
const rate90 = (ms: number): number => 3890 / ms

/** Exact step of a critically damped spring toward `goal`. Stable for any dt. */
function follow(s: Spring, goal: number, w: number, dt: number): void {
    const y = s.x - goal
    const c = s.v + w * y
    const e = Math.exp(-w * dt)
    s.x = goal + (y + c * dt) * e
    s.v = (s.v - c * w * dt) * e
}

/** An overdamped spring to zero, as its two decay rates: r1 is the slow release, r2 the fast attack. */
type Punch = { r1: number; r2: number; gain: number }

/**
 * The punch whose impulse response peaks at `peakMs` and is back to a tenth of the peak at `tenthMs`. `gain` is the
 * velocity impulse that makes the peak exactly 1. The response is (e^-r1 t - e^-r2 t), a critically damped spring's
 * t e^-wt pulled apart into separate attack and release times; a tenth-to-peak ratio under 4.9 is not reachable
 * without overshoot and falls back to nearly critical.
 */
function makePunch(peakMs: number, tenthMs: number): Punch {
    const tp = peakMs / 1000
    const t10 = tenthMs / 1000
    let lo = Math.log(1.02)
    let hi = Math.log(1e5)
    for (let i = 0; i < 60; i++) {
        const mid = (lo + hi) / 2
        const k = Math.exp(mid)
        const r1 = mid / ((k - 1) * tp)
        const peak = Math.exp(-r1 * tp) - Math.exp(-r1 * k * tp)
        const late = Math.exp(-r1 * t10) - Math.exp(-r1 * k * t10)
        if (late < 0.1 * peak) lo = mid
        else hi = mid
    }
    const k = Math.exp(lo)
    const r1 = lo / ((k - 1) * tp)
    const r2 = r1 * k
    return { r1, r2, gain: (r2 - r1) / (Math.exp(-r1 * tp) - Math.exp(-r2 * tp)) }
}

/** Exact step of a punch, given e1 = e^(-r1 dt) and e2 = e^(-r2 dt) (shared by the springs of one weapon). */
function stepPunch(s: Spring, p: Punch, e1: number, e2: number): void {
    const c1 = (s.v + p.r2 * s.x) / (p.r2 - p.r1)
    const c2 = s.x - c1
    s.x = c1 * e1 + c2 * e2
    s.v = -p.r1 * c1 * e1 - p.r2 * c2 * e2
}

/** An underdamped spring to zero: decay rate `a`, ringing at `wd` rad/s. */
type Bounce = { a: number; wd: number; w2: number; gain: number }

/**
 * The bounce whose impulse response peaks at `peakMs` and first crosses zero at `zeroMs`. `gain` is the velocity
 * impulse that makes the first peak exactly 1. The small rebound past zero is the point: it reads as a body settling.
 */
function makeBounce(peakMs: number, zeroMs: number): Bounce {
    const tp = peakMs / 1000
    const wd = Math.PI / (zeroMs / 1000)
    const a = wd / Math.tan(wd * tp)
    return { a, wd, w2: a * a + wd * wd, gain: wd / (Math.exp(-a * tp) * Math.sin(wd * tp)) }
}

/** Exact step of a bounce, given e = e^(-a dt), c = cos(wd dt), sn = sin(wd dt). */
function stepBounce(s: Spring, b: Bounce, e: number, c: number, sn: number): void {
    const y = s.x
    const v = s.v
    s.x = e * (y * c + ((v + b.a * y) / b.wd) * sn)
    s.v = e * (v * c - ((b.a * v + b.w2 * y) / b.wd) * sn)
}

// ---- noise for the shake --------------------------------------------------------------------------------------------

function lattice(i: number, seed: number): number {
    let h = Math.imul(i ^ seed, 0x9e3779b1)
    h ^= h >>> 15
    h = Math.imul(h, 0x85ebca6b)
    h ^= h >>> 13
    return (h >>> 0) / 2147483648 - 1
}

/** Smooth value noise in -1..1 with one lattice point per unit of t. Sampled over time, so frame rate cannot leak. */
function noise(t: number, seed: number): number {
    const i = Math.floor(t)
    const f = t - i
    const a = lattice(i, seed)
    return a + (lattice(i + 1, seed) - a) * f * f * (3 - 2 * f)
}

// ---- tuning: docs/FEEL.md section 4. "OURS" marks what the specification leaves open. -------------------------------

// Field of view, in horizontal degrees at 16:9 (4.4).
const FOV_SPEED_DEG = 14
const FOV_SPEED_START = 9 // m/s: nothing at run speed
const FOV_SPEED_RANGE = 15 // full at 24 m/s
const FOV_SPEED_RATE = 2 / 0.18 // critically damped with the mean lag of FEEL's 180 ms exponential, minus its snap
const FOV_FALL_WEIGHT = 0.6 // OURS: vertical speed counts for less, so a jump arc does not pump the lens
const FOV_SLIDE_DEG = 4
const FOV_SLIDE_IN = rate90(150)
const FOV_SLIDE_OUT = rate90(250)
const FOV_GRAPPLE_DEG = 3
const FOV_GRAPPLE_IN = rate90(120)
const FOV_GRAPPLE_OUT = rate90(300)
const FOV_EFFECTS_MAX_DEG = 18
const FOV_MAX_DEG = 140
const FOV_CHARGE_DEG = 2 // the Lance narrows the view while it charges (4.1)
const FOV_CHARGE_RATE = rate90(80)
const FOV_PUNCH_RATE = 4.9 / 0.16 // t e^-wt is under a tenth of its peak after 160 ms
const FOV_PUNCH_GAIN = FOV_PUNCH_RATE * Math.E // velocity impulse for a peak of 1

// Roll (4.4). Positive roll is three's +Z rotation: the head leans left.
const WALL_ROLL_DEG = 12
const WALL_ROLL_IN = rate90(140)
const WALL_ROLL_OUT = rate90(220)
const LEAN_DEG_PER_MPS = 0.19
const LEAN_MAX_DEG = 2.5
const LEAN_RATE = 18 // OURS: velocity already ramps over 14 ticks, the spring only rounds the corners
const SLIDE_STEER_DEG = 4
const SLIDE_REST_DEG = 1.5 // OURS: a slide rests on one hip, so it never reads as a crouch walk
const GRAPPLE_BANK_DEG = 6 // OURS: bank into the swing as the anchor moves off to one side
const DEATH_ROLL_DEG = 24 // OURS
const DEATH_EYE_M = 0.3 // OURS: the view drops to the deck
const DEATH_RATE = 7

// Landing, jump, slide entry (4.4): one bounce for height and one for pitch, on the same envelope.
const LAND = makeBounce(90, 350) // 90 ms down, 260 ms back, then about 5% of rebound
const LAND_MIN_IMPACT = 4
const LAND_IMPACT_RANGE = 16
const LAND_DIP_MIN_M = 0.04
const LAND_DIP_RANGE_M = 0.26
const LAND_PITCH_DEG = 3
const LAND_SHAKE_IMPACT = 10
const HOP_WINDOW_S = 0.06 // OURS: a jump this soon after landing is a hop, and the legs never finish absorbing
const JUMP_LIFT_M = 0.03 // OURS, like the rest of this block
const DOUBLE_JUMP_LIFT_M = 0.04
const DOUBLE_JUMP_PITCH_DEG = 0.5
const SLIDE_DROP_M = 0.035
const RELEASE_LIFT_M = 0.03
const DIP_LIMIT_M = 0.4 // whatever stacks, the lens stays inside the hull

// Mantle and grapple (OURS): a looser bounce, so the view nods back up as the body comes over the lip.
const HEAVE = makeBounce(80, 230)
const MANTLE_PITCH_DEG = 2.0
const MANTLE_PITCH_PER_REACH_DEG = 2.5 // more at the full 1.3 m reach
const MANTLE_REACH_M = 1.3
const MANTLE_ROLL_DEG = 1.8
const MANTLE_DROP_M = 0.03
const MANTLE_SETTLE_M = 0.025
const TUG_PITCH_DEG = 0.8 // the head lags the chest when the line goes taut
const TUG_TOWARD_DEG = 1.6 // and the view is yanked toward an anchor that is off the crosshair
const TUG_FULL_ERROR = 20 * DEG
const TUG_DROP_M = 0.025

// Bob (4.4).
const BOB_STRIDE_M = 2.6
const BOB_UP_M = 0.022
const BOB_SIDE_M = 0.012
const BOB_ROLL_DEG = 0.35
const BOB_FULL_SPEED = 8.5
const BOB_FADE_START = 11
const BOB_FADE_RANGE = 4
const BOB_RATE_IN = 10
const BOB_RATE_OUT = 22 // leaves faster than it arrives: the first airborne frame is already calm

// Damage (4.4).
const FLINCH = makePunch(90, 440) // 90 ms in, 350 ms out
const FLINCH_BASE_DEG = 2
const FLINCH_PER_DAMAGE_DEG = 0.06
const FLINCH_MAX_DEG = 7
const FLINCH_LOW_HEALTH = 40
const FLINCH_LOW_SCALE = 1.5
const FLINCH_YAW_SHARE = 0.35 // OURS: mostly pitch and roll, which disturb aim least
const FLINCH_ROLL_SHARE = 0.8
const FLINCH_BLIND_SHARE = 0.6 // OURS: a hit from straight above or below still snaps the head back

// Shake (4.2).
const TRAUMA_DECAY = 1.5
const SHAKE_PITCH_DEG = 1.4
const SHAKE_YAW_DEG = 1.4
const SHAKE_ROLL_DEG = 2.4
const SHAKE_HZ = 24
const SHAKE_SLOW_HZ = 9 // OURS: a slower layer under the buzz, so a blast also sways
const SHAKE_SLOW_SHARE = 0.3
const TRAUMA_KICKSHOT_AIR = 0.05
const TRAUMA_EXPLOSION = 0.65
const EXPLOSION_REACH_M = 14
const TRAUMA_HURT = 0.15
const TRAUMA_HURT_PER_DAMAGE = 0.5 / 100
const TRAUMA_LAND_PER_MPS = 0.02
const TRAUMA_LAND_MAX = 0.3
const TRAUMA_KILL = 0.1
const TRAUMA_WALL_JUMP = 0.05
const TRAUMA_GRAPPLE = 0.08
const TRAUMA_CHARGE_FLOOR = 0.1

// Lens stress for the post stack (OURS): spikes, then decays with this time constant.
const CHROMA_DECAY_S = 0.14
const CHROMA_HURT = 0.35
const CHROMA_HURT_PER_DAMAGE = 1 / 60
const CHROMA_EXPLOSION = 0.9
const CHROMA_LANCE = 0.25

// Recoil (4.1). Cosmetic: the simulation aims along the raw view angles, so every kick must come home quickly.
type Kick = {
    upDeg: number
    upChargeDeg: number // more per unit of charge (Lance)
    yawDeg: number // the wander swings within plus or minus this
    rollDeg: number
    punch: Punch
    trauma: number
    traumaCharge: number
    fovPunchDeg: number // OURS for the Kickshot and the Thumper: a blast should hit the lens too
    fovPunchChargeDeg: number
}

const KICKS: Kick[] = []
KICKS[WEAPON_STITCH] = {
    upDeg: 0.5,
    upChargeDeg: 0,
    yawDeg: 0.12,
    rollDeg: 0.1,
    // The release outlasts four shots (one every 75 ms), so a held burst climbs toward STITCH_STACK_MAX_DEG.
    punch: makePunch(16, 300),
    trauma: 0.04,
    traumaCharge: 0,
    fovPunchDeg: 0,
    fovPunchChargeDeg: 0,
}
KICKS[WEAPON_KICKSHOT] = {
    upDeg: 3.2,
    upChargeDeg: 0,
    yawDeg: 0.6,
    rollDeg: 1.0,
    punch: makePunch(25, 320),
    trauma: 0.3,
    traumaCharge: 0,
    fovPunchDeg: 1.5,
    fovPunchChargeDeg: 0,
}
KICKS[WEAPON_THUMPER] = {
    upDeg: 2.2,
    upChargeDeg: 0,
    yawDeg: 0.3,
    rollDeg: 0.8,
    punch: makePunch(30, 380),
    trauma: 0.22,
    traumaCharge: 0,
    fovPunchDeg: 1.0,
    fovPunchChargeDeg: 0,
}
KICKS[WEAPON_LANCE] = {
    upDeg: 1.2,
    upChargeDeg: 2.8,
    yawDeg: 0,
    rollDeg: 0.5,
    punch: makePunch(20, 300),
    trauma: 0.15,
    traumaCharge: 0.25,
    fovPunchDeg: 0,
    fovPunchChargeDeg: 3,
}
const STITCH_STACK_MAX_DEG = 1.8
const BURST_GAP_S = 0.35 // a pause this long starts a new burst, and the wander starts over
const WANDER_STEP = 0.83 // radians of the wander's sine per shot: a slow S through a burst, not white noise
const WANDER_JITTER = 0.35

const MAX_DT = 0.25
const PITCH_LIMIT = Math.PI / 2 - 0.002

export function createCamera(game: Game): System {
    const rng = rngMake(0xfe77071d) // our own generator: feedback never draws from world.rng

    const fovSpeed = makeSpring()
    const fovSlide = makeSpring()
    const fovGrapple = makeSpring()
    const fovCharge = makeSpring()
    const fovPunch = makeSpring()
    const wallRoll = makeSpring()
    const lean = makeSpring()
    const death = makeSpring()
    const dip = makeSpring() // meters
    const nod = makeSpring() // degrees of pitch on the landing envelope
    const heavePitch = makeSpring()
    const heaveYaw = makeSpring()
    const heaveRoll = makeSpring()
    const bobAmount = makeSpring()
    const flinchPitch = makeSpring()
    const flinchYaw = makeSpring()
    const flinchRoll = makeSpring()
    const kickPitch: Spring[] = []
    const kickYaw: Spring[] = []
    const kickRoll: Spring[] = []
    for (let i = 0; i < WEAPON_COUNT; i++) {
        kickPitch.push(makeSpring())
        kickYaw.push(makeSpring())
        kickRoll.push(makeSpring())
    }
    const all: Spring[] = [
        fovSpeed,
        fovSlide,
        fovGrapple,
        fovCharge,
        fovPunch,
        wallRoll,
        lean,
        death,
        dip,
        nod,
        heavePitch,
        heaveYaw,
        heaveRoll,
        bobAmount,
        flinchPitch,
        flinchYaw,
        flinchRoll,
        ...kickPitch,
        ...kickYaw,
        ...kickRoll,
    ]

    let clock = 0 // seconds of unpaused rig time: the shake's noise and the burst timer read it
    let trauma = 0
    let chroma = 0
    let bobPhase = 0 // in strides
    let lastX = 0
    let lastZ = 0
    let hasLast = false
    let eyeX = 0
    let eyeY = 0
    let eyeZ = 0
    let ridden = -1
    let wasMantling = false
    let lastLandClock = -1
    let lastFireClock = -1
    let lastFireWeapon = -1
    let burstShot = 0
    let burstPhase = 0
    let rollFlip = 1
    let mantleFlip = 1
    let slideRest = 1
    let deathSide = 1
    let lastFovDeg = -1
    let lastAspect = -1

    function reset(): void {
        for (let i = 0; i < all.length; i++) {
            all[i].x = 0
            all[i].v = 0
        }
        trauma = 0
        chroma = 0
        bobPhase = 0
        hasLast = false
        wasMantling = false
        lastLandClock = -1
        lastFireClock = -1
        burstShot = 0
    }

    function addTrauma(amount: number): void {
        trauma = Math.min(1, trauma + amount)
    }

    function onFire(weapon: number, charge: number): void {
        const k = KICKS[weapon]
        if (!k) return
        const a = game.world.actors[game.localActor]
        if (weapon !== lastFireWeapon || clock - lastFireClock > BURST_GAP_S) {
            burstShot = 0
            burstPhase = rngNext(rng) * TAU
        }
        lastFireWeapon = weapon
        lastFireClock = clock

        let up = k.upDeg + k.upChargeDeg * charge
        // The automatic may stack, but only so far: each shot adds less as the view nears the cap.
        if (weapon === WEAPON_STITCH) up *= saturate(1 - kickPitch[weapon].x / STITCH_STACK_MAX_DEG)
        const gain = k.punch.gain
        kickPitch[weapon].v += up * gain
        // Yaw wanders along a slow sine through the burst with a little jitter on top: it looks like a spray pattern
        // with a hand behind it, and the spring always brings it home.
        const wander = Math.sin(burstPhase + burstShot * WANDER_STEP) * (1 - WANDER_JITTER)
        kickYaw[weapon].v += k.yawDeg * (wander + (rngNext(rng) * 2 - 1) * WANDER_JITTER) * gain
        rollFlip = -rollFlip
        kickRoll[weapon].v += k.rollDeg * rollFlip * (0.6 + 0.4 * rngNext(rng)) * gain
        burstShot++

        fovPunch.v += (k.fovPunchDeg + k.fovPunchChargeDeg * charge) * FOV_PUNCH_GAIN
        let shake = k.trauma + k.traumaCharge * charge
        if (weapon === WEAPON_KICKSHOT && a && !a.onGround) shake += TRAUMA_KICKSHOT_AIR
        addTrauma(shake)
        if (weapon === WEAPON_LANCE) chroma = Math.min(1, chroma + CHROMA_LANCE * charge)
    }

    function onLand(impact: number): void {
        const a = game.world.actors[game.localActor]
        if (impact > LAND_MIN_IMPACT) {
            const s = saturate((impact - LAND_MIN_IMPACT) / LAND_IMPACT_RANGE)
            // Into a slide the legs are already folded: half the dip (4.4).
            const scale = a && a.sliding ? 0.5 : 1
            dip.v -= (LAND_DIP_MIN_M + LAND_DIP_RANGE_M * s) * scale * LAND.gain
            nod.v -= LAND_PITCH_DEG * s * scale * LAND.gain
        }
        if (impact > LAND_SHAKE_IMPACT) {
            addTrauma(Math.min(TRAUMA_LAND_MAX, TRAUMA_LAND_PER_MPS * (impact - LAND_SHAKE_IMPACT)))
        }
        // Start the stride on a footfall, but only when the bob has faded: no pop in the middle of quick hops.
        if (bobAmount.x < 0.15) bobPhase = Math.floor(bobPhase) + 0.5
        lastLandClock = clock
    }

    function onJump(kind: 'ground' | 'double' | 'wall' | 'slide'): void {
        if (kind === 'double') {
            dip.v += DOUBLE_JUMP_LIFT_M * LAND.gain
            nod.v += DOUBLE_JUMP_PITCH_DEG * LAND.gain
            return
        }
        if (clock - lastLandClock < HOP_WINDOW_S && dip.v < 0) dip.v *= 0.5
        dip.v += JUMP_LIFT_M * LAND.gain
        if (kind === 'wall') addTrauma(TRAUMA_WALL_JUMP)
    }

    function onMantle(height: number): void {
        const reach = saturate(height / MANTLE_REACH_M)
        // Look down at the lip as the hands plant; the bounce brings the view back up and a little past level.
        heavePitch.v -= (MANTLE_PITCH_DEG + MANTLE_PITCH_PER_REACH_DEG * reach) * HEAVE.gain
        // Lead with the shoulder on the side the player is strafing toward, else alternate like a climber.
        const moveX = game.lastCmd.moveX
        if (moveX > 0.3) mantleFlip = -1
        else if (moveX < -0.3) mantleFlip = 1
        else mantleFlip = -mantleFlip
        heaveRoll.v += MANTLE_ROLL_DEG * mantleFlip * HEAVE.gain
        dip.v -= MANTLE_DROP_M * LAND.gain
    }

    function onGrappleAttach(ax: number, ay: number, az: number): void {
        addTrauma(TRAUMA_GRAPPLE)
        dip.v -= TUG_DROP_M * LAND.gain
        // The line goes taut. If the anchor is off the crosshair (the view turned while the hook flew, or the hook is
        // in a moving enemy), the view is tugged toward it and springs back.
        const dx = ax - eyeX
        const dy = ay - eyeY
        const dz = az - eyeZ
        const flat = Math.sqrt(dx * dx + dz * dz)
        let yawErr = Math.atan2(-dx, -dz) - game.viewYaw
        yawErr = Math.atan2(Math.sin(yawErr), Math.cos(yawErr))
        const pitchErr = Math.atan2(dy, flat) - game.viewPitch
        heaveYaw.v += TUG_TOWARD_DEG * clamp(yawErr / TUG_FULL_ERROR, -1, 1) * HEAVE.gain
        heavePitch.v += (TUG_PITCH_DEG + TUG_TOWARD_DEG * clamp(pitchErr / TUG_FULL_ERROR, -1, 1)) * HEAVE.gain
    }

    function onHurt(amount: number, dirX: number, dirZ: number, health: number): void {
        let kick = Math.min(FLINCH_MAX_DEG, FLINCH_BASE_DEG + FLINCH_PER_DAMAGE_DEG * amount)
        if (health < FLINCH_LOW_HEALTH) kick *= FLINCH_LOW_SCALE
        // dir is the way the damage traveled, source to us. Split it over the view's horizontal axes: a hit from the
        // front snaps the head back (pitch up), a hit from the left knocks it over to the right.
        const sy = Math.sin(game.viewYaw)
        const cy = Math.cos(game.viewYaw)
        const front = dirX * -sy + dirZ * -cy
        const right = dirX * cy + dirZ * -sy
        const flat = Math.min(1, Math.sqrt(front * front + right * right))
        const gain = kick * FLINCH.gain
        flinchPitch.v += (-front + (1 - flat) * FLINCH_BLIND_SHARE) * gain
        flinchRoll.v -= right * FLINCH_ROLL_SHARE * gain
        flinchYaw.v -= right * FLINCH_YAW_SHARE * gain
        if (right > 0.2) deathSide = -1
        else if (right < -0.2) deathSide = 1
        addTrauma(TRAUMA_HURT + TRAUMA_HURT_PER_DAMAGE * amount)
        chroma = Math.min(1, chroma + CHROMA_HURT + CHROMA_HURT_PER_DAMAGE * amount)
    }

    function onExplosion(x: number, y: number, z: number): void {
        const dx = x - eyeX
        const dy = y - eyeY
        const dz = z - eyeZ
        const near = 1 - Math.sqrt(dx * dx + dy * dy + dz * dz) / EXPLOSION_REACH_M
        if (near <= 0) return
        addTrauma(TRAUMA_EXPLOSION * near)
        chroma = Math.min(1, chroma + CHROMA_EXPLOSION * near)
    }

    function onEvent(e: SimEvent): void {
        const local = game.localActor
        switch (e.type) {
            case 'fire':
                if (e.actor === local) onFire(e.weapon, e.charge)
                break
            case 'land':
                if (e.actor === local) onLand(e.impact)
                break
            case 'jump':
                if (e.actor === local) onJump(e.kind)
                break
            case 'slideStart': {
                if (e.actor !== local) break
                // A slide that starts on the landing tick already took its (halved) landing dip.
                if (clock - lastLandClock > HOP_WINDOW_S) dip.v -= SLIDE_DROP_M * LAND.gain
                // Rest on the hip the body is already drifting toward.
                const a = game.world.actors[local]
                if (a) {
                    const side = a.vel.x * Math.cos(game.viewYaw) - a.vel.z * Math.sin(game.viewYaw)
                    if (side > 0.5) slideRest = -1
                    else if (side < -0.5) slideRest = 1
                }
                break
            }
            case 'mantle':
                if (e.actor === local) onMantle(e.height)
                break
            case 'grappleAttach':
                if (e.actor === local) onGrappleAttach(e.pos.x, e.pos.y, e.pos.z)
                break
            case 'grappleRelease':
                if (e.actor === local && e.attached) dip.v += RELEASE_LIFT_M * LAND.gain
                break
            case 'actorHurt':
                if (e.actor === local) onHurt(e.amount, e.dir.x, e.dir.z, e.health)
                break
            case 'explosion':
                onExplosion(e.pos.x, e.pos.y, e.pos.z)
                break
            case 'enemyDie':
                if (e.actor === local && e.weapon !== WEAPON_STITCH) addTrauma(TRAUMA_KILL)
                break
            case 'actorDie':
                if (e.killer === local && e.actor !== local && e.weapon !== WEAPON_STITCH) addTrauma(TRAUMA_KILL)
                break
            case 'actorSpawn':
                // A fresh body: nothing of the last life's kick, dip or death roll may carry over.
                if (e.actor === local) reset()
                break
            default:
                break
        }
    }

    function frame(f: Frame): void {
        const a = game.world.actors[game.localActor]
        if (!a) return
        if (a.id !== ridden) {
            ridden = a.id
            reset()
        }
        const set = game.settings
        const cam = game.camera
        const dt = game.paused ? 0 : Math.min(f.dt, MAX_DT)
        clock += dt

        // ---- the body: positions interpolate between ticks, the view angles never do
        const alpha = f.alpha
        const px = a.prevPos.x + (a.pos.x - a.prevPos.x) * alpha
        const py = a.prevPos.y + (a.pos.y - a.prevPos.y) * alpha
        const pz = a.prevPos.z + (a.pos.z - a.prevPos.z) * alpha
        const eyeHeight = a.prevEyeHeight + (a.eyeHeight - a.prevEyeHeight) * alpha
        const yaw = game.viewYaw
        const sy = Math.sin(yaw)
        const cy = Math.cos(yaw)
        const vx = a.vel.x
        const vz = a.vel.z
        const flatSpeed = Math.sqrt(vx * vx + vz * vz)
        const fall = a.vel.y * FOV_FALL_WEIGHT
        const speed = Math.sqrt(vx * vx + vz * vz + fall * fall)
        const sideSpeed = vx * cy - vz * sy
        const alive = a.alive
        const attached = alive && a.grapple === GRAPPLE_ATTACHED
        const sliding = alive && a.sliding
        const charge = alive && a.weapon === WEAPON_LANCE ? a.charge : 0

        // ---- field of view
        const st = alive ? saturate((speed - FOV_SPEED_START) / FOV_SPEED_RANGE) : 0
        follow(fovSpeed, st * st * (3 - 2 * st), FOV_SPEED_RATE, dt)
        follow(fovSlide, sliding ? 1 : 0, sliding ? FOV_SLIDE_IN : FOV_SLIDE_OUT, dt)
        follow(fovGrapple, attached ? 1 : 0, attached ? FOV_GRAPPLE_IN : FOV_GRAPPLE_OUT, dt)
        follow(fovCharge, charge, FOV_CHARGE_RATE, dt)
        follow(fovPunch, 0, FOV_PUNCH_RATE, dt)
        let fovAdd =
            FOV_SPEED_DEG * fovSpeed.x + FOV_SLIDE_DEG * fovSlide.x + FOV_GRAPPLE_DEG * fovGrapple.x + fovPunch.x
        if (fovAdd > FOV_EFFECTS_MAX_DEG) fovAdd = FOV_EFFECTS_MAX_DEG
        const hFov = Math.min(FOV_MAX_DEG, set.fovDeg + fovAdd - FOV_CHARGE_DEG * fovCharge.x)
        // fovDeg is horizontal at 16:9; three wants vertical. The vertical angle is the same at any aspect (FEEL 5),
        // so a wider window sees more to the sides and never less.
        const vFov = (2 * Math.atan(Math.tan((hFov * DEG) / 2) * (9 / 16))) / DEG
        if (Math.abs(vFov - lastFovDeg) > 1e-4 || cam.aspect !== lastAspect) {
            lastFovDeg = vFov
            lastAspect = cam.aspect
            cam.fov = vFov
            cam.updateProjectionMatrix()
        }

        // ---- roll: the wall-run tilt is state the player must read, so no setting scales it
        const onWall = alive && a.wallRunning
        follow(wallRoll, onWall ? a.wallSide * WALL_ROLL_DEG : 0, onWall ? WALL_ROLL_IN : WALL_ROLL_OUT, dt)

        let leanGoal = 0
        if (!alive || onWall || a.mantling) {
            leanGoal = 0
        } else if (sliding) {
            // Lean into the steer: the wish direction against the heading, positive to the right.
            let steer = 0
            if (flatSpeed > 0.5) {
                const cmd = game.lastCmd
                const cs = Math.sin(cmd.yaw)
                const cc = Math.cos(cmd.yaw)
                const wishX = -cs * cmd.moveZ + cc * cmd.moveX
                const wishZ = -cc * cmd.moveZ - cs * cmd.moveX
                steer = clamp((wishZ * vx - wishX * vz) / flatSpeed, -1, 1)
            }
            leanGoal = -SLIDE_STEER_DEG * steer + SLIDE_REST_DEG * slideRest * (1 - Math.abs(steer))
        } else if (attached) {
            const dx = a.grapplePoint.x - px
            const dy = a.grapplePoint.y - (py + eyeHeight)
            const dz = a.grapplePoint.z - pz
            const len = Math.sqrt(dx * dx + dy * dy + dz * dz)
            if (len > 0.5) leanGoal = (-GRAPPLE_BANK_DEG * (dx * cy - dz * sy)) / len
        } else {
            leanGoal = clamp(-LEAN_DEG_PER_MPS * sideSpeed, -LEAN_MAX_DEG, LEAN_MAX_DEG)
        }
        follow(lean, leanGoal, LEAN_RATE, dt)
        follow(death, alive ? 0 : 1, DEATH_RATE, dt)

        // ---- bob: the phase is distance covered on the ground, so cadence follows the feet at any speed
        const striding = alive && a.onGround && !a.sliding && !a.mantling
        if (hasLast && striding) {
            const mx = px - lastX
            const mz = pz - lastZ
            const moved = Math.sqrt(mx * mx + mz * mz)
            if (moved < 2) bobPhase += moved / BOB_STRIDE_M // more than that in one frame is a teleport
        }
        lastX = px
        lastZ = pz
        hasLast = true
        const fade = saturate((flatSpeed - BOB_FADE_START) / BOB_FADE_RANGE)
        const bobGoal = striding ? saturate(flatSpeed / BOB_FULL_SPEED) * (1 - fade * fade * (3 - 2 * fade)) : 0
        follow(bobAmount, bobGoal, bobGoal > bobAmount.x ? BOB_RATE_IN : BOB_RATE_OUT, dt)
        // One stride is one footfall: the head is lowest over the planted foot (phase 0.5), and that foot changes
        // side every stride, so sway and roll run at half the rate of the bounce.
        const bob = bobAmount.x * set.viewBob
        const sway = Math.sin(Math.PI * bobPhase)
        const bobUp = BOB_UP_M * Math.cos(TAU * bobPhase) * bob
        const bobSide = BOB_SIDE_M * sway * bob
        const bobRoll = -BOB_ROLL_DEG * sway * bob

        // ---- impulses
        if (wasMantling && !a.mantling && alive) dip.v -= MANTLE_SETTLE_M * LAND.gain // feet arrive on the ledge
        wasMantling = a.mantling

        const landE = Math.exp(-LAND.a * dt)
        const landC = Math.cos(LAND.wd * dt)
        const landS = Math.sin(LAND.wd * dt)
        stepBounce(dip, LAND, landE, landC, landS)
        stepBounce(nod, LAND, landE, landC, landS)
        const heaveE = Math.exp(-HEAVE.a * dt)
        const heaveC = Math.cos(HEAVE.wd * dt)
        const heaveS = Math.sin(HEAVE.wd * dt)
        stepBounce(heavePitch, HEAVE, heaveE, heaveC, heaveS)
        stepBounce(heaveYaw, HEAVE, heaveE, heaveC, heaveS)
        stepBounce(heaveRoll, HEAVE, heaveE, heaveC, heaveS)

        const flinchE1 = Math.exp(-FLINCH.r1 * dt)
        const flinchE2 = Math.exp(-FLINCH.r2 * dt)
        stepPunch(flinchPitch, FLINCH, flinchE1, flinchE2)
        stepPunch(flinchYaw, FLINCH, flinchE1, flinchE2)
        stepPunch(flinchRoll, FLINCH, flinchE1, flinchE2)

        let pitchDeg = flinchPitch.x + nod.x + heavePitch.x
        let yawDeg = flinchYaw.x + heaveYaw.x
        let rollDeg = flinchRoll.x + heaveRoll.x
        for (let i = 0; i < WEAPON_COUNT; i++) {
            const p = KICKS[i].punch
            const e1 = Math.exp(-p.r1 * dt)
            const e2 = Math.exp(-p.r2 * dt)
            stepPunch(kickPitch[i], p, e1, e2)
            stepPunch(kickYaw[i], p, e1, e2)
            stepPunch(kickRoll[i], p, e1, e2)
            pitchDeg += kickPitch[i].x
            yawDeg += kickYaw[i].x
            rollDeg += kickRoll[i].x
        }

        // ---- shake: trauma squared, smooth noise over time, rotation only (translation would clip into walls)
        trauma = Math.max(0, trauma - TRAUMA_DECAY * dt)
        const stress = Math.max(trauma, TRAUMA_CHARGE_FLOOR * charge)
        if (stress > 0) {
            const power = stress * stress
            const fast = clock * SHAKE_HZ
            const slow = clock * SHAKE_SLOW_HZ
            const fastShare = 1 - SHAKE_SLOW_SHARE
            pitchDeg += SHAKE_PITCH_DEG * power * (noise(fast, 11) * fastShare + noise(slow, 23) * SHAKE_SLOW_SHARE)
            yawDeg += SHAKE_YAW_DEG * power * (noise(fast, 37) * fastShare + noise(slow, 41) * SHAKE_SLOW_SHARE)
            rollDeg += SHAKE_ROLL_DEG * power * (noise(fast, 59) * fastShare + noise(slow, 67) * SHAKE_SLOW_SHARE)
        }

        // ---- compose. settings.shake scales everything that kicks or shakes; settings.viewBob everything that sways.
        const shake = set.shake
        let pitchOff = pitchDeg * shake * DEG
        const yawOff = yawDeg * shake * DEG
        const rollOff =
            (rollDeg * shake + wallRoll.x + (lean.x + bobRoll) * set.viewBob + DEATH_ROLL_DEG * deathSide * death.x) *
            DEG
        // Never over the pole, and what the viewmodel reads is what the camera really got.
        pitchOff = clamp(game.viewPitch + pitchOff, -PITCH_LIMIT, PITCH_LIMIT) - game.viewPitch

        const lift = clamp(dip.x * set.viewBob, -DIP_LIMIT_M, DIP_LIMIT_M) + bobUp
        eyeX = px + cy * bobSide
        eyeY = py + eyeHeight + lift + (DEATH_EYE_M - eyeHeight - lift) * death.x
        eyeZ = pz - sy * bobSide
        cam.position.set(eyeX, eyeY, eyeZ)
        cam.rotation.set(game.viewPitch + pitchOff, yaw + yawOff, rollOff, 'YXZ')
        // Systems later in this frame (viewmodel, effects, HUD) read the camera's world matrix before the render.
        cam.updateMatrixWorld()

        game.kickPitch = pitchOff
        game.kickYaw = yawOff
        game.kickRoll = rollOff
        // The same smoothed curve that drives the FOV: speed lines and wind can follow it and stay in step.
        game.fxSpeed = saturate(fovSpeed.x)
        chroma *= Math.exp(-dt / CHROMA_DECAY_S)
        game.fxChroma = chroma
    }

    function resize(width: number, height: number): void {
        if (height > 0) game.camera.aspect = width / height
    }

    return { onEvent, frame, onWorld: reset, resize }
}
