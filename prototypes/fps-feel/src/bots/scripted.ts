// Scripted input: the smallest bot there is. A script is a list of segments, each holding some keys for some ticks
// and saying where to look. Tests, the metrics tool and the capture tool all drive the simulation with these, so a
// number in a table or a frame in a capture can be reproduced exactly by naming a script.
//
// A segment looks one of four ways, first match wins: at an enemy (`aimEnemy`, perfect tracking), at a point
// (`lookAt`), along its own velocity (`followVel`, which with a strafe key held is a perfect air strafe), or it
// starts from `yaw` / `pitch` when given and turns at `turnRate` / `pitchRate`. With none of them it keeps looking
// where it looked.
//
// Two ways to drive one: runScript steps the world itself; makeScriptPlayer and nextScriptCmd only fill in the next
// InputCmd, for a caller that owns the loop (the browser's test hook).

import type { CollisionWorld } from '../sim/collide.ts'
import { makeTrace, traceBox } from '../sim/collide.ts'
import {
    GYM_SPAWN_RAMP,
    GYM_SPAWN_RANGE,
    GYM_SPAWN_STRAIGHT,
    GYM_TARGET_8M,
    GYM_TARGET_20M,
    GYM_TARGET_45M,
} from '../sim/level.ts'
import type { Rng, Vec3 } from '../sim/math.ts'
import {
    clamp,
    pitchOf,
    rngInt,
    rngMake,
    rngNext,
    rngRange,
    v3,
    v3copy,
    v3lenXZ,
    v3set,
    wrapAngle,
    yawOf,
} from '../sim/math.ts'
import { eyePos, spawnActor } from '../sim/player.ts'
import { MOVE } from '../sim/tuning.ts'
import type { Actor, InputCmd, World } from '../sim/types.ts'
import {
    BTN_CROUCH,
    BTN_FIRE,
    BTN_GRAPPLE,
    BTN_JUMP,
    DT,
    HULL_HEIGHT,
    HULL_HEIGHT_LOW,
    HULL_RADIUS,
    WEAPON_COUNT,
    WEAPON_KICKSHOT,
    WEAPON_LANCE,
    WEAPON_STITCH,
    WEAPON_THUMPER,
} from '../sim/types.ts'
import { makeCmd, stepWorld } from '../sim/world.ts'

export type ScriptSegment = {
    ticks: number
    moveX?: number // strafe, -1 (left) .. 1 (right)
    moveZ?: number // -1 (back) .. 1 (forward)
    buttons?: number // BTN_* bits held for the whole segment
    tap?: number // BTN_* bits pressed on the segment's first tick only
    select?: number // weapon to select on the first tick
    yaw?: number // radians, set on the first tick
    pitch?: number
    turnRate?: number // radians per second, positive turns left
    pitchRate?: number // radians per second, positive looks up
    lookAt?: Vec3 // a world point to keep the crosshair on
    aimEnemy?: number // index in world.enemies to keep the crosshair on
    aimHeight?: number // how far up its capsule to aim, 0..1: 0.5 by default, 0.9 for the crit zone
    followVel?: boolean // yaw follows the direction of travel, led just enough that a held strafe key gains the most
    hop?: boolean // press jump just before each landing, so every hop is a buffered one that keeps all its speed
    // End the segment early, after at least one tick: when the actor is in the named state, or when the function
    // says so. `ticks` is then the time limit. This is what lets a route survive a change of tuning.
    until?: ScriptUntil | ((a: Actor, w: World) => boolean)
}

export type ScriptUntil = 'ground' | 'air' | 'wall' | 'slide' | 'mantle'

export type Script = {
    name: string
    spawn: number // index in level.spawns to start from, or -1 to start wherever the actor is
    segments: ScriptSegment[]
}

export type ScriptPlayer = {
    script: Script
    segment: number
    tick: number // ticks already played of the current segment
    yaw: number
    pitch: number
    started: boolean
    jumpDown: boolean // the hop helper held jump last tick: it has to let go to press again
}

export type ScriptResult = {
    ticks: number
    topSpeed: number // horizontal, m/s
    avgSpeed: number // horizontal, m/s, mean over the run
    distance: number // horizontal path length, m
    endPos: Vec3
}

/** Total length of a script in ticks. */
export function scriptTicks(script: Script): number {
    let n = 0
    for (const s of script.segments) n += s.ticks
    return n
}

/** The same segments `times` over: hops, strafe switches, trigger pulls. */
export function repeat(times: number, segments: ScriptSegment[]): ScriptSegment[] {
    const out: ScriptSegment[] = []
    for (let i = 0; i < times; i++) for (const s of segments) out.push(s)
    return out
}

export function makeScriptPlayer(script: Script): ScriptPlayer {
    return { script, segment: 0, tick: 0, yaw: 0, pitch: 0, started: false, jumpDown: false }
}

const PITCH_LIMIT = (89 * Math.PI) / 180
// A press this many ticks ahead of the landing sits well inside both the jump buffer (12 ticks) and the window in
// which the simulation reads a press as "hop on landing" and not as a double jump (0.1 s of fall).
const HOP_LEAD_TICKS = 4

const eye = v3()
const aimPoint = v3()
const hullMins = v3()
const hullMaxs = v3()
const below = v3()
const tr = makeTrace()

/**
 * How far the view sits off the direction of travel in a perfect air strafe, radians. The air rule adds its full
 * step only while the speed along the wish direction is under the cap less that step, and gains the most right at
 * that edge: the strafe key's direction a hair forward of square to the velocity, the view that much behind the
 * turn. Read from MOVE, so the script stays perfect when the air constants are tuned.
 */
function strafeLead(speed: number): number {
    const step = MOVE.airAccelPerS * MOVE.runSpeedMps * DT
    const cap = speed < MOVE.airLowSpeedMps ? MOVE.airLowSpeedMps : MOVE.airWishCapMps
    return Math.asin(clamp((cap - step) / speed, 0, 1))
}

/** True when a falling actor reaches walkable ground within the hop lead. */
function landingSoon(w: World, a: Actor): boolean {
    if (a.vel.y >= 0) return false
    v3set(hullMins, -HULL_RADIUS, 0, -HULL_RADIUS)
    v3set(hullMaxs, HULL_RADIUS, a.crouched ? HULL_HEIGHT_LOW : HULL_HEIGHT, HULL_RADIUS)
    v3set(below, a.pos.x, a.pos.y + a.vel.y * HOP_LEAD_TICKS * DT - 0.02, a.pos.z)
    traceBox(w.level.col as CollisionWorld, tr, a.pos, below, hullMins, hullMaxs)
    return tr.fraction < 1 && tr.normal.y >= 0.7
}

function untilMet(s: ScriptSegment, a: Actor, w: World): boolean {
    const u = s.until
    if (u === undefined) return false
    if (typeof u === 'function') return u(a, w)
    if (u === 'ground') return a.onGround
    if (u === 'air') return !a.onGround && !a.wallRunning && !a.mantling
    if (u === 'wall') return a.wallRunning
    if (u === 'slide') return a.sliding
    return a.mantling
}

/**
 * Writes the next tick of input for `actorId` into `out` and advances the player. Returns false once the script
 * is over; `out` is then neutral, still looking where the script last looked.
 */
export function nextScriptCmd(p: ScriptPlayer, w: World, actorId: number, out: InputCmd): boolean {
    const a = w.actors[actorId]
    if (!p.started) {
        p.started = true
        p.yaw = a.yaw
        p.pitch = a.pitch
    }
    const segments = p.script.segments
    while (p.segment < segments.length) {
        const cur = segments[p.segment]
        if (p.tick < cur.ticks && !(p.tick > 0 && untilMet(cur, a, w))) break
        p.segment++
        p.tick = 0
    }
    out.moveX = 0
    out.moveZ = 0
    out.buttons = 0
    out.select = -1
    out.yaw = p.yaw
    out.pitch = p.pitch
    if (p.segment >= segments.length) return false

    const s = segments[p.segment]
    const first = p.tick === 0
    out.moveX = s.moveX ?? 0
    out.moveZ = s.moveZ ?? 0
    out.buttons = s.buttons ?? 0
    if (first) {
        if (s.tap !== undefined) out.buttons |= s.tap
        if (s.select !== undefined) out.select = s.select
        if (s.yaw !== undefined) p.yaw = s.yaw
        if (s.pitch !== undefined) p.pitch = s.pitch
    }

    let aiming = false
    if (s.aimEnemy !== undefined) {
        const e = w.enemies[s.aimEnemy]
        if (e !== undefined && e.alive) {
            v3set(aimPoint, e.pos.x, e.pos.y + e.height * (s.aimHeight ?? 0.5), e.pos.z)
            aiming = true
        }
        // A dead drone's slot is kept for its replacement: the view waits where it was until the new one is up.
    } else if (s.lookAt !== undefined) {
        v3copy(aimPoint, s.lookAt)
        aiming = true
    } else if (s.followVel === true) {
        const speed = v3lenXZ(a.vel)
        if (speed > 0.5) p.yaw = yawOf(a.vel.x, a.vel.z) + (s.moveX ?? 0) * strafeLead(speed)
    } else {
        if (s.turnRate !== undefined) p.yaw += s.turnRate * DT
        if (s.pitchRate !== undefined) p.pitch += s.pitchRate * DT
    }
    if (aiming) {
        eyePos(a, eye)
        const dx = aimPoint.x - eye.x
        const dz = aimPoint.z - eye.z
        p.yaw = yawOf(dx, dz)
        p.pitch = pitchOf(dx, aimPoint.y - eye.y, dz)
    }
    p.yaw = wrapAngle(p.yaw)
    p.pitch = clamp(p.pitch, -PITCH_LIMIT, PITCH_LIMIT)
    out.yaw = p.yaw
    out.pitch = p.pitch

    if (s.hop === true) {
        const press = !p.jumpDown && !a.mantling && (a.onGround || landingSoon(w, a))
        if (press) out.buttons |= BTN_JUMP
        p.jumpDown = press
    } else {
        p.jumpDown = (out.buttons & BTN_JUMP) !== 0
    }
    p.tick++
    return true
}

const cmds: InputCmd[] = []
const scriptCmd = makeCmd()

/**
 * Plays a script to its end, stepping the world: the script's actor gets its commands, every other actor stands
 * still. `onTick` runs after each step, with that tick's events still in the world; returning true stops the run.
 */
export function runScript(
    w: World,
    actorId: number,
    script: Script,
    onTick?: (w: World, tick: number) => boolean | void,
): ScriptResult {
    const a = w.actors[actorId]
    if (script.spawn >= 0) spawnActor(w, a, w.level.spawns[script.spawn])
    const player = makeScriptPlayer(script)
    cmds.length = 0
    cmds[actorId] = scriptCmd
    let ticks = 0
    let topSpeed = 0
    let speedSum = 0
    let distance = 0
    while (nextScriptCmd(player, w, actorId, scriptCmd)) {
        const x = a.pos.x
        const z = a.pos.z
        stepWorld(w, cmds)
        ticks++
        const speed = v3lenXZ(a.vel)
        if (speed > topSpeed) topSpeed = speed
        speedSum += speed
        distance += Math.hypot(a.pos.x - x, a.pos.z - z)
        if (onTick !== undefined && onTick(w, ticks) === true) break
    }
    return {
        ticks,
        topSpeed,
        avgSpeed: ticks > 0 ? speedSum / ticks : 0,
        distance,
        endPos: v3(a.pos.x, a.pos.y, a.pos.z),
    }
}

// ---- named scripts, all for the gym --------------------------------------------------------------------------------

const EAST = -Math.PI / 2
const WEST = Math.PI / 2

/** Hold forward down the straight for five seconds: acceleration, run speed, nothing else. */
export const RUN_STRAIGHT: Script = {
    name: 'run-straight',
    spawn: GYM_SPAWN_STRAIGHT,
    segments: [{ ticks: 600, moveZ: 1, yaw: EAST, pitch: 0 }],
}

// One strafe swing: 21 ticks a side is four swings a hop. Shorter swings stay closer to the lane's axis and gain the
// same, because a perfect strafe adds speed at a rate that does not depend on how far you have turned.
const SWING_TICKS = 21

/**
 * Strafe-jump the straight: a short run-up, then buffered hops with no forward key, the strafe key switching sides
 * every swing and the view glued to the direction of travel. This is the perfect air strafe of FEEL 1.1.
 */
export const STRAFE_JUMP_STRAIGHT: Script = {
    name: 'strafe-jump-straight',
    spawn: GYM_SPAWN_STRAIGHT,
    segments: [
        { ticks: 40, moveZ: 1, yaw: EAST, pitch: 0 },
        // Half a swing first, so the weave is centered on the lane and not all to one side of it.
        { ticks: SWING_TICKS >> 1, moveX: 1, followVel: true, hop: true },
        ...repeat(12, [
            { ticks: SWING_TICKS, moveX: -1, followVel: true, hop: true },
            { ticks: SWING_TICKS, moveX: 1, followVel: true, hop: true },
        ]),
    ],
}

/** From the top of the slide ramp: run to the lip, slide down it and out across the flat. */
export const SLIDE_RAMP: Script = {
    name: 'slide-ramp',
    spawn: GYM_SPAWN_RAMP,
    segments: [
        { ticks: 100, moveZ: 1, yaw: WEST, pitch: 0 },
        { ticks: 150, moveZ: 1, buttons: BTN_CROUCH },
    ],
}

/** Run, then let go of every key: friction and stop speed. */
export const STOP_FROM_RUN: Script = {
    name: 'stop-from-run',
    spawn: GYM_SPAWN_STRAIGHT,
    segments: [{ ticks: 120, moveZ: 1, yaw: EAST, pitch: 0 }, { ticks: 120 }],
}

/** One standing jump: apex and air time. */
export const JUMP_STANDING: Script = {
    name: 'jump-standing',
    spawn: GYM_SPAWN_STRAIGHT,
    segments: [
        { ticks: 12, yaw: EAST, pitch: 0 },
        { ticks: 120, tap: BTN_JUMP },
    ],
}

/** Run, then hold crouch on the flat: the slide's boost, its length and how long it lasts. */
export const SLIDE_FLAT: Script = {
    name: 'slide-flat',
    spawn: GYM_SPAWN_STRAIGHT,
    segments: [
        { ticks: 60, moveZ: 1, yaw: EAST, pitch: 0 },
        { ticks: 420, buttons: BTN_CROUCH },
    ],
}

// ---- routes: these end segments on what the actor is doing, not on a count, so they survive a change of tuning ----

const DEG = Math.PI / 180
const DECK_EYE_Y = 6.62
const at = (x: number, z: number, y = 1.62): Vec3 => v3(x, y, z)

// The mantle steps, arriving on the ground at run speed: each jump leaves the ground late enough that the feet
// are inside the mantle's reach when the hull meets the wall (FEEL 1.4: 2.3 m needs the top of a single jump).
const CLIMB_STEPS_SEGMENTS: ScriptSegment[] = [
    { ticks: 300, moveZ: 1, until: (a) => a.onGround && a.pos.x > 28.6 },
    { ticks: 200, moveZ: 1, tap: BTN_JUMP, until: 'mantle' },
    { ticks: 300, moveZ: 1, until: (a) => a.onGround && a.pos.x > 35.6 },
    { ticks: 200, moveZ: 1, tap: BTN_JUMP, until: 'mantle' },
    { ticks: 200, moveZ: 1, until: 'ground' },
]

// The trench, from a slide down the ramp along the north wall: slide-hop at the foot, then each panel is run for a
// third of a second, kicked, and the crossing topped up with the double jump the wall gave back.
const TRENCH_SEGMENTS: ScriptSegment[] = [
    { ticks: 300, moveZ: 1, buttons: BTN_CROUCH, yaw: 80 * DEG, pitch: 0, until: (a) => a.pos.x < 22.6 },
    { ticks: 120, moveZ: 1, tap: BTN_JUMP, yaw: WEST, until: 'wall' },
    { ticks: 40, moveZ: 1 },
    { ticks: 45, moveZ: 1, tap: BTN_JUMP },
    { ticks: 150, moveZ: 1, tap: BTN_JUMP, until: 'wall' },
    { ticks: 40, moveZ: 1 },
    { ticks: 45, moveZ: 1, tap: BTN_JUMP },
    { ticks: 150, moveZ: 1, tap: BTN_JUMP, until: 'wall' },
    { ticks: 45, moveZ: 1 },
]

/** Run the straight and climb the three mantle ledges to the deck. */
export const CLIMB_STEPS: Script = {
    name: 'climb-steps',
    spawn: GYM_SPAWN_STRAIGHT,
    segments: [
        { ticks: 2000, moveZ: 1, yaw: EAST, pitch: 0, until: (a) => a.pos.x > 23.2 },
        { ticks: 200, moveZ: 1, tap: BTN_JUMP, until: 'mantle' },
        ...CLIMB_STEPS_SEGMENTS,
        { ticks: 30, moveZ: 1 },
    ],
}

/** From the top of the ramp: slide it, chain the three wall-run panels across the trench, land on the far side. */
export const WALLRUN_TRENCH: Script = {
    name: 'wallrun-trench',
    spawn: GYM_SPAWN_RAMP,
    segments: [
        // Angle into the north wall on the deck, so the slide runs down the ramp along it.
        { ticks: 100, moveZ: 1, yaw: 76 * DEG, pitch: 0 },
        ...TRENCH_SEGMENTS,
        { ticks: 200, moveZ: 1, tap: BTN_JUMP, until: 'ground' },
        { ticks: 20, moveZ: 1 },
    ],
}

/** True once a lap that started on the straight has come back around to the start line. */
export const lapDone = (a: Actor): boolean => a.pos.x > -41 && a.pos.z > 15

/**
 * One lap of the gym the way a good player runs it, 20 seconds or so: slide and hop the straight, mantle the three
 * ledges, slide-hop the deck, slide the ramp, chain the trench, bend the last kick south with an air strafe, hop
 * the surf valley and turn for home. It ends as it crosses the start line.
 */
export const LAP: Script = {
    name: 'lap',
    spawn: GYM_SPAWN_STRAIGHT,
    segments: [
        // The straight: one slide for its boost, then buffered hops that keep it.
        { ticks: 30, moveZ: 1, yaw: EAST, pitch: 0 },
        { ticks: 10, moveZ: 1, buttons: BTN_CROUCH },
        { ticks: 2000, moveZ: 1, hop: true, until: (a) => a.pos.y > 1.3 },
        ...CLIMB_STEPS_SEGMENTS,
        // The deck: turn north on the ground, slide again, hop to the ramp, turn into the north wall.
        { ticks: 40, moveZ: 1, lookAt: at(41, -22, DECK_EYE_Y) },
        { ticks: 10, moveZ: 1, buttons: BTN_CROUCH, lookAt: at(41, -22, DECK_EYE_Y) },
        { ticks: 600, moveZ: 1, hop: true, lookAt: at(41, -22, DECK_EYE_Y), until: (a) => a.pos.z < -15 },
        { ticks: 300, moveZ: 1, yaw: 70 * DEG, pitch: 0, until: (a) => a.pos.x < 38.2 },
        ...TRENCH_SEGMENTS,
        // Off the last panel: kick, double jump, and strafe the arc left until it points down the surf valley.
        { ticks: 45, moveX: -1, tap: BTN_JUMP, followVel: true },
        {
            ticks: 200,
            moveX: -1,
            tap: BTN_JUMP,
            followVel: true,
            until: (a) => a.onGround || a.vel.x > -0.3 * Math.abs(a.vel.z),
        },
        { ticks: 200, until: (a) => a.onGround || a.pos.y < 0.3 },
        { ticks: 400, moveZ: 1, hop: true, lookAt: at(-39.3, 14), until: (a) => a.pos.z > 9 },
        { ticks: 400, moveZ: 1, hop: true, lookAt: at(-30, 20.5), until: lapDone },
    ],
}

const RAISE_TICKS = 40 // longer than the slowest weapon's raise, so the first trigger pull is never swallowed

function fireScript(name: string, weapon: number, enemy: number, trigger: ScriptSegment[]): Script {
    const aim = { aimEnemy: enemy }
    return {
        name,
        spawn: GYM_SPAWN_RANGE,
        segments: [{ ticks: RAISE_TICKS, select: weapon, ...aim }, ...trigger.map((s) => ({ ...s, ...aim }))],
    }
}

const HOLD_FIRE: ScriptSegment[] = [{ ticks: 1200, buttons: BTN_FIRE }]
// The Lance fires on release: hold through the full charge, let go, wait out the recovery.
const LANCE_PULLS: ScriptSegment[] = repeat(6, [{ ticks: 73, buttons: BTN_FIRE }, { ticks: 90 }])

/** Stand on the firing line and hold the trigger on the 8 m target with perfect aim. One script per weapon. */
export const FIRE_STITCH = fireScript('fire-stitch-8m', WEAPON_STITCH, GYM_TARGET_8M, HOLD_FIRE)
export const FIRE_KICKSHOT = fireScript('fire-kickshot-8m', WEAPON_KICKSHOT, GYM_TARGET_8M, HOLD_FIRE)
export const FIRE_THUMPER = fireScript('fire-thumper-8m', WEAPON_THUMPER, GYM_TARGET_8M, HOLD_FIRE)
export const FIRE_LANCE = fireScript('fire-lance-8m', WEAPON_LANCE, GYM_TARGET_8M, LANCE_PULLS)
/** The same at the far targets, for falloff and spread at range. */
export const FIRE_STITCH_20M = fireScript('fire-stitch-20m', WEAPON_STITCH, GYM_TARGET_20M, HOLD_FIRE)
export const FIRE_STITCH_45M = fireScript('fire-stitch-45m', WEAPON_STITCH, GYM_TARGET_45M, HOLD_FIRE)
export const FIRE_KICKSHOT_20M = fireScript('fire-kickshot-20m', WEAPON_KICKSHOT, GYM_TARGET_20M, HOLD_FIRE)

/** The Stitch at 45 m in bursts of three with a pause for the bloom to settle: what trigger discipline buys. */
export const FIRE_STITCH_45M_BURST = fireScript(
    'fire-stitch-45m-burst',
    WEAPON_STITCH,
    GYM_TARGET_45M,
    repeat(30, [{ ticks: 19, buttons: BTN_FIRE }, { ticks: 36 }]),
)

/** Ticks before the trigger is first pulled in a fire script: subtract it to get time to kill from the press. */
export const FIRE_SCRIPT_LEAD_TICKS = RAISE_TICKS

export const MOVE_SCRIPTS: Script[] = [
    RUN_STRAIGHT,
    STRAFE_JUMP_STRAIGHT,
    SLIDE_RAMP,
    SLIDE_FLAT,
    STOP_FROM_RUN,
    JUMP_STANDING,
    CLIMB_STEPS,
    WALLRUN_TRENCH,
    LAP,
]
export const FIRE_SCRIPTS: Script[] = [FIRE_STITCH, FIRE_KICKSHOT, FIRE_THUMPER, FIRE_LANCE]

export const SCRIPTS: Script[] = [
    ...MOVE_SCRIPTS,
    ...FIRE_SCRIPTS,
    FIRE_STITCH_20M,
    FIRE_STITCH_45M,
    FIRE_STITCH_45M_BURST,
    FIRE_KICKSHOT_20M,
]

export function findScript(name: string): Script | undefined {
    return SCRIPTS.find((s) => s.name === name)
}

// ---- the masher ----------------------------------------------------------------------------------------------------

/**
 * A player mashing everything: keys change every few ticks, the view sweeps and snaps, weapons switch. It has its
 * own generator and never touches the world's, so any number of worlds can be fed the identical stream. Determinism
 * tests and the throughput figure use it, because it wanders into far more of the simulation than a tidy script.
 * The returned function advances `cmd` by one tick; start it from the actor's spawn yaw.
 */
export function makeMasher(seed: number): (cmd: InputCmd) => void {
    const rng: Rng = rngMake(seed)
    let hold = 0
    let turn = 0
    let pitchTurn = 0
    return (cmd) => {
        cmd.select = -1
        if (--hold <= 0) {
            hold = 4 + rngInt(rng, 50)
            cmd.moveX = rngInt(rng, 3) - 1
            // Mostly forward: a masher that goes nowhere exercises nothing.
            cmd.moveZ = rngNext(rng) < 0.7 ? 1 : rngInt(rng, 3) - 1
            cmd.buttons = 0
            if (rngNext(rng) < 0.45) cmd.buttons |= BTN_JUMP
            if (rngNext(rng) < 0.25) cmd.buttons |= BTN_CROUCH
            if (rngNext(rng) < 0.5) cmd.buttons |= BTN_FIRE
            if (rngNext(rng) < 0.2) cmd.buttons |= BTN_GRAPPLE
            if (rngNext(rng) < 0.15) cmd.select = rngInt(rng, WEAPON_COUNT)
            turn = rngRange(rng, -3, 3)
            pitchTurn = rngRange(rng, -1, 1)
            if (rngNext(rng) < 0.1) cmd.yaw = rngRange(rng, -Math.PI, Math.PI)
        }
        cmd.yaw = wrapAngle(cmd.yaw + turn * DT)
        cmd.pitch = clamp(cmd.pitch + pitchTurn * DT, -1.4, 1.4)
    }
}
