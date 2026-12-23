// The movement of an Actor: one tick of docs/FEEL.md section 2, on top of the box sweeps in collide.ts.
//
// The order inside a tick is the order of the specification, and it matters: timers and button edges, the grapple
// (fire, flight, attach, release), a mantle in progress, the ground probe and landing, a mantle or a wall-run
// starting, the jump, crouch and slide, exactly one acceleration model (wall-run, slide, ground or air), the rope's
// pull, gravity, the soft speed ceiling, and at last the move itself with step-up. Horizontal speed is never clamped
// anywhere in here: only the soft ceiling touches it, so every trick that earns speed keeps it.
//
// Everything is plain arithmetic on the actor and module-level scratch: nothing allocates in a tick except the
// event objects, which exist only on the ticks something happens. The functions are not reentrant.

import type { CollisionWorld } from './collide.ts'
import { makeTrace, traceBox, traceRay } from './collide.ts'
import type { Vec3 } from './math.ts'
import { approach, saturate, v3, v3clone, v3copy, v3set, viewDir } from './math.ts'
import { MOVE } from './tuning.ts'
import type { Actor, Enemy, InputCmd, SpawnPoint, World } from './types.ts'
import {
    BTN_CROUCH,
    BTN_GRAPPLE,
    BTN_JUMP,
    DT,
    EYE_HEIGHT,
    EYE_HEIGHT_LOW,
    GRAPPLE_ATTACHED,
    GRAPPLE_FLYING,
    GRAPPLE_IDLE,
    HULL_HEIGHT,
    HULL_HEIGHT_LOW,
    HULL_RADIUS,
    SURF_NOGRAPPLE,
    SURF_NOWALLRUN,
} from './types.ts'
import { resetActorWeapons } from './weapons.ts'

const HULL_MINS = v3(-HULL_RADIUS, 0, -HULL_RADIUS)
const HULL_STAND = v3(HULL_RADIUS, HULL_HEIGHT, HULL_RADIUS)
const HULL_LOW = v3(HULL_RADIUS, HULL_HEIGHT_LOW, HULL_RADIUS)
// A slightly slimmer hull for the second ground probe: in the crease between a floor and a steep slope the full
// hull touches both, and the slope must not get to say "not ground".
const SLIM_M = 0.02
const SLIM_MINS = v3(-HULL_RADIUS + SLIM_M, 0, -HULL_RADIUS + SLIM_M)
const SLIM_MAXS = v3(HULL_RADIUS - SLIM_M, HULL_HEIGHT_LOW, HULL_RADIUS - SLIM_M)

const PITCH_LIMIT = (89 * Math.PI) / 180
/** Quake's OVERCLIP: a clipped velocity leans a hair off the plane, so rounding never points it back in. */
const OVERCLIP = 1.001
/** Velocity leaving a plane at least this fast does not interact with it (Quake's 0.1 units a second). */
const CLIP_SLACK_MPS = 0.0025
const MAX_CLIP_PLANES = 5
const MAX_BUMPS = 4
/** Hitting the same plane twice in one move is rounding: push off it by this much and go on. */
const NUDGE_MPS = 0.03

const tr = makeTrace()
const p0 = v3()
const p1 = v3()
const savePos = v3()
const saveVel = v3()
const startPos = v3()
const startVel = v3()
const sweepNormal = v3()
const clipPlanes = new Float64Array(MAX_CLIP_PLANES * 3)

// Scratch for the current tick: the wish direction (unit, horizontal) and how hard the stick is pushed, and
// whether the ground probe landed this tick.
let wishX = 0
let wishZ = 0
let wishScale = 0
let landed = false
// The non-walkable slope the hull is resting on this tick, if any (steepY is 0 when there is none).
let steepX = 0
let steepY = 0
let steepZ = 0
// The wall-run's direction and speed along the wall going into this tick's move.
let runX = 0
let runZ = 0
let runSpeed = 0

// ---- lifecycle -----------------------------------------------------------------------------------------------------

export function createActor(id: number, name: string, team: number): Actor {
    return {
        id,
        name,
        team,
        alive: false,
        health: 0,
        pos: v3(),
        prevPos: v3(),
        vel: v3(),
        yaw: 0,
        pitch: 0,
        prevYaw: 0,
        prevPitch: 0,
        eyeHeight: EYE_HEIGHT,
        prevEyeHeight: EYE_HEIGHT,
        prevButtons: 0,

        onGround: false,
        groundNormal: v3(0, 1, 0),
        airTicks: 0,
        jumpBufferTicks: 0,
        airJumps: 1,
        crouched: false,
        sliding: false,
        slideTicks: 0,
        slideBoostCooldown: 0,
        wallRunning: false,
        wallNormal: v3(),
        wallSide: 0,
        wallTicks: 0,
        wallCooldown: 0,
        lastWallBrush: -1,
        mantling: false,
        mantleTicks: 0,
        mantleFrom: v3(),
        mantleTo: v3(),
        grapple: GRAPPLE_IDLE,
        grapplePoint: v3(),
        grappleDir: v3(),
        grappleLen: 0,
        grappleCapMps: MOVE.grapplePullMaxSpeedMps,
        grappleEnemy: -1,
        grappleCooldown: 0,
        grappleTicks: 0,
        grappleArmed: false,
        grappleBlockedTicks: 0,
        grappleBufferTicks: 0,
        moveButtons: 0,
        knockbackTicks: 0,
        groundTicks: 0,
        jumpedOff: true,
        fallSpeed: 0,
        carrySpeed: 0,
        carryTicks: 0,
        wallCoyoteTicks: 0,
        wallAwayTicks: 0,
        lastWallNormal: v3(),
        lastWallDist: 0,
        mantleCooldown: 0,
        mantleDuration: 0,
        mantleSpeed: 0,
        mantleDir: v3(),

        weapon: 0,
        pendingWeapon: -1,
        switchTicks: 0,
        ammo: [0, 0, 0, 0],
        refireTicks: 0,
        charge: 0,
        bloom: 0,
        refire: [0, 0, 0, 0],
        lanceState: 0,
        chargeHeldTicks: 0,
        airBlasts: 0,
        prevFire: false,
        fireBufferTicks: 0,

        lastHurtTick: -100000,
        lastHurtDir: v3(),
        respawnTicks: 0,
        kills: 0,
        deaths: 0,
        score: 0,
    }
}

/** Puts the actor at a spawn point, alive, at rest, with every movement and weapon state cleared. */
export function spawnActor(w: World, a: Actor, sp: SpawnPoint): void {
    a.alive = true
    a.health = 100
    v3copy(a.pos, sp.pos)
    v3copy(a.prevPos, sp.pos)
    v3set(a.vel, 0, 0, 0)
    a.yaw = a.prevYaw = sp.yaw
    a.pitch = a.prevPitch = 0
    a.eyeHeight = a.prevEyeHeight = EYE_HEIGHT

    a.onGround = false
    v3set(a.groundNormal, 0, 1, 0)
    a.airTicks = 0
    a.jumpBufferTicks = 0
    a.airJumps = 1
    a.crouched = false
    a.sliding = false
    a.slideTicks = 0
    a.slideBoostCooldown = 0
    a.wallRunning = false
    a.wallSide = 0
    a.wallTicks = 0
    a.wallCooldown = 0
    a.lastWallBrush = -1
    a.mantling = false
    a.mantleTicks = 0
    a.grapple = GRAPPLE_IDLE
    a.grappleLen = 0
    a.grappleCapMps = MOVE.grapplePullMaxSpeedMps
    a.grappleEnemy = -1
    a.grappleCooldown = 0
    a.grappleTicks = 0
    a.grappleArmed = false
    a.grappleBlockedTicks = 0
    a.grappleBufferTicks = 0
    // Buttons held through a respawn are not fresh presses.
    a.knockbackTicks = 0
    a.groundTicks = 0
    a.jumpedOff = true
    a.fallSpeed = 0
    a.carrySpeed = 0
    a.carryTicks = 0
    a.wallCoyoteTicks = 0
    a.wallAwayTicks = 0
    a.mantleCooldown = 0
    resetActorWeapons(a)

    a.lastHurtTick = -100000
    a.respawnTicks = 0

    // A spawn point on the floor starts grounded, quietly: no land event, no landing dip on the first frame.
    const col = w.level.col as CollisionWorld
    v3set(p0, a.pos.x, a.pos.y - MOVE.groundProbeM, a.pos.z)
    traceBox(col, tr, a.pos, p0, HULL_MINS, HULL_STAND)
    if (tr.fraction < 1 && !tr.startSolid && tr.normal.y >= MOVE.walkNormalY) {
        a.onGround = true
        a.jumpedOff = false
        a.pos.y = a.prevPos.y = tr.endpos.y
        v3copy(a.groundNormal, tr.normal)
    }
    w.events.push({ type: 'actorSpawn', actor: a.id })
}

export function eyePos(a: Actor, out: Vec3): Vec3 {
    out.x = a.pos.x
    out.y = a.pos.y + a.eyeHeight
    out.z = a.pos.z
    return out
}

/**
 * Adds an impulse in m/s (actors have no mass) and suspends ground friction, so your own feet cannot cancel a
 * blast. It never ends a slide, a wall-run or a grapple by itself, and it does not give the double jump back.
 */
export function applyKnockback(a: Actor, impulse: Vec3): void {
    // A mantle is a traced path with no velocity to add to.
    if (a.mantling) return
    a.vel.x += impulse.x
    a.vel.y += impulse.y
    a.vel.z += impulse.z
    a.knockbackTicks = MOVE.knockbackTicks
    // Leaving jumpedOff alone keeps the coyote window open: jump a beat after the blast and the two still stack.
    if (impulse.y > MOVE.knockbackLiftMps) a.onGround = false
}

// ---- the tick ------------------------------------------------------------------------------------------------------

/** One tick of movement for one actor. */
export function stepActorMove(w: World, a: Actor, cmd: InputCmd): void {
    if (!a.alive) return
    const col = w.level.col as CollisionWorld
    const vel = a.vel

    // The world copies these too; doing it here keeps interpolation right for anyone stepping an actor alone.
    v3copy(a.prevPos, a.pos)
    a.prevEyeHeight = a.eyeHeight

    // A bot script can hand over anything: a bad angle keeps the old one, a bad stick is no stick.
    if (cmd.yaw - cmd.yaw === 0) a.yaw = cmd.yaw
    if (cmd.pitch - cmd.pitch === 0) {
        a.pitch = cmd.pitch < -PITCH_LIMIT ? -PITCH_LIMIT : cmd.pitch > PITCH_LIMIT ? PITCH_LIMIT : cmd.pitch
    }
    const sinYaw = Math.sin(a.yaw)
    const cosYaw = Math.cos(a.yaw)
    const moveX = cmd.moveX - cmd.moveX === 0 ? cmd.moveX : 0
    const moveZ = cmd.moveZ - cmd.moveZ === 0 ? cmd.moveZ : 0
    const wx = -sinYaw * moveZ + cosYaw * moveX
    const wz = -cosYaw * moveZ - sinYaw * moveX
    const wishLen = Math.sqrt(wx * wx + wz * wz)
    if (wishLen > 1e-4) {
        wishX = wx / wishLen
        wishZ = wz / wishLen
        // Diagonal keys are normalized, an analog stick keeps its magnitude.
        wishScale = wishLen > 1 ? 1 : wishLen
    } else {
        wishX = 0
        wishZ = 0
        wishScale = 0
    }

    const buttons = cmd.buttons | 0
    const pressed = buttons & ~a.moveButtons
    a.moveButtons = buttons
    if (a.slideBoostCooldown > 0) a.slideBoostCooldown--
    if (a.wallCooldown > 0) a.wallCooldown--
    if (a.wallCoyoteTicks > 0) a.wallCoyoteTicks--
    if (a.mantleCooldown > 0) a.mantleCooldown--
    if (a.grappleCooldown > 0) a.grappleCooldown--
    if (a.knockbackTicks > 0) a.knockbackTicks--
    // One more than the window, because this tick's countdown has already run for a press made now.
    if ((pressed & BTN_JUMP) !== 0) a.jumpBufferTicks = MOVE.jumpBufferTicks + 1
    if (a.jumpBufferTicks > 0) a.jumpBufferTicks--
    if ((pressed & BTN_GRAPPLE) !== 0) a.grappleBufferTicks = MOVE.grappleBufferTicks + 1
    if (a.grappleBufferTicks > 0) a.grappleBufferTicks--

    // Sample and hold of horizontal speed, for the mantle (see MOVE.mantleCarryTicks).
    const speedNow = Math.sqrt(vel.x * vel.x + vel.z * vel.z)
    if (speedNow >= a.carrySpeed) {
        a.carrySpeed = speedNow
        a.carryTicks = MOVE.mantleCarryTicks
    } else if (--a.carryTicks <= 0) {
        a.carrySpeed = speedNow
        a.carryTicks = 0
    }

    stepGrapple(w, col, a, buttons)

    if (a.mantling) {
        advanceMantle(w, a)
        settleEye(a)
        return
    }

    probeGround(w, col, a)

    if ((!a.onGround || a.wallRunning) && tryMantle(w, col, a)) {
        advanceMantle(w, a)
        settleEye(a)
        return
    }
    if (!a.onGround && !a.wallRunning) tryWallAttach(w, col, a, buttons)

    resolveJump(w, col, a, buttons)
    updateCrouch(w, col, a, buttons, pressed)

    let gravityScale = 0
    if (a.wallRunning && wallRunTick(w, col, a, pressed)) {
        const ramp = a.wallTicks / MOVE.wallGravityRampTicks
        gravityScale = MOVE.wallGravityMax * (ramp < 1 ? ramp : 1)
    } else if (a.onGround) {
        if (a.sliding) slideTick(a)
        else groundTick(a, buttons)
    } else {
        airAccelerate(a)
        gravityScale = 1
    }

    if (a.grapple === GRAPPLE_ATTACHED) {
        grapplePull(w, a)
        if (a.grapple === GRAPPLE_ATTACHED && gravityScale > 0) gravityScale = MOVE.grappleGravity
    }

    // Gravity is trapezoidal: half before the move and half after is the mean of the old and the new speed.
    const halfGravity = MOVE.gravityMps2 * gravityScale * DT * 0.5
    vel.y -= halfGravity
    if (a.wallRunning) clampWallFall(a)

    // The soft ceiling: no cap, but the last few m/s above it have to be earned again and again.
    const hs = Math.sqrt(vel.x * vel.x + vel.z * vel.z)
    if (hs > MOVE.softSpeedMps) {
        const k = (hs - (hs - MOVE.softSpeedMps) * MOVE.softRatePerS * DT) / hs
        vel.x *= k
        vel.z *= k
    }

    a.fallSpeed = a.onGround || vel.y > 0 ? 0 : -vel.y
    stepSlideMove(col, a)

    vel.y -= halfGravity
    if (a.wallRunning) {
        clampWallFall(a)
        // What is left of the push toward the wall is not speed: it has done its work, and where the wall has
        // run out the next probe notices. Along the wall, a little lost to the move is the wall
        // bending under the hull and is given back; a lot is something in the way, and stays lost.
        const after = vel.x * runX + vel.z * runZ
        const kept = after >= MOVE.wallBendKeep * runSpeed ? runSpeed : after > 0 ? after : 0
        vel.x = runX * kept
        vel.z = runZ * kept
    }
    settleEye(a)
}

function settleEye(a: Actor): void {
    a.eyeHeight = approach(a.eyeHeight, a.crouched ? EYE_HEIGHT_LOW : EYE_HEIGHT, MOVE.eyeLerpSpeedMps * DT)
}

function hullOf(a: Actor): Vec3 {
    return a.crouched ? HULL_LOW : HULL_STAND
}

// ---- ground --------------------------------------------------------------------------------------------------------

function probeGround(w: World, col: CollisionWorld, a: Actor): void {
    const pos = a.pos
    const vel = a.vel
    const was = a.onGround
    landed = false
    steepY = 0
    v3set(p0, pos.x, pos.y - MOVE.groundProbeM, pos.z)
    traceBox(col, tr, pos, p0, HULL_MINS, hullOf(a))
    let found = tr.fraction < 1 && !tr.allSolid
    let snap = true
    if (found && tr.normal.y < MOVE.walkNormalY) {
        if (tr.normal.y > 0.05) {
            steepX = tr.normal.x
            steepY = tr.normal.y
            steepZ = tr.normal.z
        }
        traceBox(col, tr, pos, p0, SLIM_MINS, SLIM_MAXS)
        found = tr.fraction < 1 && !tr.startSolid && tr.normal.y >= MOVE.walkNormalY
        // The slim hull's resting height is not the full hull's: do not move to it.
        snap = false
    }
    // Feet that were on the ground and are not rising stay on ground that drops away by no more than a step:
    // a stair down or the crest of a down ramp is walked, not fallen off, and a slide survives it.
    const stick = was && vel.y <= MOVE.kickOffSpeedMps
    if (stick && !found) {
        v3set(p0, pos.x, pos.y - MOVE.stepHeightM, pos.z)
        traceBox(col, tr, pos, p0, HULL_MINS, hullOf(a))
        found = tr.fraction < 1 && !tr.startSolid && tr.normal.y >= MOVE.walkNormalY
        snap = true
    }
    const n = tr.normal
    const into = vel.x * n.x + vel.y * n.y + vel.z * n.z
    // Leaving the plane faster than the kick-off speed is not standing on it: ramps launch you.
    if (found && (stick || into <= MOVE.kickOffSpeedMps)) {
        if (snap) pos.y = tr.endpos.y
        steepY = 0
        v3copy(a.groundNormal, n)
        a.onGround = true
        a.airTicks = 0
        if (was) {
            if (stick && into !== 0) {
                // Turn the velocity onto the new plane at its full length. The clip in the ground and slide ticks
                // would otherwise charge a cosine at every crest the launch used to carry you over for free.
                const before = Math.sqrt(vel.x * vel.x + vel.y * vel.y + vel.z * vel.z)
                vel.x -= n.x * into
                vel.y -= n.y * into
                vel.z -= n.z * into
                const after = Math.sqrt(vel.x * vel.x + vel.y * vel.y + vel.z * vel.z)
                if (after > 1e-6) {
                    const k = before / after
                    vel.x *= k
                    vel.y *= k
                    vel.z *= k
                }
            }
            a.groundTicks++
            return
        }
        // Landing. The clip is what turns fall speed into downhill speed on a slope.
        const impact = Math.max(a.fallSpeed, -vel.y, 0)
        if (into < 0) {
            vel.x -= n.x * into
            vel.y -= n.y * into
            vel.z -= n.z * into
        }
        landed = true
        a.groundTicks = 0
        a.airJumps = 1
        a.jumpedOff = false
        a.lastWallBrush = -1
        a.wallCoyoteTicks = 0
        if (a.wallRunning) endWallRun(w, a, false, false)
        w.events.push({ type: 'land', actor: a.id, impact })
        return
    }
    a.onGround = false
    a.groundTicks = 0
    a.airTicks++
    if (a.sliding) endSlide(w, a)
}

function friction(a: Actor): void {
    const vel = a.vel
    const speed = Math.sqrt(vel.x * vel.x + vel.y * vel.y + vel.z * vel.z)
    if (speed < MOVE.restSpeedMps) {
        vel.x = 0
        vel.y = 0
        vel.z = 0
        return
    }
    const drop = (speed < MOVE.stopSpeedMps ? MOVE.stopSpeedMps : speed) * MOVE.frictionPerS * DT
    const k = speed > drop ? (speed - drop) / speed : 0
    vel.x *= k
    vel.y *= k
    vel.z *= k
}

function groundTick(a: Actor, buttons: number): void {
    const vel = a.vel
    const n = a.groundNormal
    // Whatever still points off the plane is residue: a landing, a small shove. Bigger pushes left the ground.
    let off = vel.x * n.x + vel.y * n.y + vel.z * n.z
    vel.x -= n.x * off
    vel.y -= n.y * off
    vel.z -= n.z * off

    if (a.knockbackTicks > 0 || a.grapple === GRAPPLE_ATTACHED) {
        // A blast or the rope owns the velocity for a moment: no friction, and the feet steer like they do in air.
        airAccelerate(a)
    } else {
        // A held jump waits lazyHopTicks on the ground before it fires; friction in that wait would charge for
        // the hop twice (its price is lazyHopKeep).
        const lazyWait = (buttons & BTN_JUMP) !== 0 && a.groundTicks < MOVE.lazyHopTicks
        // And a landing has landGraceTicks before friction starts: a hop pressed a moment late is still a hop.
        if (!lazyWait && a.groundTicks >= MOVE.landGraceTicks) friction(a)
        // The wish direction laid onto the ground plane: run speed is speed along a ramp, not its shadow on the map.
        const lift = wishX * n.x + wishZ * n.z
        let gx = wishX - n.x * lift
        let gy = -n.y * lift
        let gz = wishZ - n.z * lift
        const gl = Math.sqrt(gx * gx + gy * gy + gz * gz)
        if (gl > 1e-6) {
            gx /= gl
            gy /= gl
            gz /= gl
            const wishSpeed = (a.crouched ? MOVE.crouchSpeedMps : MOVE.runSpeedMps) * wishScale
            const add = wishSpeed - (vel.x * gx + vel.y * gy + vel.z * gz)
            if (add > 0) {
                const step = MOVE.groundAccelPerS * DT * wishSpeed
                const gain = step < add ? step : add
                vel.x += gx * gain
                vel.y += gy * gain
                vel.z += gz * gain
            }
        }
    }

    // Air-rule steering is horizontal and the ground may not be: turn the result onto the plane and give its speed
    // back, so a slope redirects momentum and never drains it.
    const speed = Math.sqrt(vel.x * vel.x + vel.y * vel.y + vel.z * vel.z)
    off = vel.x * n.x + vel.y * n.y + vel.z * n.z
    vel.x -= n.x * off
    vel.y -= n.y * off
    vel.z -= n.z * off
    const clipped = Math.sqrt(vel.x * vel.x + vel.y * vel.y + vel.z * vel.z)
    if (clipped > 1e-6) {
        const k = speed / clipped
        vel.x *= k
        vel.y *= k
        vel.z *= k
    }
}

/**
 * The one air rule (Source form): the wish speed is capped only in the projection test, never in the acceleration
 * term. Turning the view and the strafe key together keeps the projection small, so the gain keeps coming: that is
 * air strafing. Holding forward alone adds nothing above the low-speed cap.
 */
function airAccelerate(a: Actor): void {
    if (wishScale <= 0) return
    const vel = a.vel
    const hs2 = vel.x * vel.x + vel.z * vel.z
    // The generous low-speed cap is for standing jumps, not for walking up a slope too steep to stand on.
    const low = steepY === 0 && hs2 < MOVE.airLowSpeedMps * MOVE.airLowSpeedMps
    const cap = low ? MOVE.airLowSpeedMps : MOVE.airWishCapMps
    const wishSpeed = MOVE.runSpeedMps * wishScale
    const add = (wishSpeed < cap ? wishSpeed : cap) - (vel.x * wishX + vel.z * wishZ)
    if (add <= 0) return
    const step = MOVE.airAccelPerS * wishSpeed * DT
    let gain = step < add ? step : add
    if (steepY !== 0) {
        // A steep slope can be ridden, never climbed: holding into it may cancel most of gravity's pull along
        // it (that is what keeps a surfer up), and never all of it.
        const sin = Math.sqrt(1 - steepY * steepY)
        const uphill = (-(wishX * steepX + wishZ * steepZ) * steepY) / sin
        const limit = MOVE.steepHoldFraction * MOVE.gravityMps2 * DT * sin
        if (uphill * gain > limit) gain = limit / uphill
    }
    vel.x += wishX * gain
    vel.z += wishZ * gain
}

// ---- jump ----------------------------------------------------------------------------------------------------------

function resolveJump(w: World, col: CollisionWorld, a: Actor, buttons: number): void {
    if (a.jumpBufferTicks > 0) {
        if (a.wallRunning || a.wallCoyoteTicks > 0) {
            wallJump(w, a)
            return
        }
        if (a.onGround || (!a.jumpedOff && a.airTicks <= MOVE.coyoteTicks)) {
            groundJump(w, a, false)
            return
        }
        if (a.grapple === GRAPPLE_ATTACHED) releaseGrapple(w, a, true)
        if (a.airJumps > 0) {
            // Landing prediction: a press just above the floor is a hop that is a little early, not a double jump.
            if (a.vel.y < 0 && landingAhead(col, a)) return
            doubleJump(w, a)
        }
        return
    }
    // The lazy hop: holding jump works, at a price. Timing the press (the buffer above) is free.
    if ((buttons & BTN_JUMP) !== 0 && a.onGround && a.groundTicks >= MOVE.lazyHopTicks) groundJump(w, a, true)
}

function landingAhead(col: CollisionWorld, a: Actor): boolean {
    const pos = a.pos
    v3set(p0, pos.x, pos.y + a.vel.y * MOVE.landPredictS - MOVE.landPredictM, pos.z)
    traceBox(col, tr, pos, p0, HULL_MINS, hullOf(a))
    return tr.fraction < 1 && !tr.allSolid && tr.normal.y >= MOVE.walkNormalY
}

function groundJump(w: World, a: Actor, lazy: boolean): void {
    const vel = a.vel
    let hs = Math.sqrt(vel.x * vel.x + vel.z * vel.z)
    if (lazy && hs > MOVE.runSpeedMps) {
        const kept = Math.max(MOVE.runSpeedMps, hs * MOVE.lazyHopKeep)
        vel.x *= kept / hs
        vel.z *= kept / hs
        hs = kept
    }
    // On top of any upward speed: a jump up a ramp stacks, and a jump down one is never smaller.
    vel.y = MOVE.jumpSpeedMps + (vel.y > 0 ? vel.y : 0)
    const kind = a.sliding ? 'slide' : 'ground'
    if (a.sliding) endSlide(w, a)
    a.onGround = false
    a.jumpedOff = true
    a.groundTicks = 0
    a.jumpBufferTicks = 0
    w.events.push({ type: 'jump', actor: a.id, kind, speed: hs })
}

function doubleJump(w: World, a: Actor): void {
    const vel = a.vel
    vel.y = MOVE.doubleJumpSpeedMps + MOVE.doubleJumpKeepUp * (vel.y > 0 ? vel.y : 0)
    if (wishScale > 0) {
        // Up to run speed along the wish direction: it redirects or brakes, and adds nothing to a fast line.
        let add = MOVE.runSpeedMps - (vel.x * wishX + vel.z * wishZ)
        if (add > MOVE.doubleJumpRedirectMps) add = MOVE.doubleJumpRedirectMps
        if (add > 0) {
            vel.x += wishX * add
            vel.z += wishZ * add
        }
    }
    a.airJumps--
    a.jumpedOff = true
    a.jumpBufferTicks = 0
    w.events.push({ type: 'jump', actor: a.id, kind: 'double', speed: Math.sqrt(vel.x * vel.x + vel.z * vel.z) })
}

function wallJump(w: World, a: Actor): void {
    const vel = a.vel
    const n = a.wallNormal
    const nl = Math.sqrt(n.x * n.x + n.z * n.z)
    const nx = n.x / nl
    const nz = n.z / nl
    let tx = -nz
    let tz = nx
    let along = vel.x * tx + vel.z * tz
    if (along < 0) {
        tx = -tx
        tz = -tz
        along = -along
    }
    if ((wishX * tx + wishZ * tz) * wishScale > MOVE.wallInputDeadzone) {
        const bonus = MOVE.wallJumpForwardCapMps - along
        if (bonus > 0) along += bonus < MOVE.wallJumpForwardMps ? bonus : MOVE.wallJumpForwardMps
    }
    vel.x = tx * along + nx * MOVE.wallJumpAwayMps
    vel.z = tz * along + nz * MOVE.wallJumpAwayMps
    vel.y = MOVE.wallJumpUpMps
    if (a.wallRunning) endWallRun(w, a, false, false)
    a.wallCoyoteTicks = 0
    a.jumpedOff = true
    a.jumpBufferTicks = 0
    w.events.push({ type: 'jump', actor: a.id, kind: 'wall', speed: Math.sqrt(vel.x * vel.x + vel.z * vel.z) })
}

// ---- crouch and slide ----------------------------------------------------------------------------------------------

function updateCrouch(w: World, col: CollisionWorld, a: Actor, buttons: number, pressed: number): void {
    const held = (buttons & BTN_CROUCH) !== 0
    if (a.onGround) {
        const vel = a.vel
        const hs = Math.sqrt(vel.x * vel.x + vel.z * vel.z)
        if (a.sliding) {
            a.slideTicks++
            if (!held || hs < MOVE.slideEndSpeedMps) endSlide(w, a)
        } else if (held && hs >= MOVE.slideMinSpeedMps && ((pressed & BTN_CROUCH) !== 0 || landed)) {
            a.sliding = true
            a.slideTicks = 0
            let speed = hs
            if (a.slideBoostCooldown === 0) {
                let boost = MOVE.slideBoostCapMps - hs
                if (boost > MOVE.slideBoostMps) boost = MOVE.slideBoostMps
                if (boost > 0) {
                    speed = hs + boost
                    vel.x *= speed / hs
                    vel.z *= speed / hs
                    // Only a boosted entry starts the clock: a slide that got nothing costs nothing.
                    a.slideBoostCooldown = MOVE.slideBoostCooldownTicks
                }
            }
            w.events.push({ type: 'slideStart', actor: a.id, speed })
        }
    }
    // A wall-run is run standing, even with the button still down from the slide that led to it.
    if ((held && !a.wallRunning) || a.sliding) a.crouched = true
    else if (a.crouched && canStand(col, a)) a.crouched = false
}

function endSlide(w: World, a: Actor): void {
    a.sliding = false
    w.events.push({ type: 'slideEnd', actor: a.id })
}

function canStand(col: CollisionWorld, a: Actor): boolean {
    traceBox(col, tr, a.pos, a.pos, HULL_MINS, HULL_STAND)
    return !tr.startSolid
}

function slideTick(a: Actor): void {
    const vel = a.vel
    const n = a.groundNormal
    const speed = Math.sqrt(vel.x * vel.x + vel.y * vel.y + vel.z * vel.z)
    if (speed > 1e-6) {
        // Constant, not exponential: a fast slide carries far.
        const drop = MOVE.slideDecelMps2 * DT
        const k = speed > drop ? (speed - drop) / speed : 0
        vel.x *= k
        vel.y *= k
        vel.z *= k
    }
    // Gravity along the ground plane, in full: downhill gains, uphill costs.
    const g = MOVE.gravityMps2 * MOVE.slideSlopeGravity * DT
    vel.x += g * n.y * n.x
    vel.y += g * (n.y * n.y - 1)
    vel.z += g * n.y * n.z

    if (wishScale > 0) {
        // Steering turns the heading toward the wish direction and leaves the speed alone.
        const cross = vel.x * wishZ - vel.z * wishX
        const dot = vel.x * wishX + vel.z * wishZ
        const max = MOVE.slideSteerRadPerS * DT * wishScale
        let turn = Math.atan2(cross, dot)
        if (turn > max) turn = max
        else if (turn < -max) turn = -max
        const c = Math.cos(turn)
        const s = Math.sin(turn)
        const x = vel.x * c - vel.z * s
        vel.z = vel.x * s + vel.z * c
        vel.x = x
    }
    const off = vel.x * n.x + vel.y * n.y + vel.z * n.z
    vel.x -= n.x * off
    vel.y -= n.y * off
    vel.z -= n.z * off
}

// ---- wall-run ------------------------------------------------------------------------------------------------------

/** A surface a Runner can run on: close to vertical and not flagged off. */
function isWall(w: World, normal: Vec3, brush: number): boolean {
    if (normal.y > MOVE.wallMaxNormalY || normal.y < -MOVE.wallMaxNormalY) return false
    return brush < 0 || (w.level.brushes[brush].flags & SURF_NOWALLRUN) === 0
}

/** The wall's plane distance for a hull resting against it, good enough to tell one wall from its neighbor. */
function wallPlaneDist(n: Vec3, at: Vec3): number {
    return n.x * at.x + n.y * at.y + n.z * at.z - HULL_RADIUS * (Math.abs(n.x) + Math.abs(n.z))
}

/**
 * A ray from the chest straight at the wall, into `tr`. Two jobs: the wall has to be there at chest height (the side
 * of a crate at your ankles is not a wall), and a ray reports the face it hits, where a box sweep near the corner of
 * an angled brush can report a bevel that is no surface at all. (hx, hz) is the unit horizontal normal.
 */
function chestRay(col: CollisionWorld, a: Actor, hx: number, hz: number, reachM: number): boolean {
    const reach = HULL_RADIUS * (Math.abs(hx) + Math.abs(hz)) + reachM + 0.25
    v3set(p0, a.pos.x, a.pos.y + MOVE.wallChestM, a.pos.z)
    v3set(p1, p0.x - hx * reach, p0.y, p0.z - hz * reach)
    traceRay(col, tr, p0, p1)
    return tr.fraction < 1 && !tr.startSolid
}

function tryWallAttach(w: World, col: CollisionWorld, a: Actor, buttons: number): void {
    if (a.airTicks < MOVE.wallMinAirTicks || a.wallCooldown > 0) return
    // Crouch held does not refuse the wall: a slide-hop arrives with it down. Only a fresh press lets go (wallRunTick).
    if (a.grapple === GRAPPLE_ATTACHED) return
    const pos = a.pos
    const vel = a.vel
    const hs = Math.sqrt(vel.x * vel.x + vel.z * vel.z)
    // A jump from right beside the wall grinds on it until the floor is far enough below, and that scrape is not
    // the speed you came with: the sample-and-hold still has it.
    const entry = hs > a.carrySpeed ? hs : a.carrySpeed
    if (entry < MOVE.wallMinSpeedMps || hs < 0.01) return
    const vx = vel.x / hs
    const vz = vel.z / hs
    const hull = hullOf(a)

    // Wall magnetism: no key toward the wall is needed. Probe to the left and the right of the line of travel,
    // and along it, and take the nearest wall that qualifies.
    let best = 1
    let nx = 0
    let ny = 0
    let nz = 0
    let brush = -1
    for (let i = 0; i < 3; i++) {
        const dx = i === 0 ? vz : i === 1 ? -vz : vx
        const dz = i === 0 ? -vx : i === 1 ? vx : vz
        v3set(p0, pos.x + dx * MOVE.wallReachM, pos.y, pos.z + dz * MOVE.wallReachM)
        traceBox(col, tr, pos, p0, HULL_MINS, hull)
        if (tr.fraction >= best || tr.allSolid) continue
        const n = tr.normal
        if (!isWall(w, n, tr.brush)) continue
        const nl = Math.sqrt(n.x * n.x + n.z * n.z)
        const closing = -(vx * n.x + vz * n.z) / nl
        // Head-on is a bounce, not a run; and nobody is pulled back to a wall they are leaving.
        if (closing > MOVE.wallHeadOnDot || closing < -MOVE.wallAwayDot) continue
        if (((wishX * n.x + wishZ * n.z) / nl) * wishScale > MOVE.wallAwayDot) continue
        if (a.lastWallBrush >= 0) {
            if (tr.brush === a.lastWallBrush) continue
            const m = a.lastWallNormal
            if (
                n.x * m.x + n.y * m.y + n.z * m.z > MOVE.wallSameDot &&
                Math.abs(wallPlaneDist(n, tr.endpos) - a.lastWallDist) < MOVE.wallSamePlaneM
            ) {
                continue
            }
        }
        best = tr.fraction
        nx = n.x
        ny = n.y
        nz = n.z
        brush = tr.brush
        v3copy(p1, tr.endpos)
    }
    if (best >= 1) return
    let dist = nx * p1.x + ny * p1.y + nz * p1.z - HULL_RADIUS * (Math.abs(nx) + Math.abs(nz))

    // Not just above the floor: that is a landing about to happen.
    v3set(p0, pos.x, pos.y - MOVE.wallGroundClearM, pos.z)
    traceBox(col, tr, pos, p0, HULL_MINS, hull)
    if (tr.fraction < 1 && tr.normal.y >= MOVE.walkNormalY) return

    let nl = Math.sqrt(nx * nx + nz * nz)
    if (!chestRay(col, a, nx / nl, nz / nl, MOVE.wallReachM)) return
    // If the ray found the same panel, the way it faces there is the wall: the sweep's normal is the first guess.
    const f = tr.normal
    if (tr.brush === brush && isWall(w, f, tr.brush) && f.x * nx + f.y * ny + f.z * nz > MOVE.wallBendDot) {
        nx = f.x
        ny = f.y
        nz = f.z
        brush = tr.brush
        dist = f.x * tr.endpos.x + f.y * tr.endpos.y + f.z * tr.endpos.z
        nl = Math.sqrt(nx * nx + nz * nz)
    }
    const hx = nx / nl
    const hz = nz / nl

    // Attach. The speed along the wall is the projection, or most of what you came in with if that is more: an
    // approach at an angle is not punished.
    let tx = -hz
    let tz = hx
    let along = vel.x * tx + vel.z * tz
    if (along < 0) {
        tx = -tx
        tz = -tz
        along = -along
    }
    const keep = MOVE.wallKeepFraction * entry
    if (along < keep) along = keep
    vel.x = tx * along
    vel.z = tz * along
    const vy = vel.y + MOVE.wallAttachUpMps
    vel.y = vy < MOVE.wallAttachMinUpMps ? MOVE.wallAttachMinUpMps : Math.min(vy, MOVE.wallAttachMaxUpMps)

    a.wallRunning = true
    a.wallTicks = 0
    a.wallAwayTicks = 0
    a.wallCoyoteTicks = 0
    v3set(a.wallNormal, nx, ny, nz)
    a.lastWallBrush = brush
    v3set(a.lastWallNormal, nx, ny, nz)
    a.lastWallDist = dist
    a.airJumps = 1
    a.wallSide = Math.cos(a.yaw) * hx - Math.sin(a.yaw) * hz < 0 ? 1 : -1
    w.events.push({ type: 'wallrunStart', actor: a.id, side: a.wallSide })
}

/** One tick on the wall. Returns false when the run ended, and the air model takes this tick instead. */
function wallRunTick(w: World, col: CollisionWorld, a: Actor, pressed: number): boolean {
    const pos = a.pos
    const vel = a.vel
    const n = a.wallNormal
    a.wallTicks++
    let nl = Math.sqrt(n.x * n.x + n.z * n.z)
    v3set(p0, pos.x - (n.x / nl) * MOVE.wallProbeM, pos.y, pos.z - (n.z / nl) * MOVE.wallProbeM)
    traceBox(col, tr, pos, p0, HULL_MINS, hullOf(a))
    let found = tr.fraction < 1 && !tr.allSolid && isWall(w, tr.normal, tr.brush)
    const offWallM = tr.fraction * MOVE.wallProbeM
    if (found) {
        v3copy(sweepNormal, tr.normal)
        const brush = tr.brush
        const dist = wallPlaneDist(tr.normal, tr.endpos)
        // The sweep says which panel the hull is on; the ray says which way that panel really faces (see
        // chestRay). A ray that lands on another panel is looking past the corner the hull has yet to reach.
        const rayHit = chestRay(col, a, n.x / nl, n.z / nl, MOVE.wallProbeM)
        if (rayHit && tr.brush === brush && isWall(w, tr.normal, tr.brush)) {
            a.lastWallDist = tr.normal.x * tr.endpos.x + tr.normal.y * tr.endpos.y + tr.normal.z * tr.endpos.z
        } else {
            v3copy(tr.normal, sweepNormal)
            tr.brush = brush
            a.lastWallDist = dist
        }
        found = tr.normal.x * n.x + tr.normal.y * n.y + tr.normal.z * n.z >= MOVE.wallBendDot
    }
    const m = tr.normal
    if (!found) {
        // The wall ran out or turned a corner: the only ending that leaves a moment to still jump off it.
        endWallRun(w, a, false, true)
        return false
    }
    // Speed along the wall is measured against the wall as it was and carried onto the wall as it is: a bend
    // turns the run, it does not tax it.
    let ox = -n.z / nl
    let oz = n.x / nl
    let along = vel.x * ox + vel.z * oz
    if (along < 0) {
        ox = -ox
        oz = -oz
        along = -along
    }
    v3copy(n, m)
    // The lockout follows the panel under the hand, so a long wall of several brushes is one wall.
    a.lastWallBrush = tr.brush
    v3copy(a.lastWallNormal, m)

    nl = Math.sqrt(n.x * n.x + n.z * n.z)
    const nx = n.x / nl
    const nz = n.z / nl
    let tx = -nz
    let tz = nx
    if (tx * ox + tz * oz < 0) {
        tx = -tx
        tz = -tz
    }

    if (a.wallTicks >= MOVE.wallRunTicks || (pressed & BTN_CROUCH) !== 0) {
        endWallRun(w, a, true, false)
        return false
    }
    if (wishScale > 0 && wishX * nx + wishZ * nz > MOVE.wallAwayDot) {
        if (++a.wallAwayTicks >= MOVE.wallAwayTicks) {
            endWallRun(w, a, false, false)
            return false
        }
    } else {
        a.wallAwayTicks = 0
    }

    const input = (wishX * tx + wishZ * tz) * wishScale
    if (input > MOVE.wallInputDeadzone) {
        // No friction on a wall and no cap above the run speed: a faster entry keeps all of it.
        if (along < MOVE.wallRunSpeedMps) along = Math.min(MOVE.wallRunSpeedMps, along + MOVE.wallRunAccelMps2 * DT)
    } else if (input < -MOVE.wallInputDeadzone) {
        along = Math.max(0, along - MOVE.wallBrakeMps2 * DT)
    }
    if (along < MOVE.wallEndSpeedMps) {
        endWallRun(w, a, false, false)
        return false
    }
    // The push toward the wall keeps the hull on it around gentle bends. It aims a finger's width off the surface,
    // not at it: a square hull dragged along a faceted curve catches its corner on every vertex and stops dead.
    const want = (offWallM - MOVE.wallGapM) / DT
    const stick = want > MOVE.wallStickMps ? MOVE.wallStickMps : want < -MOVE.wallStickMps ? -MOVE.wallStickMps : want
    vel.x = tx * along - nx * stick
    vel.z = tz * along - nz * stick
    runX = tx
    runZ = tz
    runSpeed = along

    // Which side the wall is on is about the view, not the travel: the camera rolls away from it.
    const side = Math.cos(a.yaw) * nx - Math.sin(a.yaw) * nz
    if (side < -0.2) a.wallSide = 1
    else if (side > 0.2) a.wallSide = -1
    return true
}

function clampWallFall(a: Actor): void {
    const vel = a.vel
    if (vel.y > MOVE.wallAttachMaxUpMps) vel.y = MOVE.wallAttachMaxUpMps
    else if (vel.y < -MOVE.wallMaxFallMps) vel.y = -MOVE.wallMaxFallMps
}

function endWallRun(w: World, a: Actor, push: boolean, coyote: boolean): void {
    a.wallRunning = false
    a.wallSide = 0
    a.wallAwayTicks = 0
    a.wallCooldown = MOVE.wallCooldownTicks
    if (coyote) a.wallCoyoteTicks = MOVE.wallCoyoteTicks
    if (push) {
        const n = a.wallNormal
        const nl = Math.sqrt(n.x * n.x + n.z * n.z)
        a.vel.x += (n.x / nl) * MOVE.wallPushOffMps
        a.vel.z += (n.z / nl) * MOVE.wallPushOffMps
    }
    w.events.push({ type: 'wallrunEnd', actor: a.id })
}

// ---- mantle --------------------------------------------------------------------------------------------------------

/**
 * Looks for a ledge top at (tx, tz) within reach above the feet, and checks the way there: straight up beside the
 * wall, then in over the lip. Returns the height to stand at, or NaN.
 */
function mantleTop(col: CollisionWorld, a: Actor, tx: number, tz: number, hull: Vec3): number {
    const pos = a.pos
    v3set(p0, tx, pos.y + MOVE.mantleReachUpM + 0.02, tz)
    v3set(p1, tx, pos.y + MOVE.mantleMinUpM, tz)
    traceBox(col, tr, p0, p1, HULL_MINS, hull)
    if (tr.startSolid || tr.fraction >= 1 || tr.normal.y < MOVE.walkNormalY) return NaN
    const topY = tr.endpos.y
    v3set(p0, pos.x, topY, pos.z)
    traceBox(col, tr, pos, p0, HULL_MINS, hull)
    if (tr.startSolid || tr.fraction < 1) return NaN
    v3set(p1, tx, topY, tz)
    traceBox(col, tr, p0, p1, HULL_MINS, hull)
    if (tr.startSolid || tr.fraction < 1) return NaN
    return topY
}

function tryMantle(w: World, col: CollisionWorld, a: Actor): boolean {
    // Ledge forgiveness: no button. Holding toward the wall and looking at it is the request.
    if (a.mantleCooldown > 0 || wishScale <= 0) return false
    const pos = a.pos
    const vel = a.vel
    if (!a.wallRunning && vel.y < -MOVE.mantleMaxFallMps) return false

    // The probe is as tall as a standing Runner even when the hull is low, so a lip above a crouched head counts.
    v3set(p0, pos.x + wishX * MOVE.mantleProbeM, pos.y, pos.z + wishZ * MOVE.mantleProbeM)
    traceBox(col, tr, pos, p0, HULL_MINS, HULL_STAND)
    if (tr.startSolid) traceBox(col, tr, pos, p0, HULL_MINS, HULL_LOW)
    if (tr.fraction >= 1 || tr.allSolid) return false
    const n = tr.normal
    const nl = Math.sqrt(n.x * n.x + n.z * n.z)
    if (n.y >= MOVE.walkNormalY || nl < 0.5) return false
    const dx = -n.x / nl
    const dz = -n.z / nl
    if (wishX * dx + wishZ * dz < MOVE.mantleFacingDot) return false
    if (-Math.sin(a.yaw) * dx - Math.cos(a.yaw) * dz < MOVE.mantleFacingDot) return false

    // From touching the wall, the hull's own depth and a little more puts all of it past the lip.
    const depth = 2 * HULL_RADIUS * (Math.abs(dx) + Math.abs(dz)) + MOVE.mantlePastLipM
    const tx = tr.endpos.x + dx * depth
    const tz = tr.endpos.z + dz * depth
    let low = false
    let topY = mantleTop(col, a, tx, tz, HULL_STAND)
    if (topY !== topY) {
        // No room to arrive standing: arrive crouched.
        topY = mantleTop(col, a, tx, tz, HULL_LOW)
        if (topY !== topY) return false
        low = true
    }
    const height = topY - pos.y

    const hs = Math.sqrt(vel.x * vel.x + vel.z * vel.z)
    const entry = hs > a.carrySpeed ? hs : a.carrySpeed
    a.mantleSpeed = Math.max(MOVE.mantleKeep * entry, MOVE.mantleMinExitMps)
    if (hs > 0.5 && (vel.x * dx + vel.z * dz) / hs >= MOVE.mantleStraightDot) {
        v3set(a.mantleDir, vel.x / hs, 0, vel.z / hs)
    } else v3set(a.mantleDir, dx, 0, dz)

    if (a.wallRunning) endWallRun(w, a, false, false)
    if (a.grapple === GRAPPLE_ATTACHED) releaseGrapple(w, a, false)
    a.mantling = true
    a.mantleTicks = 0
    a.mantleDuration = Math.round(
        MOVE.mantleBaseTicks + MOVE.mantleHeightTicks * Math.min(1, height / MOVE.mantleReachUpM),
    )
    v3copy(a.mantleFrom, pos)
    v3set(a.mantleTo, tx, topY, tz)
    a.wallCoyoteTicks = 0
    a.onGround = false
    a.crouched = low
    v3set(vel, 0, 0, 0)
    w.events.push({ type: 'mantle', actor: a.id, height })
    return true
}

/** The mantle is a traced path, not physics: up first, then in. Collision was checked when it started. */
function advanceMantle(w: World, a: Actor): void {
    const from = a.mantleFrom
    const to = a.mantleTo
    a.mantleTicks++
    if (a.mantleTicks < a.mantleDuration) {
        const t = a.mantleTicks / a.mantleDuration
        const rise = 1 - (1 - t) * (1 - t)
        const run = t * t
        v3set(a.pos, from.x + (to.x - from.x) * run, from.y + (to.y - from.y) * rise, from.z + (to.z - from.z) * run)
        v3set(a.vel, 0, 0, 0)
        return
    }
    v3copy(a.pos, to)
    v3set(a.vel, a.mantleDir.x * a.mantleSpeed, 0, a.mantleDir.z * a.mantleSpeed)
    a.mantling = false
    a.mantleCooldown = MOVE.mantleCooldownTicks
    a.onGround = true
    v3set(a.groundNormal, 0, 1, 0)
    a.airTicks = 0
    a.groundTicks = 0
    a.jumpedOff = false
    a.airJumps = 1
    a.lastWallBrush = -1
    a.fallSpeed = 0
    // The mantle-hop: a jump pressed on the way up fires as you arrive, with the speed just handed back.
    if (a.jumpBufferTicks > 0) groundJump(w, a, false)
}

// ---- grapple -------------------------------------------------------------------------------------------------------

function stepGrapple(w: World, col: CollisionWorld, a: Actor, buttons: number): void {
    // The press arrives through its buffer, so one made just before the cooldown ends still fires. A press while
    // the hook is out is deliberately nothing.
    if (a.grapple === GRAPPLE_IDLE) {
        if (a.grappleBufferTicks <= 0 || a.grappleCooldown > 0) return
        a.grappleBufferTicks = 0
        a.grapple = GRAPPLE_FLYING
        eyePos(a, a.grapplePoint)
        viewDir(a.grappleDir, a.yaw, a.pitch)
        a.grappleLen = 0
        a.grappleEnemy = -1
        a.grappleTicks = 0
        w.events.push({ type: 'grappleFire', actor: a.id })
        // The hook flies on the tick it is fired: no dead tick between the press and the rope.
    }
    if (a.grapple === GRAPPLE_FLYING) flyHook(w, col, a)
    else holdGrapple(w, col, a, (buttons & BTN_GRAPPLE) !== 0)
}

function flyHook(w: World, col: CollisionWorld, a: Actor): void {
    const tip = a.grapplePoint
    const left = MOVE.grappleBiteM - a.grappleLen
    const reach = MOVE.grappleHookSpeedMps * DT
    const step = reach < left ? reach : left
    v3set(p0, tip.x + a.grappleDir.x * step, tip.y + a.grappleDir.y * step, tip.z + a.grappleDir.z * step)
    traceRay(col, tr, tip, p0)

    // Enemies stop the hook only up to where the world does.
    let enemy: Enemy | null = null
    let nearest = 2
    const enemies = w.enemies
    for (let i = 0; i < enemies.length; i++) {
        const e = enemies[i]
        if (!e.alive) continue
        const s = hookVsCapsule(tip, tr.endpos, e)
        if (s >= 0 && s < nearest) {
            nearest = s
            enemy = e
        }
    }
    if (enemy !== null) {
        attachGrapple(w, a, enemy)
        return
    }
    if (tr.fraction < 1) {
        const refused = tr.allSolid || tr.brush < 0 || (w.level.brushes[tr.brush].flags & SURF_NOGRAPPLE) !== 0
        v3copy(tip, tr.endpos)
        if (refused) releaseGrapple(w, a, false)
        else attachGrapple(w, a, null)
        return
    }
    v3copy(tip, p0)
    a.grappleLen += step
    if (a.grappleLen >= MOVE.grappleBiteM - 1e-6) releaseGrapple(w, a, false)
}

/**
 * Closest approach of the hook's step to the enemy's capsule (its axis is vertical). Returns where along the step
 * that is, 0 to 1, when it passes within the radius, and -1 otherwise.
 */
function hookVsCapsule(from: Vec3, to: Vec3, e: Enemy): number {
    const r = e.radius
    const half = e.height * 0.5
    const y0 = e.pos.y + (r < half ? r : half)
    const axis = e.pos.y + (e.height - r > half ? e.height - r : half) - y0
    const dx = to.x - from.x
    const dy = to.y - from.y
    const dz = to.z - from.z
    const rx = from.x - e.pos.x
    const ry = from.y - y0
    const rz = from.z - e.pos.z
    const aa = dx * dx + dy * dy + dz * dz
    const ee = axis * axis
    const f = axis * ry
    let s = 0
    let t = 0
    if (aa > 1e-12) {
        const c = dx * rx + dy * ry + dz * rz
        if (ee <= 1e-12) {
            s = clamp01(-c / aa)
        } else {
            const b = dy * axis
            const denom = aa * ee - b * b
            s = denom > 1e-12 ? clamp01((b * f - c * ee) / denom) : 0
            t = (b * s + f) / ee
            if (t < 0) {
                t = 0
                s = clamp01(-c / aa)
            } else if (t > 1) {
                t = 1
                s = clamp01((b - c) / aa)
            }
        }
    } else if (ee > 1e-12) {
        t = clamp01(f / ee)
    }
    const cx = rx + dx * s
    const cy = ry + dy * s - axis * t
    const cz = rz + dz * s
    const reach = r + MOVE.grappleEnemyPadM
    return cx * cx + cy * cy + cz * cz <= reach * reach ? s : -1
}

function clamp01(x: number): number {
    return x < 0 ? 0 : x > 1 ? 1 : x
}

function findEnemy(w: World, id: number): Enemy | null {
    const enemies = w.enemies
    for (let i = 0; i < enemies.length; i++) if (enemies[i].id === id) return enemies[i]
    return null
}

function attachGrapple(w: World, a: Actor, enemy: Enemy | null): void {
    const pos = a.pos
    const vel = a.vel
    const anchor = a.grapplePoint
    if (enemy !== null) {
        v3set(anchor, enemy.pos.x, enemy.pos.y + enemy.height * 0.5, enemy.pos.z)
        if (enemy.flinchTicks < MOVE.grappleEnemyFlinchTicks) enemy.flinchTicks = MOVE.grappleEnemyFlinchTicks
    }
    a.grapple = GRAPPLE_ATTACHED
    a.grappleEnemy = enemy !== null ? enemy.id : -1
    a.grappleTicks = 0
    a.grappleArmed = false
    a.grappleBlockedTicks = 0
    const dx = anchor.x - pos.x
    const dy = anchor.y - (pos.y + MOVE.grappleChestM)
    const dz = anchor.z - pos.z
    a.grappleLen = Math.sqrt(dx * dx + dy * dy + dz * dz)
    // A hook above you is a sling and may pull to the full ceiling. A hook on the floor ahead is only a tug: it adds
    // a fixed gain to the speed you arrived with, so a run cannot buy top speed from flat ground in one second.
    const hs0 = Math.sqrt(vel.x * vel.x + vel.z * vel.z)
    const elev = a.grappleLen > 1e-6 ? dy / a.grappleLen : 0
    const lowCapMps = Math.min(
        MOVE.grapplePullMaxSpeedMps,
        Math.max(MOVE.grappleLowCapMinMps, hs0 + MOVE.grappleLowGainMps),
    )
    a.grappleCapMps = lowCapMps + (MOVE.grapplePullMaxSpeedMps - lowCapMps) * saturate(elev / MOVE.grappleFullCapElev)

    // The rope catches a fall, and it never leaves you standing: from the ground it pops you into the air.
    if (vel.y < 0) vel.y *= MOVE.grappleAttachFallKeep
    if (a.onGround) {
        if (vel.y < MOVE.grappleAttachLiftMps) vel.y = MOVE.grappleAttachLiftMps
        a.onGround = false
        a.jumpedOff = true
    }
    a.airJumps = 1
    a.lastWallBrush = -1
    a.wallCoyoteTicks = 0
    // A jump buffered before the hook bit would cut the rope on the spot.
    a.jumpBufferTicks = 0
    if (a.knockbackTicks < MOVE.knockbackTicks) a.knockbackTicks = MOVE.knockbackTicks
    if (a.wallRunning) endWallRun(w, a, false, false)
    w.events.push({ type: 'grappleAttach', actor: a.id, pos: v3clone(anchor), enemy: a.grappleEnemy })
}

/** Attached: follow a moving anchor, then every reason to let go that does not depend on this tick's velocity. */
function holdGrapple(w: World, col: CollisionWorld, a: Actor, held: boolean): void {
    const pos = a.pos
    const anchor = a.grapplePoint
    a.grappleTicks++
    let near = MOVE.grappleNearM
    if (a.grappleEnemy >= 0) {
        const e = findEnemy(w, a.grappleEnemy)
        if (e === null || !e.alive) {
            releaseGrapple(w, a, true)
            return
        }
        v3set(anchor, e.pos.x, e.pos.y + e.height * 0.5, e.pos.z)
        near = MOVE.grappleNearEnemyM
    }
    if ((!held && a.grappleTicks >= MOVE.grappleMinHoldTicks) || a.grappleTicks >= MOVE.grappleMaxTicks) {
        releaseGrapple(w, a, true)
        return
    }
    const dx = anchor.x - pos.x
    const dy = anchor.y - (pos.y + MOVE.grappleChestM)
    const dz = anchor.z - pos.z
    const dist = Math.sqrt(dx * dx + dy * dy + dz * dz)
    if (dist < near) {
        releaseGrapple(w, a, true)
        return
    }

    // A rope around a corner is a rope that lets go, after a moment's grace for a pillar passing by.
    const ex = pos.x - anchor.x
    const ey = pos.y + a.eyeHeight - anchor.y
    const ez = pos.z - anchor.z
    const el = Math.sqrt(ex * ex + ey * ey + ez * ez)
    if (el > 0.2) {
        // Stop a little short: the anchor sits on a surface, and the ray must not report that surface.
        const k = 0.05 / el
        v3set(p0, pos.x, pos.y + a.eyeHeight, pos.z)
        v3set(p1, anchor.x + ex * k, anchor.y + ey * k, anchor.z + ez * k)
        traceRay(col, tr, p0, p1)
        if (tr.fraction < 1) {
            if (++a.grappleBlockedTicks >= MOVE.grappleBlockedTicks) {
                // What the rope wrapped around takes the hook if it could have taken it in flight: a beam between
                // you and the anchor is a nearer anchor, not a dead click. An enemy's anchor is the enemy, so no.
                const refused =
                    a.grappleEnemy >= 0 ||
                    tr.allSolid ||
                    tr.brush < 0 ||
                    (w.level.brushes[tr.brush].flags & SURF_NOGRAPPLE) !== 0
                if (refused) {
                    releaseGrapple(w, a, true)
                    return
                }
                v3copy(anchor, tr.endpos)
                a.grappleBlockedTicks = 0
                const rx = anchor.x - pos.x
                const ry = anchor.y - (pos.y + MOVE.grappleChestM)
                const rz = anchor.z - pos.z
                a.grappleLen = Math.sqrt(rx * rx + ry * ry + rz * rz)
                return
            }
        } else {
            a.grappleBlockedTicks = 0
        }
    }

    // An anchor above pulls you off the ground, however you came to touch it.
    if (a.onGround && dy > 0.2 * dist) {
        if (a.vel.y < MOVE.grappleAttachLiftMps) a.vel.y = MOVE.grappleAttachLiftMps
        a.onGround = false
        a.jumpedOff = true
    }
}

/** The pull, after the tick's acceleration model so that strafing bends the line. */
function grapplePull(w: World, a: Actor): void {
    const pos = a.pos
    const vel = a.vel
    const anchor = a.grapplePoint
    let dx = anchor.x - pos.x
    let dy = anchor.y - (pos.y + MOVE.grappleChestM)
    let dz = anchor.z - pos.z
    const dist = Math.sqrt(dx * dx + dy * dy + dz * dz)
    if (dist < 1e-6) {
        releaseGrapple(w, a, true)
        return
    }
    dx /= dist
    dy /= dist
    dz /= dist
    // A steep rope that has started to pull against your travel would winch your speed away: let go and keep it.
    if (a.grappleTicks >= MOVE.grappleHopMinTicks && dy > MOVE.grappleSteepDirY && dx * vel.x + dz * vel.z < 0) {
        releaseGrapple(w, a, true)
        return
    }
    let closing = vel.x * dx + vel.y * dy + vel.z * dz
    // Once you have really closed on the anchor, flying past it lets go: that is the sling.
    if (closing >= MOVE.grappleArmMps) {
        a.grappleArmed = true
    } else if (a.grappleArmed && closing < 0) {
        releaseGrapple(w, a, true)
        return
    }

    const ramp = a.grappleTicks / MOVE.grapplePullRampTicks
    const target = MOVE.grapplePullMinMps + (MOVE.grapplePullMaxMps - MOVE.grapplePullMinMps) * (ramp < 1 ? ramp : 1)
    if (closing < target) {
        const before = Math.sqrt(vel.x * vel.x + vel.y * vel.y + vel.z * vel.z)
        const want = target - closing
        const step = MOVE.grapplePullAccelMps2 * DT
        const add = step < want ? step : want
        vel.x += dx * add
        vel.y += dy * add
        vel.z += dz * add
        // The pull steers a fast Runner, it does not make one faster: no speed above the ceiling comes from it.
        const cap = before > a.grappleCapMps ? before : a.grappleCapMps
        const now = Math.sqrt(vel.x * vel.x + vel.y * vel.y + vel.z * vel.z)
        if (now > cap) {
            const k = cap / now
            vel.x *= k
            vel.y *= k
            vel.z *= k
        }
        closing = vel.x * dx + vel.y * dy + vel.z * dz
    }
    // The rope reels in and never pays out: at full stretch the outward part of the velocity is gone.
    if (dist >= a.grappleLen && closing < 0) {
        vel.x -= dx * closing
        vel.y -= dy * closing
        vel.z -= dz * closing
    }
    if (dist < a.grappleLen) a.grappleLen = dist
}

/** Ends the hook's flight or the attachment. hop: the release may add its upward kick (not into a mantle). */
function releaseGrapple(w: World, a: Actor, hop: boolean): void {
    const attached = a.grapple === GRAPPLE_ATTACHED
    a.grapple = GRAPPLE_IDLE
    a.grappleEnemy = -1
    a.grappleArmed = false
    a.grappleBlockedTicks = 0
    if (attached) {
        const vel = a.vel
        if (hop && !a.onGround && a.grappleTicks >= MOVE.grappleHopMinTicks) {
            // Holding is always safe: every held grapple ends with its speed kept and a little lift under it.
            if (vel.y < MOVE.grappleReleaseHopCapMps) {
                vel.y = Math.min(vel.y + MOVE.grappleReleaseHopMps, MOVE.grappleReleaseHopCapMps)
            }
            if (vel.y > MOVE.grappleExitUpMaxMps) vel.y = MOVE.grappleExitUpMaxMps
        }
        if (a.knockbackTicks < MOVE.knockbackTicks) a.knockbackTicks = MOVE.knockbackTicks
        // The cooldown grows with the time attached, so a tap is cheap but a chain of taps is not free flight.
        a.grappleCooldown = Math.round(
            MOVE.grappleMissCooldownTicks +
                (MOVE.grappleCooldownTicks - MOVE.grappleMissCooldownTicks) *
                    Math.min(1, a.grappleTicks / MOVE.grappleFullCooldownTicks),
        )
    } else {
        a.grappleCooldown = MOVE.grappleMissCooldownTicks
    }
    w.events.push({ type: 'grappleRelease', actor: a.id, attached })
}

// ---- the move ------------------------------------------------------------------------------------------------------

/**
 * Quake's slide move: sweep the hull along the velocity, and on a hit clip the velocity to the plane and spend
 * the rest of the tick sliding along it. Two planes make a crease to slide along; three stop the move. Returns
 * true when anything was hit.
 */
function slideMove(col: CollisionWorld, a: Actor, hull: Vec3): boolean {
    const pos = a.pos
    const vel = a.vel
    const planes = clipPlanes
    const grounded = a.onGround
    let count = 0
    if (grounded) {
        planes[0] = a.groundNormal.x
        planes[1] = a.groundNormal.y
        planes[2] = a.groundNormal.z
        count = 1
    }
    const speed = Math.sqrt(vel.x * vel.x + vel.y * vel.y + vel.z * vel.z)
    if (speed < 1e-9) return false
    // The direction of travel is a plane too: nothing below may turn the move back on itself.
    planes[count * 3] = vel.x / speed
    planes[count * 3 + 1] = vel.y / speed
    planes[count * 3 + 2] = vel.z / speed
    count++

    let timeLeft = DT
    let hit = false
    for (let bump = 0; bump < MAX_BUMPS; bump++) {
        v3set(p0, pos.x + vel.x * timeLeft, pos.y + vel.y * timeLeft, pos.z + vel.z * timeLeft)
        traceBox(col, tr, pos, p0, HULL_MINS, hull)
        if (tr.allSolid) {
            // Inside something: do not build up falling speed while the next ticks work their way out.
            vel.y = 0
            return true
        }
        if (tr.fraction > 0) v3copy(pos, tr.endpos)
        if (tr.fraction >= 1) break
        hit = true
        timeLeft -= timeLeft * tr.fraction
        if (count >= MAX_CLIP_PLANES) {
            v3set(vel, 0, 0, 0)
            return true
        }
        const nx = tr.normal.x
        const ny = tr.normal.y
        const nz = tr.normal.z
        let same = false
        for (let i = 0; i < count; i++) {
            if (nx * planes[i * 3] + ny * planes[i * 3 + 1] + nz * planes[i * 3 + 2] > 0.99) {
                vel.x += nx * NUDGE_MPS
                vel.y += ny * NUDGE_MPS
                vel.z += nz * NUDGE_MPS
                same = true
                break
            }
        }
        if (same) continue
        planes[count * 3] = nx
        planes[count * 3 + 1] = ny
        planes[count * 3 + 2] = nz
        count++

        const before = Math.sqrt(vel.x * vel.x + vel.y * vel.y + vel.z * vel.z)
        let single = true
        for (let i = 0; i < count; i++) {
            const ix = planes[i * 3]
            const iy = planes[i * 3 + 1]
            const iz = planes[i * 3 + 2]
            const into = vel.x * ix + vel.y * iy + vel.z * iz
            if (into >= CLIP_SLACK_MPS) continue
            let back = into < 0 ? into * OVERCLIP : into / OVERCLIP
            let cx = vel.x - ix * back
            let cy = vel.y - iy * back
            let cz = vel.z - iz * back
            let stuck = false
            for (let j = 0; j < count && !stuck; j++) {
                if (j === i) continue
                const jx = planes[j * 3]
                const jy = planes[j * 3 + 1]
                const jz = planes[j * 3 + 2]
                const intoJ = cx * jx + cy * jy + cz * jz
                if (intoJ >= CLIP_SLACK_MPS) continue
                single = false
                back = intoJ < 0 ? intoJ * OVERCLIP : intoJ / OVERCLIP
                cx -= jx * back
                cy -= jy * back
                cz -= jz * back
                if (cx * ix + cy * iy + cz * iz >= 0) continue
                // Clipping to the second plane went back into the first: slide along the crease they make.
                let dx = iy * jz - iz * jy
                let dy = iz * jx - ix * jz
                let dz = ix * jy - iy * jx
                const dl = Math.sqrt(dx * dx + dy * dy + dz * dz)
                if (dl < 1e-9) {
                    stuck = true
                    break
                }
                dx /= dl
                dy /= dl
                dz /= dl
                const d = dx * vel.x + dy * vel.y + dz * vel.z
                cx = dx * d
                cy = dy * d
                cz = dz * d
                for (let k = 0; k < count; k++) {
                    if (k === i || k === j) continue
                    if (cx * planes[k * 3] + cy * planes[k * 3 + 1] + cz * planes[k * 3 + 2] >= CLIP_SLACK_MPS) continue
                    // A corner of three planes: stop dead.
                    stuck = true
                    break
                }
            }
            if (stuck) {
                v3set(vel, 0, 0, 0)
                return true
            }
            vel.x = cx
            vel.y = cy
            vel.z = cz
            break
        }
        // Feet on the ground meeting another walkable plane (the foot of a ramp, the flat at the end of one) is a
        // change of direction, not an impact: the speed carries over. Landing from the air is not this.
        if (grounded && single && ny >= MOVE.walkNormalY) {
            const after = Math.sqrt(vel.x * vel.x + vel.y * vel.y + vel.z * vel.z)
            if (after > 1e-6) {
                const k = before / after
                vel.x *= k
                vel.y *= k
                vel.z *= k
            }
        }
    }
    return hit
}

/**
 * The slide move, and when it was blocked the same move again from a step higher, pushed back down afterwards:
 * stairs, curbs, and the lip of a ledge caught while falling. The step is kept only when it lands on something
 * walkable and gets further than the plain move did.
 */
function stepSlideMove(col: CollisionWorld, a: Actor): void {
    const pos = a.pos
    const vel = a.vel
    const hull = hullOf(a)
    v3copy(startPos, pos)
    v3copy(startVel, vel)
    if (!slideMove(col, a, hull)) return

    v3set(p0, startPos.x, startPos.y + MOVE.stepHeightM, startPos.z)
    traceBox(col, tr, startPos, p0, HULL_MINS, hull)
    if (tr.allSolid) return
    const stepUp = tr.endpos.y - startPos.y
    if (stepUp < 0.01) return

    v3copy(savePos, pos)
    v3copy(saveVel, vel)
    v3copy(pos, tr.endpos)
    v3copy(vel, startVel)
    slideMove(col, a, hull)

    v3set(p0, pos.x, pos.y - stepUp, pos.z)
    traceBox(col, tr, pos, p0, HULL_MINS, hull)
    let keep = !tr.allSolid && !(tr.fraction < 1 && tr.normal.y < MOVE.walkNormalY)
    if (keep) {
        const sx = tr.endpos.x - startPos.x
        const sz = tr.endpos.z - startPos.z
        const px = savePos.x - startPos.x
        const pz = savePos.z - startPos.z
        keep = sx * sx + sz * sz > px * px + pz * pz + 1e-12
    }
    if (!keep) {
        v3copy(pos, savePos)
        v3copy(vel, saveVel)
        return
    }
    v3copy(pos, tr.endpos)
    if (tr.fraction < 1) {
        const n = tr.normal
        const into = vel.x * n.x + vel.y * n.y + vel.z * n.z
        if (into < 0) {
            vel.x -= n.x * into
            vel.y -= n.y * into
            vel.z -= n.z * into
        }
    }
    // The feet jumped up a step; the eye must not. Sink it by the rise and let the eye lerp carry it back.
    const rise = pos.y - startPos.y
    if (rise > 0.01) {
        const floor = (a.crouched ? EYE_HEIGHT_LOW : EYE_HEIGHT) - MOVE.eyeMaxLagM
        const sunk = a.eyeHeight - rise
        a.eyeHeight = sunk > floor ? sunk : floor < a.eyeHeight ? floor : a.eyeHeight
    }
}
