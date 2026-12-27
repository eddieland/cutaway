import type { Haul, SparkUse } from '../core/sparks.ts'
import type { Settings } from '../core/settings.ts'

/** The best run with sparks. The timed game keeps its own, in store.ts, and neither ever sees the other. */
export interface SparkRecord {
    taken: number
    longest: number
    timeMs: number
    splitsMs: number[]
    inputs: number[]
}

/** The 1 is the layout's version: sparks that hang elsewhere are another game, and start new records. */
const keyOf = (use: SparkUse, course: string, settings: Settings): string => {
    const { preset: _name, ...rest } = settings
    return `airstrafe/sparks/1/${use}/${course}/${JSON.stringify(rest)}`
}

const scoreOf = (use: SparkUse, { taken, longest }: Pick<SparkRecord, 'taken' | 'longest'>): number =>
    use === 'flow' ? longest : taken

/** More sparks win, or in flow the longer chain. Time only settles a tie. */
export const beats = (
    use: SparkUse,
    run: Pick<SparkRecord, 'taken' | 'longest' | 'timeMs'>,
    best: Pick<SparkRecord, 'taken' | 'longest' | 'timeMs'> | null,
): boolean => {
    if (best === null) {
        return true
    }
    const more = scoreOf(use, run) - scoreOf(use, best)
    return more > 0 || (more === 0 && run.timeMs < best.timeMs)
}

export const recordOf = (haul: Haul, timeMs: number, splitsMs: number[], inputs: number[]): SparkRecord => ({
    taken: haul.count,
    longest: haul.longest,
    timeMs,
    splitsMs,
    inputs,
})

const isNumber = (value: unknown): value is number => typeof value === 'number'
const isRecord = (value: unknown): value is SparkRecord =>
    typeof value === 'object' &&
    value !== null &&
    ['taken', 'longest', 'timeMs'].every((key) => isNumber(Reflect.get(value, key))) &&
    ['splitsMs', 'inputs'].every((key) => {
        const list: unknown = Reflect.get(value, key)
        return Array.isArray(list) && list.every(isNumber)
    })

export const loadSparkBest = (use: SparkUse, course: string, settings: Settings): SparkRecord | null => {
    try {
        const saved: unknown = JSON.parse(localStorage.getItem(keyOf(use, course, settings)) ?? 'null')
        return isRecord(saved) ? saved : null
    } catch {
        return null
    }
}

export const saveSparkBest = (use: SparkUse, course: string, settings: Settings, record: SparkRecord): void => {
    try {
        localStorage.setItem(keyOf(use, course, settings), JSON.stringify(record))
    } catch {
        // Storage full or refused: the run still counts, it is only not kept.
    }
}
