import type { Against } from './choices.ts'
import { clockText, THE_BOT } from './hud.ts'
import type { Row } from './rivals.ts'

/** Somebody to watch or to race, on one course with one set of physics. */
export interface Surfer {
    who: Against
    name: string
    about: string
    curve: number[]
    timeMs: number | null
    /** The time in words, or why there is none. */
    time: string
    /** There is a run of theirs to look at and to race. */
    ready: boolean
}

export const BOT: Surfer = {
    who: 'bot',
    name: 'The bot',
    about: 'This is how it is done.',
    curve: [],
    timeMs: null,
    time: 'shows the way',
    ready: true,
}

export const timeOf = ({ timeMs, busy }: Pick<Row, 'timeMs' | 'busy'>): string =>
    timeMs === null ? (busy ? 'practicing' : 'no finish yet') : clockText(timeMs)

/** The board, and the bot below it. The player is on it once they have a time. */
export const surfersOf = (rows: readonly Row[]): Surfer[] => [
    ...rows
        .filter(({ id, timeMs }) => id !== null || timeMs !== null)
        .map((row): Surfer => ({
            who: row.id ?? 'best',
            name: row.name,
            about: row.id === null ? 'Your own best run.' : row.about,
            curve: row.curve,
            timeMs: row.timeMs,
            time: timeOf(row),
            ready: row.timeMs !== null,
        })),
    BOT,
]

export const fastestOf = (surfers: readonly Surfer[]): Surfer | null =>
    surfers.reduce<Surfer | null>(
        (best, one) => (one.timeMs !== null && one.timeMs < (best?.timeMs ?? Infinity) ? one : best),
        null,
    )

/** The next one there is a run of, round and round. */
export const besideOf = (surfers: readonly Surfer[], who: Against, by: 1 | -1): Surfer => {
    const all = surfers.filter(({ ready }) => ready)
    const at = all.findIndex((one) => one.who === who)
    return all[at === -1 ? 0 : (at + by + all.length) % all.length] ?? BOT
}

/** Who to watch on another course: the same one, or the fastest there if they have no run yet. */
export const sameOrFastest = (surfers: readonly Surfer[], who: Against): Surfer =>
    surfers.find((one) => one.who === who && one.ready) ?? fastestOf(surfers) ?? BOT

/** How the one who is watched is called in a sentence. */
export const labelOf = ({ who, name }: Surfer): string =>
    who === 'bot' ? THE_BOT : who === 'best' ? 'your best run' : name
