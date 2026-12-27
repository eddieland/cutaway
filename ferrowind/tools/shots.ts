// The frames the capture tool takes, as data, and the small drivers that play them.
//
// A shot is a scripted run (the segments of src/bots/scripted.ts) with frames marked on it: `save` on a segment
// means "when this segment ends, keep the frame of its last tick". Segments end on what happened (an event, a state)
// and not on a count wherever they can, so a shot still lands on the muzzle flash after the refire time is tuned.
//
// This file is loaded twice. Node imports it for the list of shots. tools/capture.ts also bundles it and injects it
// into the page as `__shots`, where planShot and replayTo drive the game through its test hook:
//
//   planShot    plays the shot from a fresh world with nothing drawn, recording every tick's command and the ticks
//               the frames fall on. The script reads the page's own world, so nothing has to match a copy in Node.
//   replayTo    restarts and feeds the recorded commands back, drawing only the frames that are kept. Every tick is
//               still one frame of 1/120 s to every system, so effects are aged exactly as a 120 Hz display shows
//               them, and the kept frame is the true frame of that tick, not a redraw after the fact.
//
// Nothing here touches `window` at module scope. Coordinates are the gym's only where a comment says so.

import type { Script, ScriptSegment } from '../src/bots/scripted.ts'
import { makeScriptPlayer, nextScriptCmd, STRAFE_JUMP_STRAIGHT, WALLRUN_TRENCH } from '../src/bots/scripted.ts'
import type { TestHook } from '../src/game/main.ts'
import type { CollisionWorld } from '../src/sim/collide.ts'
import { makeTrace, traceRay } from '../src/sim/collide.ts'
import type { Vec3 } from '../src/sim/math.ts'
import { v3, v3copy, v3dist, v3lenXZ, v3set, viewDir } from '../src/sim/math.ts'
import { eyePos, spawnActor } from '../src/sim/player.ts'
import { MOVE } from '../src/sim/tuning.ts'
import type { Actor, Enemy, InputCmd, SimEvent, World } from '../src/sim/types.ts'
import {
    BTN_CROUCH,
    BTN_FIRE,
    BTN_GRAPPLE,
    BTN_JUMP,
    GRAPPLE_ATTACHED,
    GRAPPLE_IDLE,
    SURF_NOGRAPPLE,
    WEAPON_KICKSHOT,
    WEAPON_LANCE,
    WEAPON_STITCH,
    WEAPON_THUMPER,
} from '../src/sim/types.ts'
import { makeCmd } from '../src/sim/world.ts'

// ---- the data ------------------------------------------------------------------------------------------------------

export type ShotSegment = ScriptSegment & {
    /** Keep the frame of this segment's last tick: '' names it after the shot, anything else is a suffix. */
    save?: string
    /** End on the tick this event is seen (for the shot's own actor, when the event names one). */
    event?: SimEvent['type']
    /** The `until` or the `event` has to be what ends the segment: running into `ticks` fails the shot. */
    must?: boolean
    /** Runs before every tick and may move `lookAt` (give the segment one): an aim that follows something. */
    track?: (a: Actor, w: World, lookAt: Vec3) => void
}

export type Shot = {
    name: string
    about: string
    spawn: number // index in level.spawns (wrapped), as in a Script
    segments: ShotSegment[]
}

// The gym's spawns (src/sim/level.ts). On another level these wrap to whatever spawns it has.
const SPAWN_STRAIGHT = 0
const SPAWN_RANGE = 1
const SPAWN_FIELD = 3

const DEG = Math.PI / 180
const RAISE_TICKS = 44 // longer than the slowest raise, so the first trigger pull is never swallowed
const AFTER_TICKS = 6 // the second frame of a firing pair: 50 ms on, the flash gone and the recoil at its peak
// Played past a shot's last kept frame and never saved: room for `--seq <shot> --around <suffix>` to watch a
// transient settle. A sequence cannot draw ticks its plan does not hold.
const SETTLE_TICKS = 30
// The run-up, the half swing and ten full swings of the strafe-jump script: 16 m/s, the straight's end in view.
const STRAIGHT_SEGMENTS = 22

const eye = v3()
const dir = v3()
const end = v3()
const point = v3()
const ray = makeTrace()

function clearLine(w: World, from: Vec3, to: Vec3): boolean {
    return traceRay(w.level.col as CollisionWorld, ray, from, to).fraction >= 1
}

/**
 * An aim that picks the nearest enemy in plain sight and stays on it, `height` of the way up its capsule. Once that
 * enemy is dead the aim rests where it died, so the frames after a kill watch the death and not the next target.
 * With nobody in sight it looks straight ahead.
 */
function trackNearestEnemy(height: number): NonNullable<ShotSegment['track']> {
    let locked = -1
    let aimed = false
    return (a, w, lookAt) => {
        eyePos(a, eye)
        let target: Enemy | null = null
        if (locked < 0) {
            let best = Infinity
            for (const e of w.enemies) {
                if (!e.alive) continue
                v3set(point, e.pos.x, e.pos.y + e.height * height, e.pos.z)
                const d = v3dist(eye, point)
                if (d < best && clearLine(w, eye, point)) {
                    best = d
                    target = e
                }
            }
            if (target !== null) locked = target.id
        } else {
            for (const e of w.enemies) if (e.id === locked && e.alive) target = e
        }
        if (target !== null) {
            v3set(lookAt, target.pos.x, target.pos.y + target.height * height, target.pos.z)
            aimed = true
        } else if (!aimed) {
            viewDir(dir, a.yaw, 0)
            v3set(lookAt, eye.x + dir.x * 10, eye.y, eye.z + dir.z * 10)
        }
    }
}

// The fan the grapple shot searches for something to hook: the most photogenic pitch first, then outward.
const ANCHOR_PITCHES_DEG = [40, 35, 45, 30, 50, 25, 55, 60, 20, 65]
const ANCHOR_YAW_STEP_DEG = 12
const ANCHOR_MIN_M = 9
const ANCHOR_MAX_M = 22 // inside MOVE.grappleRangeM with room for the run-up
const ANCHOR_MIN_RISE_M = 4

/** The first thing overhead a hook can bite, searched from straight ahead outward. False when there is nothing. */
function findAnchor(w: World, a: Actor, out: Vec3): boolean {
    const col = w.level.col as CollisionWorld
    eyePos(a, eye)
    for (let turn = 0; turn <= 180 / ANCHOR_YAW_STEP_DEG; turn++) {
        for (let side = turn === 0 ? 1 : -1; side <= 1; side += 2) {
            for (const pitchDeg of ANCHOR_PITCHES_DEG) {
                viewDir(dir, a.yaw + side * turn * ANCHOR_YAW_STEP_DEG * DEG, pitchDeg * DEG)
                const reach = MOVE.grappleRangeM
                v3set(end, eye.x + dir.x * reach, eye.y + dir.y * reach, eye.z + dir.z * reach)
                traceRay(col, ray, eye, end)
                if (ray.fraction >= 1 || ray.brush < 0) continue
                if ((w.level.brushes[ray.brush].flags & SURF_NOGRAPPLE) !== 0) continue
                const dist = ray.fraction * reach
                if (dist < ANCHOR_MIN_M || dist > ANCHOR_MAX_M) continue
                if (ray.endpos.y - eye.y < ANCHOR_MIN_RISE_M) continue
                // A hair past the surface, so the aim ray cannot slip by an edge it only grazed.
                v3set(out, eye.x + dir.x * (dist + 0.05), eye.y + dir.y * (dist + 0.05), eye.z + dir.z * (dist + 0.05))
                return true
            }
        }
    }
    return false
}

/** An aim that finds an anchor once, looks at it, and from the moment the hook is out follows the hook itself. */
function trackGrapple(): NonNullable<ShotSegment['track']> {
    let found = false
    return (a, w, lookAt) => {
        if (a.grapple !== GRAPPLE_IDLE) {
            v3copy(lookAt, a.grapplePoint)
        } else if (!found) {
            found = true
            if (!findAnchor(w, a, lookAt)) {
                viewDir(dir, a.yaw, 40 * DEG)
                eyePos(a, eye)
                v3set(lookAt, eye.x + dir.x * 15, eye.y + dir.y * 15, eye.z + dir.z * 15)
            }
        }
    }
}

/** Raise a weapon on the firing line, fire it at the nearest target: one frame on the shot's tick, one after. */
function fireShot(name: string, weapon: number, about: string): Shot {
    const track = trackNearestEnemy(0.5)
    const aim = { track, lookAt: v3() }
    const segments: ShotSegment[] = [{ ticks: RAISE_TICKS, select: weapon, ...aim }]
    if (weapon === WEAPON_LANCE) {
        // The Lance fires on release: hold to a full charge, then let go.
        segments.push({ ticks: 240, buttons: BTN_FIRE, until: (a) => a.charge >= 1, must: true, ...aim })
        segments.push({ ticks: 60, event: 'fire', must: true, save: 'flash', ...aim })
    } else {
        segments.push({ ticks: 240, buttons: BTN_FIRE, event: 'fire', must: true, save: 'flash', ...aim })
    }
    // The Stitch is an automatic: its second frame is of sustained fire. The others are one pull.
    segments.push({ ticks: AFTER_TICKS, buttons: weapon === WEAPON_STITCH ? BTN_FIRE : 0, save: 'after', ...aim })
    segments.push({ ticks: SETTLE_TICKS, ...aim })
    return { name, about, spawn: SPAWN_RANGE, segments }
}

/**
 * A fresh list every call: the aims above keep state (which enemy, which anchor), and a plan must not inherit the
 * state of the one before it.
 */
export function makeShots(): Shot[] {
    const killAim = { track: trackNearestEnemy(0.5), lookAt: v3() }
    const rope = { track: trackGrapple(), lookAt: v3() }
    return [
        {
            name: 'spawn',
            about: 'the first thing a player sees: standing on the spawn, weapon raised',
            spawn: SPAWN_STRAIGHT,
            segments: [{ ticks: 60, save: '' }],
        },
        {
            name: 'straight',
            about: 'down the straight at speed: ten swings into the strafe-jump-straight script, the view on the line',
            spawn: STRAFE_JUMP_STRAIGHT.spawn,
            segments: [
                ...STRAFE_JUMP_STRAIGHT.segments.slice(0, STRAIGHT_SEGMENTS - 1),
                { ...STRAFE_JUMP_STRAIGHT.segments[STRAIGHT_SEGMENTS - 1], save: '' },
            ],
        },
        {
            name: 'slide',
            about: 'mid slide: a run, then crouch held, a fifth of a second into the slide',
            spawn: SPAWN_STRAIGHT,
            segments: [
                { ticks: 70, moveZ: 1, pitch: 0 },
                { ticks: 120, moveZ: 1, buttons: BTN_CROUCH, until: 'slide', must: true, save: 'enter' },
                { ticks: 24, moveZ: 1, buttons: BTN_CROUCH, save: '' },
                { ticks: SETTLE_TICKS, moveZ: 1, buttons: BTN_CROUCH },
            ],
        },
        {
            name: 'wallrun',
            about: 'on the first trench panel (gym): the opening of the wallrun-trench script, 0.2 s onto the wall',
            spawn: WALLRUN_TRENCH.spawn,
            segments: [
                ...WALLRUN_TRENCH.segments.slice(0, 2),
                // The script's jump onto the panel: here it has to arrive.
                { ...WALLRUN_TRENCH.segments[2], must: true, save: 'enter' },
                { ticks: 24, moveZ: 1, save: '' },
                { ticks: SETTLE_TICKS, moveZ: 1 },
            ],
        },
        {
            name: 'land',
            // 6.9 m/s is MOVE.jumpSpeedMps: on the flat a jump comes down as fast as it left. Arithmetic, not measured.
            about: 'a landing: a run, one jump on the flat, the touchdown tick (about 6.9 m/s down), then 18 ticks on',
            spawn: SPAWN_STRAIGHT,
            segments: [
                { ticks: 40, moveZ: 1 },
                { ticks: 2, moveZ: 1, tap: BTN_JUMP },
                { ticks: 240, moveZ: 1, event: 'land', must: true, save: 'touch' },
                { ticks: 18, moveZ: 1, save: 'after' },
            ],
        },
        {
            name: 'grapple',
            about: 'mid grapple: hooked to the nearest thing overhead, a quarter second into the pull, then leaving it',
            spawn: SPAWN_FIELD,
            segments: [
                { ticks: 24, moveZ: 1, ...rope },
                // The hook is in flight for a few of these ticks: that frame shows the rope paying out.
                { ticks: 8, moveZ: 1, buttons: BTN_GRAPPLE, save: 'throw', ...rope },
                { ticks: 90, moveZ: 1, buttons: BTN_GRAPPLE, event: 'grappleAttach', must: true, ...rope },
                { ticks: 30, moveZ: 1, buttons: BTN_GRAPPLE, save: '', ...rope },
                { ticks: 200, moveZ: 1, buttons: BTN_GRAPPLE, until: (a) => a.grapple !== GRAPPLE_ATTACHED, ...rope },
                { ticks: 12, moveZ: 1, tap: BTN_JUMP, save: 'release' },
            ],
        },
        fireShot('fire-stitch', WEAPON_STITCH, 'the Stitch on the nearest target: the tick of the shot, and 6 on'),
        fireShot('fire-kickshot', WEAPON_KICKSHOT, 'the Kickshot on the nearest target: the blast, and 6 ticks on'),
        fireShot('fire-thumper', WEAPON_THUMPER, 'the Thumper: the launch, and the rocket 6 ticks out'),
        fireShot('fire-lance', WEAPON_LANCE, 'the Lance at full charge: the release, and 6 ticks on'),
        {
            name: 'kill',
            about: 'a target dying to the Stitch: the killing tick, then 6 and 20 ticks into its death',
            spawn: SPAWN_RANGE,
            segments: [
                { ticks: RAISE_TICKS, select: WEAPON_STITCH, ...killAim },
                { ticks: 1500, buttons: BTN_FIRE, event: 'enemyDie', must: true, save: 'hit', ...killAim },
                { ticks: 6, save: 'after', ...killAim },
                { ticks: 14, save: 'late', ...killAim },
            ],
        },
        {
            name: 'explosion',
            about: 'a Thumper round into the floor 9 m ahead: the burst, then 6 and 18 ticks on',
            spawn: SPAWN_STRAIGHT,
            segments: [
                { ticks: RAISE_TICKS, select: WEAPON_THUMPER, pitch: -Math.atan2(1.62, 9) },
                { ticks: 240, buttons: BTN_FIRE, event: 'fire', must: true },
                { ticks: 360, event: 'explosion', must: true, save: 'burst' },
                { ticks: 6, save: 'after' },
                { ticks: 12, save: 'late' },
            ],
        },
    ]
}

/** The shots, for listing. Drive a fresh `makeShots()` instead: these have been looked at, not played. */
export const SHOTS: Shot[] = makeShots()

// The page asks for scripts by name too.
export { findScript } from '../src/bots/scripted.ts'

/** Any named movement or firing script as a shot with no frames marked: what `--seq` plays when given one. */
export function shotFromScript(script: Script): Shot {
    return { name: script.name, about: `the ${script.name} script`, spawn: script.spawn, segments: script.segments }
}

// ---- the drivers (these run in the page) -------------------------------------------------------------------------

export type PlanSave = { tick: number; suffix: string }

export type Plan = {
    name: string
    ticks: number
    saves: PlanSave[]
    /** Segments marked `must` that ran out of ticks instead: the shot did not show what it is named for. */
    missed: string[]
}

export type FrameStats = {
    tick: number // ticks replayed so far
    drawCalls: number
    triangles: number
    colors: number // distinct colors on the canvas, coarsely binned: under 4 is a blank frame
    speedMps: number // horizontal
    /** What the camera rig added to the view (recoil, shake, lean), in degrees: Game.kickPitch, kickRoll. */
    kickPitchDeg: number
    kickRollDeg: number
    pos: Vec3
    /** The replay ended somewhere the plan did not: the simulation is not deterministic in the page. */
    diverged: boolean
}

type Recording = { shot: Shot; plan: Plan; cmds: InputCmd[]; endPos: Vec3; endTick: number }

let recording: Recording | null = null
let cursor = 0

type Draw = TestHook['game']['renderer']['render']
let realDraw: Draw | null = null
const noDraw: Draw = () => {}

/**
 * Turns the renderer's draw calls into nothing, or back. Every system still runs its frame, so effects and the
 * camera age as they would; only the rasterizing, which on software GL is nearly all of a frame's cost, is skipped.
 */
function setDrawing(hook: TestHook, on: boolean): void {
    const renderer = hook.game.renderer
    if (on) {
        if (realDraw !== null) renderer.render = realDraw
        realDraw = null
    } else if (realDraw === null) {
        realDraw = renderer.render
        renderer.render = noDraw
    }
}

function untilMet(s: ShotSegment, a: Actor, w: World): boolean {
    if (s.event !== undefined) {
        for (const e of w.events) {
            if (e.type === s.event && (!('actor' in e) || e.actor === a.id)) return true
        }
    }
    const u = s.until
    if (u === undefined) return false
    if (typeof u === 'function') return u(a, w)
    if (u === 'ground') return a.onGround
    if (u === 'air') return !a.onGround && !a.wallRunning && !a.mantling
    if (u === 'wall') return a.wallRunning
    if (u === 'slide') return a.sliding
    return a.mantling
}

function freshWorld(hook: TestHook, shot: Shot): Actor {
    hook.game.restart()
    const w = hook.game.world
    const a = w.actors[hook.game.localActor]
    if (shot.spawn >= 0) spawnActor(w, a, w.level.spawns[shot.spawn % w.level.spawns.length])
    return a
}

/** Pass one: plays `shot` with nothing drawn and keeps its commands for replayTo. */
export function planShot(hook: TestHook, shot: Shot): Plan {
    const a = freshWorld(hook, shot)
    const plan: Plan = { name: shot.name, ticks: 0, saves: [], missed: [] }
    const cmds: InputCmd[] = []
    const cmd = makeCmd()
    let jumpDown = false
    setDrawing(hook, false)
    try {
        for (let i = 0; i < shot.segments.length; i++) {
            const seg = shot.segments[i]
            // One segment at a time, so that its end is an event here and a frame can be marked on it. The until is
            // wrapped to learn whether it, and not the tick limit, ended the segment.
            let met = false
            const until = (actor: Actor, world: World): boolean => {
                met = untilMet(seg, actor, world)
                return met
            }
            const timed = seg.until === undefined && seg.event === undefined
            const one: ScriptSegment = timed ? seg : { ...seg, until }
            const player = makeScriptPlayer({ name: shot.name, spawn: -1, segments: [one] })
            player.jumpDown = jumpDown
            for (;;) {
                if (seg.track !== undefined && seg.lookAt !== undefined) seg.track(a, hook.game.world, seg.lookAt)
                if (!nextScriptCmd(player, hook.game.world, a.id, cmd)) break
                cmds.push({ ...cmd })
                hook.advance(1, cmd)
            }
            jumpDown = player.jumpDown
            if (seg.must === true && !met) plan.missed.push(`segment ${i} (${describe(seg)})`)
            if (seg.save !== undefined) plan.saves.push({ tick: cmds.length, suffix: seg.save })
        }
    } finally {
        setDrawing(hook, true)
    }
    plan.ticks = cmds.length
    recording = { shot, plan, cmds, endPos: v3(a.pos.x, a.pos.y, a.pos.z), endTick: hook.game.world.tick }
    cursor = -1
    return plan
}

function describe(seg: ShotSegment): string {
    if (seg.event !== undefined) return `no '${seg.event}' event in ${seg.ticks} ticks`
    return `until ${typeof seg.until === 'string' ? `'${seg.until}'` : 'its condition'}: not in ${seg.ticks} ticks`
}

const samplePx = { width: 64, height: 36 }
let sampleContext: CanvasRenderingContext2D | null = null

/**
 * Distinct colors on the game canvas, binned to 4 bits a channel so that film grain over a black frame still counts
 * as one. Must run in the task that drew the frame: the drawing buffer is not kept past it.
 */
function countColors(canvas: HTMLCanvasElement): number {
    if (sampleContext === null) {
        const c = document.createElement('canvas')
        c.width = samplePx.width
        c.height = samplePx.height
        sampleContext = c.getContext('2d', { willReadFrequently: true })
        if (sampleContext === null) return 0
        sampleContext.imageSmoothingEnabled = false
    }
    sampleContext.drawImage(canvas, 0, 0, samplePx.width, samplePx.height)
    const data = sampleContext.getImageData(0, 0, samplePx.width, samplePx.height).data
    const seen = new Set<number>()
    for (let i = 0; i < data.length; i += 4) {
        seen.add(((data[i] >> 4) << 8) | ((data[i + 1] >> 4) << 4) | (data[i + 2] >> 4))
    }
    return seen.size
}

/**
 * Pass two: replays the planned shot up to and including `tick` (1-based count of ticks), drawing only that last
 * one. Call with rising ticks; the first call starts from a fresh world.
 */
export function replayTo(hook: TestHook, tick: number): FrameStats {
    if (recording === null) throw new Error('replayTo: no shot has been planned')
    const { shot, cmds, endPos, endTick } = recording
    if (cursor < 0) {
        freshWorld(hook, shot)
        cursor = 0
    }
    const to = tick > cmds.length ? cmds.length : tick
    if (to <= cursor) {
        // Nothing new to play (two frames marked on one tick): the same state, drawn again.
        hook.renderNow()
    } else {
        setDrawing(hook, false)
        try {
            while (cursor < to - 1) hook.advance(1, cmds[cursor++])
        } finally {
            setDrawing(hook, true)
        }
        hook.advance(1, cmds[cursor++])
    }
    const game = hook.game
    const a = game.world.actors[game.localActor]
    const done = cursor === cmds.length
    return {
        tick: cursor,
        drawCalls: game.renderer.info.render.calls,
        triangles: game.renderer.info.render.triangles,
        colors: countColors(game.canvas),
        speedMps: v3lenXZ(a.vel),
        kickPitchDeg: game.kickPitch / DEG,
        kickRollDeg: game.kickRoll / DEG,
        pos: v3(a.pos.x, a.pos.y, a.pos.z),
        diverged: done && (game.world.tick !== endTick || v3dist(a.pos, endPos) > 1e-9),
    }
}
