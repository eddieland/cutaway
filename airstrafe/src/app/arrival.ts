import type { Course } from '../core/course.ts'
import type { Against } from './choices.ts'

/**
 * What a finished run has to say for itself: how it stands against the best and the rival, where it lost the most, and
 * who can show it better. No DOM.
 */

/** A run to compare with. */
export interface Other {
    who: Against
    /** As it is said in a sentence: "the bot", "Sable", "your best run". */
    label: string
    splitsMs: readonly number[]
}

/** One ramp or gate, with the way to the next. */
export interface Part {
    section: number
    ms: number
    falls: number
    /** More than the other needed there, or less, or null with nobody to compare. */
    lostMs: number | null
}

export const partsOf = (splitsMs: readonly number[], falls: readonly number[], other: Other | null): Part[] => {
    const same = other !== null && other.splitsMs.length === splitsMs.length ? other.splitsMs : null
    const taken = (splits: readonly number[], i: number): number => (splits[i] ?? 0) - (splits[i - 1] ?? 0)
    return splitsMs.map((_, i) => {
        const ms = taken(splitsMs, i)
        return { section: i, ms, falls: falls[i] ?? 0, lostMs: same === null ? null : ms - taken(same, i) }
    })
}

/** Less than this is nothing anybody could see, or learn from. */
const WORTH_MS = 80

/** Where the most time went, or null where nothing worth a word was lost. */
export const spotOf = (parts: readonly Part[]): Part | null =>
    parts.reduce<Part | null>(
        (worst, part) => (part.lostMs !== null && part.lostMs > (worst?.lostMs ?? WORTH_MS) ? part : worst),
        null,
    )

/**
 * Who shows it better: the rival who was raced if they were faster, or whoever is just ahead on the board, or the
 * player's own best. The first of them who was faster over the whole course, and with them the parts of the run.
 */
export const teacherOf = (
    run: { timeMs: number; splitsMs: readonly number[]; fallsBySection: readonly number[] },
    others: readonly (Other | null)[],
): { teacher: Other; parts: Part[]; spot: Part } | null => {
    for (const teacher of others) {
        if (teacher === null || (teacher.splitsMs.at(-1) ?? Infinity) >= run.timeMs) {
            continue
        }
        const parts = partsOf(run.splitsMs, run.fallsBySection, teacher)
        const spot = spotOf(parts)
        if (spot !== null) {
            return { teacher, parts, spot }
        }
    }
    return null
}

export const seconds = (ms: number): string => (Math.abs(ms) / 1000).toFixed(2)
export const partName = (course: Course, section: number): string =>
    `${course.terrain === null ? 'Ramp' : 'Gate'} ${section + 1}`

export interface Line {
    text: string
    /** Which color it has. */
    good: boolean
}
export const NOT_KEPT: Line = { text: 'Taken over, so it is not kept', good: true }
/** Against the best there was before this run. */
export const againstBest = (timeMs: number, bestMs: number | null): Line => {
    if (bestMs === null) {
        return { text: 'A first time to beat', good: true }
    }
    const by = seconds(timeMs - bestMs)
    return by === '0.00'
        ? { text: 'Level with your best', good: true }
        : timeMs < bestMs
          ? { text: `A new best, by ${by}\u00A0s`, good: true }
          : { text: `${by}\u00A0s off your best`, good: false }
}
export const againstRival = (timeMs: number, { label, splitsMs }: Other): Line => {
    const theirs = splitsMs.at(-1) ?? 0
    const by = seconds(timeMs - theirs)
    return by === '0.00'
        ? { text: `Level with ${label}`, good: true }
        : { text: `${by}\u00A0s ${timeMs < theirs ? 'ahead of' : 'behind'} ${label}`, good: timeMs < theirs }
}

const MAP = { width: 104, height: 56, pad: 7 }
/** The course from above, lying on its side: the start is left and the finish right. One list of points per section. */
export const mapOf = ({ line }: Course): { width: number; height: number; sections: string[] } => {
    const { width, height, pad } = MAP
    const first = line[0]?.at ?? { x: 0, z: 0 }
    const last = line.at(-1)?.at ?? { x: 1, z: 0 }
    const long = Math.hypot(last.x - first.x, last.z - first.z)
    const along = { x: (last.x - first.x) / long, z: (last.z - first.z) / long }
    const flat = line.map(({ at, section }) => {
        const [x, z] = [at.x - first.x, at.z - first.z]
        return { section, u: x * along.x + z * along.z, v: z * along.x - x * along.z }
    })
    const [us, vs] = [flat.map(({ u }) => u), flat.map(({ v }) => v)]
    const [left, top] = [Math.min(...us), Math.min(...vs)]
    const [wide, tall] = [Math.max(...us) - left, Math.max(...vs) - top]
    const scale = Math.min((width - pad * 2) / wide, (height - pad * 2) / Math.max(tall, 1))
    const down = (height - tall * scale) / 2
    const over = (width - wide * scale) / 2
    const sections: string[] = []
    for (const [i, { section, u, v }] of flat.entries()) {
        const point = `${(over + (u - left) * scale).toFixed(1)},${(down + (v - top) * scale).toFixed(1)} `
        sections[section] = (sections[section] ?? '') + point
        // A section ends where the next one begins, or the map would have holes.
        const before = flat[i - 1]?.section
        if (before !== undefined && before !== section) {
            sections[before] += point
        }
    }
    return { width, height, sections }
}

/** The steps of somebody's run between which they are at a section, with a moment before it and after it. */
export interface Stretch {
    section: number
    from: number
    to: number
}
