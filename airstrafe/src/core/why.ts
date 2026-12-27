import type { Course } from './course.ts'
import { createForecast, LEAD_S, roomAt, secondsLeft } from './flight.ts'
import type { Landing } from './flight.ts'
import { copyInto, cosSteps, horizontalSpeed, sinSteps, stepsFromRadians, vec } from './math.ts'
import type { Vec3 } from './math.ts'
import { FORWARD, LEFT, RESPAWN, RIGHT } from './move.ts'
import type { Input } from './move.ts'
import { copyRun } from './run.ts'
import type { Run } from './run.ts'
import type { Settings } from './settings.ts'
import { steppingOf } from './settings.ts'
import type { Brush } from './world.ts'

/**
 * The one mistake that made a run fall:
 * - `start`: it never touched the first ramp.
 * - `forward`: W, on the ramp.
 * - `key`: the key that holds the player on the ramp was not down.
 * - `bottom`, `top`: off the ramp by its lower edge, or over its ridge.
 * - `low`: it left the ramp too low, and a run that left it higher would have landed.
 * - `slow`: it was too slow for the gap, and a faster one would have landed.
 *
 * For the last two the same flight, played again as it was, must not land: then it was lost in the air, and nobody knows how.
 */
export type Why = 'start' | 'forward' | 'key' | 'bottom' | 'top' | 'low' | 'slow'
export interface Fall {
    why: Why
    /** The strafe key of the ramp it is about, or 0. */
    key: number
    /** The section of that ramp. The player can be back at another one. */
    section: number
}

export interface Witness {
    begin: () => void
    /** After every step. When the step was a fall it says why, or null when it is not clear. `lost`: it could not be saved. */
    after: (run: Run, input: Input, lost?: boolean) => Fall | null
}

/** Where a run last touched a ramp. */
interface Touch {
    position: Vec3
    velocity: Vec3
    normal: Vec3
    piece: Brush | null
    lineIndex: number
    section: number
    high: number
    input: Input
    leftS: number
    offKeyMs: number
}

/** Hands off the right key, or on W, for this long is no slip of a finger. */
const HELD_WRONG_MS = 180
/** Longer off a ramp than a hop. */
const GONE_MS = 600
/** A key that is wrong pushes the player off within this time, and it still counts. */
const PUSHED_MS = 250
/** Into the front of a ramp: this share of the speed is left. What it touches after that is not surfing. */
const STRUCK = 0.6
/** The share of the speed a ramp was laid out for that is surfing. */
const SURFS = 0.45
/** A little lower than the line is where the good runs leave too. */
const LOW_UNITS = -12
/** The share of the speed a gap was laid out for that is too little. */
const SLOW = 0.93

/** This close to the lower edge a ramp is over. */
const EDGE_UNITS = 30

export const createWitness = (course: Course, settings: Settings): Witness => {
    const forecast = createForecast(course, settings)
    const { wallMs } = steppingOf(settings)
    const last: Touch = {
        position: vec(0, 0, 0),
        velocity: vec(0, 0, 0),
        normal: vec(0, 1, 0),
        piece: null,
        lineIndex: 0,
        section: 0,
        high: 0,
        input: { yaw: 0, keys: 0 },
        leftS: 0,
        offKeyMs: 0,
    }
    let touched = false
    let fromStart = false
    let forwardMs = 0
    let offKeyMs = 0
    /** Since the last touch. */
    let awayMs = 0
    /** Beside the line at the last step before the fall, up the face of the ramp that was left. */
    let highNow = 0
    let speedBefore = 0
    /** It ran into something. Null when it did so while on a ramp, and why is anybody's guess. */
    let struck: boolean | null = false

    const begin = (): void => {
        touched = false
        fromStart = false
        forwardMs = 0
        offKeyMs = 0
        awayMs = 0
        highNow = 0
        speedBefore = 0
        struck = false
    }

    /** What the flight would have been from the last touch, moved up the face and at another speed. */
    const instead = (run: Run, up: number, faster: number): Landing['on'] | null => {
        const line = course.line[last.lineIndex]
        if (line === undefined) {
            return null
        }
        const again = copyRun(run)
        const { mover } = again
        const { normal: n } = last
        const flat = Math.sqrt(n.x * n.x + n.z * n.z) || 1
        // Up the face is against its normal, sideways, and up by its slope.
        mover.position = vec(last.position.x - (n.x / flat) * up, last.position.y + (up * flat) / n.y, last.position.z - (n.z / flat) * up)
        const yaw = stepsFromRadians(line.heading)
        const along = -last.velocity.x * sinSteps(yaw) - last.velocity.z * cosSteps(yaw)
        const more = along * (faster - 1)
        mover.velocity = vec(last.velocity.x - sinSteps(yaw) * more, last.velocity.y * faster, last.velocity.z - cosSteps(yaw) * more)
        copyInto(mover.rampNormal, n)
        mover.rampPiece = last.piece
        mover.onRamp = true
        mover.onGround = false
        again.phase = 'running'
        again.lineIndex = last.lineIndex
        again.section = last.section
        again.astray = -last.high * line.side
        return forecast(again, last.input)?.on ?? null
    }

    const judge = (run: Run): Why | null => {
        if (!touched) {
            return fromStart ? 'start' : null
        }
        const speed = horizontalSpeed(last.velocity)
        if (struck === null || speed < (course.sections[last.section]?.speed ?? 0) * SURFS) {
            return null
        }
        const { above, below } = roomAt(course, last.section)
        if (last.high > above) {
            // On the far face, whatever came next.
            return 'top'
        }
        if (last.leftS > LEAD_S || last.leftS * Math.max(1, horizontalSpeed(last.velocity)) > 900) {
            // Off the ramp long before its end.
            if (forwardMs > HELD_WRONG_MS) {
                return 'forward'
            }
            if (last.offKeyMs > HELD_WRONG_MS) {
                return 'key'
            }
            return last.high < EDGE_UNITS - below ? 'bottom' : highNow > above ? 'top' : null
        }
        const laid = course.sections[last.section + 1]?.speed
        if (laid === undefined || instead(run, 0, 1) === 'face') {
            return null
        }
        const low = last.high < LOW_UNITS && instead(run, 10 - last.high, 1) === 'face'
        const slow = speed < laid * SLOW && instead(run, 0, laid / speed) === 'face'
        if (low || slow) {
            return low ? 'low' : 'slow'
        }
        return forwardMs > HELD_WRONG_MS ? 'forward' : null
    }

    return {
        begin,
        after(run, input, lost = false) {
            const { mover, news } = run
            if (settings.ski !== null) {
                return null
            }
            if (news === 'fall') {
                const side = course.line[last.lineIndex]?.side ?? 0
                // Back to the checkpoint because the player wanted to, and not because they were falling.
                const wanted = (input.keys & RESPAWN) !== 0 && !lost && (!touched || awayMs < GONE_MS)
                const why = wanted ? null : judge(run)
                const { section } = last
                begin()
                return why === null ? null : { why, key: side === 1 ? LEFT : side === -1 ? RIGHT : 0, section: why === 'start' ? 0 : section }
            }
            const beside = course.line[run.lineIndex]
            fromStart ||= run.phase === 'ready' || news === 'start'
            if (beside === undefined || run.phase !== 'running') {
                return null
            }
            const side = course.line[last.lineIndex]?.side ?? 0
            highNow = -run.astray * side
            awayMs += wallMs
            const speed = horizontalSpeed(mover.velocity)
            if (speedBefore > 200 && speed < speedBefore * STRUCK) {
                struck = awayMs > 2 * wallMs ? true : null
            }
            speedBefore = speed
            const right = beside.side === 1 ? LEFT : RIGHT
            if (beside.side === 0 || (input.keys & (LEFT | RIGHT)) === right) {
                offKeyMs = 0
            } else {
                offKeyMs += wallMs
            }
            if (awayMs < PUSHED_MS && beside.section === last.section) {
                last.offKeyMs = Math.max(last.offKeyMs, offKeyMs)
            }
            if (!mover.onRamp || (struck !== false && speed < (course.sections[beside.section]?.speed ?? 0) * SURFS)) {
                return null
            }
            struck = false
            forwardMs = (input.keys & FORWARD) !== 0 ? forwardMs + wallMs : 0
            touched = true
            awayMs = 0
            copyInto(last.position, mover.position)
            copyInto(last.velocity, mover.velocity)
            copyInto(last.normal, mover.rampNormal)
            last.piece = mover.rampPiece
            last.lineIndex = run.lineIndex
            last.section = beside.section
            last.high = -run.astray * beside.side
            last.input.yaw = input.yaw
            last.input.keys = input.keys
            last.leftS = secondsLeft(run)
            last.offKeyMs = offKeyMs
            return null
        },
    }
}
