import type { Course, LinePoint, RampShape } from './course.ts'
import { cosSteps, horizontalSpeed, sinSteps, stepsFromRadians } from './math.ts'
import type { Vec3 } from './math.ts'
import type { Input } from './move.ts'
import { copyRun, createRunner } from './run.ts'
import type { Run } from './run.ts'
import { steppingOf } from './settings.ts'
import type { Settings } from './settings.ts'

/** How far ahead it looks. Every fall is over by then. */
const MOST_S = 3
const EVERY_S = 0.05
/** What a step may add to the height, and other things too small to follow. */
const SPARE_UNITS = 32
/** The most the strafe assist pushes, sideways. */
const NUDGE_PER_S2 = 1800

/** The lowest that the surface of a ramp is within reach of a place. Infinity when none of it is. */
const lowestWithin = ({ ridge, left, right }: RampShape, { x, z }: Vec3, reach: number): number => {
    const [from, to] = ridge
    const long = Math.sqrt((to.x - from.x) ** 2 + (to.z - from.z) ** 2)
    const ax = (to.x - from.x) / long
    const az = (to.z - from.z) / long
    const along = (x - from.x) * ax + (z - from.z) * az
    if (along + reach < 0 || along - reach > long) {
        return Infinity
    }
    const aside = Math.abs((x - from.x) * az - (z - from.z) * ax)
    const wide = Math.max(...[left[0], right[0]].map((edge) => Math.abs((edge.x - from.x) * az - (edge.z - from.z) * ax)))
    if (aside - reach > wide) {
        return Infinity
    }
    const slope = (from.y - Math.min(left[0].y, right[0].y)) / wide
    const ridgeAt = (at: number): number => from.y + ((to.y - from.y) * Math.min(long, Math.max(0, at))) / long
    return Math.min(ridgeAt(along - reach), ridgeAt(along + reach)) - Math.min(wide, aside + reach) * slope
}

/** Whether a place is past a point of the line, or could be with this much more to go. */
const isPast = ({ at, heading }: LinePoint, { x, z }: Vec3, reach: number): boolean => {
    const yaw = stepsFromRadians(heading)
    return -(x - at.x) * sinSteps(yaw) - (z - at.z) * cosSteps(yaw) + reach > 0
}

/**
 * Whether a run can no longer touch a ramp, whatever the hands do: it is below all it could reach before the fall is
 * called. It takes the most that the air and the strafe assist could give at every step, so a run that can still be
 * saved or finished is not called lost.
 */
export const createLookout = (course: Course, settings: Settings): ((run: Run) => boolean) => {
    const { engine, difficulty } = settings
    const { stepMs } = steppingOf(settings)
    const gain = (engine.airSpeedCap ** 2 * 1000) / stepMs
    const end = course.line.at(-1)

    return ({ phase, mover, lineIndex }) => {
        if (settings.ski !== null || phase !== 'running' || mover.onRamp || mover.onGround || end === undefined) {
            return false
        }
        const { position, velocity } = mover
        const speed = horizontalSpeed(velocity)
        const yaw = stepsFromRadians(end.heading)
        const toEnd = (position.x - end.at.x) * sinSteps(yaw) + (position.z - end.at.z) * cosSteps(yaw)
        let reach = engine.hullRadius * 2
        let { y } = position
        let at = lineIndex + 1
        let ahead = course.line[at]
        let floor = Math.min(course.line[lineIndex]?.floor ?? -Infinity, ahead?.floor ?? Infinity)
        for (let s = EVERY_S; s < MOST_S; s += EVERY_S) {
            reach += (Math.sqrt(speed * speed + gain * s) + NUDGE_PER_S2 * difficulty.strafeAssist * s) * EVERY_S
            // The highest it is in this stretch of time, and the farthest it gets.
            const top = y
            y = position.y + velocity.y * s - (difficulty.gravity * s * s) / 2
            // The lowest floor that counts by then: the run is beside whatever point it has flown past, however far aside.
            while (ahead !== undefined && isPast(ahead, position, reach)) {
                at += 1
                ahead = course.line[at]
                floor = Math.min(floor, ahead?.floor ?? floor)
            }
            if (toEnd < reach || course.ramps.some((ramp) => Math.max(top, y) + SPARE_UNITS > lowestWithin(ramp, position, reach))) {
                return false
            }
            if (y < floor) {
                return true
            }
        }
        return false
    }
}

/** Long enough to see what was hit, and no longer. */
export const SHOWN_MS = 250

/** Presses the key for the last checkpoint when a run is lost, so that nobody waits for the fall. */
export interface Rescue {
    begin: () => void
    /** Before a step, with what the hands give it: whether to press now. */
    presses: (run: Run, input: Input) => boolean
    /** After every step. */
    after: (run: Run) => void
    isLost: () => boolean
}

export const createRescue = (course: Course, settings: Settings): Rescue => {
    const lookout = createLookout(course, settings)
    const step = createRunner(course, settings)
    const { wallMs } = steppingOf(settings)
    let lostMs = 0
    /** The section to be past before it presses. A fall that still reaches the next checkpoint keeps it. */
    let past: number | null = null

    const reachesNext = (run: Run, input: Input): boolean => {
        const soon = copyRun(run)
        for (let ms = 0; ms < MOST_S * 1000 && soon.news !== 'fall'; ms += wallMs) {
            step(soon, input)
            if (soon.section > run.section) {
                return true
            }
        }
        return false
    }
    const begin = (): void => {
        lostMs = 0
        past = null
    }

    return {
        begin,
        presses(run, input) {
            if (lostMs < SHOWN_MS) {
                return false
            }
            past ??= settings.difficulty.checkpoints && reachesNext(run, input) ? run.section : -1
            return run.section > past
        },
        after(run) {
            if (run.news === 'fall' || run.phase !== 'running' || run.mover.onRamp) {
                begin()
            } else if (lostMs > 0 || lookout(run)) {
                // Lost once is lost until the fall.
                lostMs += wallMs
            }
        },
        isLost: () => lostMs > 0,
    }
}
