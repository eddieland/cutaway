import { advanceAlong } from './course.ts'
import type { Course } from './course.ts'
import { angleBetween, cosSteps, horizontalSpeed, sinSteps, stepsFromRadians, vec } from './math.ts'
import type { Vec3 } from './math.ts'
import { createStepper } from './move.ts'
import type { Input } from './move.ts'
import { copyRun, nudge } from './run.ts'
import type { Run } from './run.ts'
import { steppingOf } from './settings.ts'
import type { Settings } from './settings.ts'
import type { Brush } from './world.ts'

/** Where the player will be, if the hands go on doing what they do now. */
export interface Landing {
    /**
     * `face`: a flight comes down on the next ramp. `front`: it ends against the blunt front of one. `ramp`: no flight,
     * or only a hop: still on this ramp, half a second on.
     */
    on: 'face' | 'front' | 'ramp'
    /** The spot itself, on the surface, and which way that surface points. */
    at: Vec3
    normal: Vec3
    /** Until then. */
    ms: number
    /** How far up the face from the line a good run takes, measured sideways. Below it when negative. */
    high: number
}

/** A flight is told from this long before the ramp ends. Earlier, what the hands do next decides more than what they did. */
export const LEAD_S = 0.7
/** On a ramp it looks this far ahead: long enough to act on, and near enough to be true. */
const ALONG_S = 0.55
/** The longest flight of any course is not much over a second. */
const MOST_S = LEAD_S + 1.4
/** Coarser than the game's own steps: the path is right at any rate, and this is played on for every picture. */
const COARSE_HZ = 50
/** Losing this share of the speed at once is a wall. Touching a face, however hard, keeps more. */
const STOPPED = 0.5
const NEAR_UNITS = 4200

/** Closer to the line than the first, a run needs no light on its ramp; from the second on it has all of it. */
const FINE_UNITS = 28
const ASTRAY_UNITS = 48
/** How much the light is needed, 0 to 1. A flight always is worth one. On a ramp it goes out for whoever surfs well. */
export const needed = ({ on, high }: Landing): number =>
    on === 'ramp' ? Math.min(1, Math.max(0, (Math.abs(high) - FINE_UNITS) / (ASTRAY_UNITS - FINE_UNITS))) : 1

/** How long until the end of the ramp under the run, at this speed. 0 past it. */
export const secondsLeft = ({ course, lineIndex, mover }: Run): number => {
    const { line } = course
    const from = line[lineIndex]
    let end = lineIndex
    while (from !== undefined && from.side !== 0 && line[end + 1]?.side === from.side && line[end + 1]?.section === from.section) {
        end += 1
    }
    return ((line[end]?.s ?? 0) - (from?.s ?? 0)) / Math.max(1, horizontalSpeed(mover.velocity))
}

/**
 * Plays the run on, unseen, with what the hands do now, until it touches the next ramp, or for half a second on this
 * one. A bend goes on being followed. The run itself stays as it is. Null when nothing is hit.
 */
export const createForecast = (course: Course, settings: Settings): ((run: Run, input: Input) => Landing | null) => {
    const near: { brushes: Brush[] } = { brushes: [] }
    const { wallMs, stepMs } = steppingOf(settings)
    const every = Math.max(1, Math.round(1000 / COARSE_HZ / wallMs))
    const coarse = structuredClone(settings)
    coarse.faults.frameRatePhysics = false
    coarse.faults.wholeMilliseconds = false
    coarse.faults.rampBug = false
    coarse.difficulty.tickHz = 1000 / (stepMs * every)
    const step = createStepper(near, coarse)
    const dt = (stepMs * every) / 1000
    const held: Input = { yaw: 0, keys: 0 }
    let nearFrom = -1

    return (run, input) => {
        const started = course.line[run.lineIndex]
        if (settings.ski !== null || run.phase !== 'running' || started === undefined || run.mover.onGround) {
            return null
        }
        if (nearFrom !== run.lineIndex) {
            nearFrom = run.lineIndex
            const { x, z } = run.mover.position
            near.brushes = course.brushes.filter(({ min, max }) => {
                const aside = Math.max(min.x - x, 0, x - max.x)
                const ahead = Math.max(min.z - z, 0, z - max.z)
                return aside * aside + ahead * ahead < NEAR_UNITS * NEAR_UNITS
            })
        }
        // Over a ramp, but not yet on it, is still in flight.
        const rides = started.side !== 0 && run.mover.rampPiece?.name === course.sections[started.section]?.name
        const stays = rides && secondsLeft(run) > LEAD_S
        const soon = copyRun(run)
        const { mover } = soon
        for (let s = dt; s < MOST_S; s += dt) {
            const heading = course.line[soon.lineIndex]?.heading ?? started.heading
            held.yaw = input.yaw + stepsFromRadians(angleBetween(started.heading, heading))
            held.keys = input.keys
            const before = horizontalSpeed(mover.velocity)
            step(mover, held)
            soon.lineIndex = advanceAlong(course.line, mover.position, soon.lineIndex)
            const beside = course.line[soon.lineIndex]
            if (beside === undefined) {
                return null
            }
            const yaw = stepsFromRadians(beside.heading)
            const { x, y, z } = mover.position
            soon.astray = (x - beside.at.x) * cosSteps(yaw) - (z - beside.at.z) * sinSteps(yaw)
            const stopped = before > 200 && horizontalSpeed(mover.velocity) < before * STOPPED
            const passed = !rides || beside.section > started.section || beside.side === 0
            const n = mover.rampNormal
            const foot = settings.engine.hullRadius / (Math.sqrt(n.x * n.x + n.z * n.z) || 1)
            const ms = s * 1000 * (wallMs / stepMs)
            if (stopped || (mover.onRamp && passed)) {
                const side = beside.side || (course.line.slice(soon.lineIndex).find((point) => point.side !== 0)?.side ?? 0)
                return {
                    on: stopped ? 'front' : 'face',
                    at: stopped ? vec(x, y, z) : vec(x - n.x * foot, y, z - n.z * foot),
                    normal: stopped ? vec(sinSteps(yaw), 0, cosSteps(yaw)) : vec(n.x, n.y, n.z),
                    ms,
                    high: -soon.astray * side,
                }
            }
            if (stays && s + dt >= ALONG_S) {
                return along(course, soon, foot, ms)
            }
            if (settings.difficulty.strafeAssist > 0) {
                nudge(soon, held, beside, dt)
            }
        }
        return null
    }
}

/** From the line to the ridge of a section's ramp, and to its lower edge, measured sideways. */
export const roomAt = (course: Course, section: number): { above: number; below: number } => {
    const ramp = course.ramps.find(({ name }) => name === course.sections[section]?.name)
    const line = course.line.find((point) => point.section === section && point.side !== 0)
    if (ramp === undefined || line === undefined) {
        return { above: Infinity, below: Infinity }
    }
    const away = (to: Vec3): number => {
        const x = to.x - line.at.x
        const z = to.z - line.at.z
        return Math.sqrt(x * x + z * z)
    }
    return { above: away(ramp.ridge[0]), below: away(ramp.side === 1 ? ramp.right[0] : ramp.left[0]) }
}

/** The spot on the face beside a run that rides or hops along it, whether it touches just then or not. */
const along = (course: Course, { lineIndex, astray, mover }: Run, foot: number, ms: number): Landing | null => {
    const here = course.line[lineIndex]
    const next = course.line[lineIndex + 1]
    if (here === undefined || next === undefined || here.side === 0 || mover.rampPiece === null) {
        return null
    }
    const { x, z } = mover.position
    const n = mover.rampNormal
    const yaw = stepsFromRadians(here.heading)
    if ((n.x * cosSteps(yaw) - n.z * sinSteps(yaw)) * here.side <= 0) {
        // Over the ridge, on the far face, there is no line to show the way to.
        return null
    }
    const past = -(x - here.at.x) * sinSteps(yaw) - (z - here.at.z) * cosSteps(yaw)
    const down = next.side === 0 ? 0 : ((next.at.y - here.at.y) * past) / Math.max(1, next.s - here.s)
    const flat = Math.sqrt(n.x * n.x + n.z * n.z) || 1
    const high = -astray * here.side
    // Whoever goes over the top sees the light stop at the ridge, and not climb on into the air.
    const over = Math.max(0, high - roomAt(course, here.section).above)
    const y = here.at.y + down + ((high - over) * flat) / Math.max(0.1, n.y)
    const out = over / flat - foot
    return { on: 'ramp', at: vec(x + n.x * out, y, z + n.z * out), normal: vec(n.x, n.y, n.z), ms, high }
}
