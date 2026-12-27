import type { Course } from '../core/course.ts'
import { makeCourse } from '../core/play.ts'
import type { CourseId } from '../core/play.ts'
import { createRun, createRunner, record } from '../core/run.ts'
import type { Run } from '../core/run.ts'
import { steppingOf } from '../core/settings.ts'
import type { Settings } from '../core/settings.ts'
import { handsFrom } from './people.ts'
import type { Person } from './people.ts'
import { giftsAfter, habitAfter } from './practice.ts'
import { createPersonSkier } from './skier.ts'
import { createPersonSurfer } from './surfer.ts'

/** One try at a course by a person, after so many runs of practice. */
export interface Attempt {
    runs: number
    /** Null when they gave up. */
    timeMs: number | null
    falls: number
    splitsMs: number[]
}

/** Nobody goes on for longer than this. */
const GIVE_UP_S = 150

/**
 * Play the try with this number. The same person, world, practice and number is the same run, input for input. A fall
 * back to the start begins the clock and the inputs again, so the inputs are those of the run that was timed.
 */
export const attempt = (
    { person, seed, course, settings }: { person: Person; seed: number; course: Course; settings: Settings },
    runs: number,
    number: number,
    bestSplitsMs: readonly number[],
    inputs?: number[],
): Run => {
    const gifts = giftsAfter(person, seed, runs)
    const who = { hands: handsFrom(gifts), style: person.style, habit: habitAfter(person, seed, runs) }
    const luck = Math.imul(seed + 1, 7919) + number * 104_729
    const play =
        settings.ski === null
            ? createPersonSurfer(who, luck, { bestSplitsMs })
            : createPersonSkier({ ...who, plan: gifts.plan }, luck, { bestSplitsMs })
    const run = createRun(course, settings)
    const step = createRunner(course, settings)
    const most = (GIVE_UP_S * 1000) / steppingOf(settings).wallMs
    while (run.phase !== 'finished' && run.tick < most) {
        const input = play(run)
        if (inputs !== undefined) {
            record(inputs, input)
        }
        step(run, input)
        if (inputs !== undefined && run.news === 'fall' && run.phase === 'ready') {
            inputs.length = 0
        }
    }
    return run
}

/**
 * The runs of practice at which a try counts for the board. Playing every run of every day would take a phone minutes,
 * so there is one try each time practice has grown by a third, and it stands for the stretch.
 */
export const triesUpTo = (runs: number): number[] => {
    const tries = [0, 0]
    for (let at = 1; at <= runs; at = Math.max(at + 1, Math.round(at * 1.35))) {
        tries.push(at)
    }
    return tries
}

export const bestOf = (tries: readonly Attempt[]): Attempt | null => {
    let best: Attempt | null = null
    for (const one of tries) {
        if (one.timeMs !== null && (best?.timeMs == null || one.timeMs < best.timeMs)) {
            best = one
        }
    }
    return best
}

/** The next try somebody still owes the board, given how much they have practiced by now. Null when up to date. */
export const nextTry = (tries: readonly Attempt[], runs: number): number | null => triesUpTo(runs)[tries.length] ?? null

const splitsBefore = (tries: readonly Attempt[], number: number): number[] =>
    bestOf(tries.slice(0, number))?.splitsMs ?? []

export const playTry = (
    who: { person: Person; seed: number; courseId: CourseId; settings: Settings },
    tries: readonly Attempt[],
    runs: number,
): Attempt => {
    const course = makeCourse(who.courseId, who.settings)
    const run = attempt({ ...who, course }, runs, tries.length, splitsBefore(tries, tries.length))
    return {
        runs,
        timeMs: run.phase === 'finished' ? Math.round(run.timeMs) : null,
        falls: run.falls,
        splitsMs: run.splitsMs.map((ms) => Math.round(ms)),
    }
}

/** Play a try again to get its inputs, for a ghost. */
export const inputsOf = (
    who: { person: Person; seed: number; courseId: CourseId; settings: Settings },
    tries: readonly Attempt[],
    number: number,
): number[] => {
    const inputs: number[] = []
    const course = makeCourse(who.courseId, who.settings)
    attempt({ ...who, course }, tries[number]?.runs ?? 0, number, splitsBefore(tries, number), inputs)
    return inputs
}

/** Who to race: the slowest of those who are faster than the player, or, before a first time, the slowest of all. */
export const justAhead = <T extends { timeMs: number | null }>(
    rows: readonly T[],
    playerMs: number | null,
): T | null => {
    let ahead: T | null = null
    for (const row of rows) {
        if (row.timeMs === null || (playerMs !== null && row.timeMs >= playerMs)) {
            continue
        }
        if (ahead?.timeMs == null || row.timeMs > ahead.timeMs) {
            ahead = row
        }
    }
    return ahead
}

/** Best time so far after each try, for the small curve. Tries before the first finish are left out. */
export const falling = (tries: readonly Attempt[]): number[] => {
    const curve: number[] = []
    for (const { timeMs } of tries) {
        const last = curve.at(-1)
        if (timeMs !== null || last !== undefined) {
            curve.push(Math.min(timeMs ?? Infinity, last ?? Infinity))
        }
    }
    return curve
}
