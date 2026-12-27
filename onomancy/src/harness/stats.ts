/**
 * Distribution summaries and effect sizes for the snapshot.
 *
 * Everything here returns integers. A snapshot is a committed file that gets
 * read as a diff, so a float would be both noisy and machine-dependent:
 * means are reported in thousandths (`meanMilli`) and effect sizes in
 * thousandths of a unit delta.
 */

const PERCENT = 100
const MILLI = 1000

export interface Summary {
    readonly count: number
    readonly min: number
    readonly p05: number
    readonly p25: number
    readonly p50: number
    readonly p75: number
    readonly p95: number
    readonly max: number
    /** Arithmetic mean times 1000, truncated. */
    readonly meanMilli: number
}

/**
 * Nearest-rank percentile on an ascending array: the smallest value at or
 * above which `percent` of the sample sits. No interpolation, so the result
 * is always an observed value and never invents a number between two
 * integers.
 */
function percentile(sorted: readonly number[], percent: number): number {
    const rank = Math.ceil((percent * sorted.length) / PERCENT)
    const index = Math.min(Math.max(rank - 1, 0), sorted.length - 1)
    const value = sorted[index]
    if (value === undefined) {
        throw new Error('harness: percentile of an empty sample')
    }
    return value
}

export function summarize(values: readonly number[]): Summary {
    if (values.length === 0) {
        throw new Error('harness: cannot summarize an empty sample')
    }
    const sorted = [...values].toSorted((a, b) => a - b)
    const sum = sorted.reduce((total, value) => total + value, 0)

    return {
        count: sorted.length,
        min: percentile(sorted, 0),
        p05: percentile(sorted, 5),
        p25: percentile(sorted, 25),
        p50: percentile(sorted, 50),
        p75: percentile(sorted, 75),
        p95: percentile(sorted, 95),
        max: percentile(sorted, PERCENT),
        meanMilli: Math.trunc((sum * MILLI) / sorted.length),
    }
}

/** Number of entries in ascending `sorted` strictly less than `value`. */
function countBelow(sorted: readonly number[], value: number): number {
    let low = 0
    let high = sorted.length
    while (low < high) {
        const mid = (low + high) >> 1
        const at = sorted[mid]
        if (at !== undefined && at < value) {
            low = mid + 1
        } else {
            high = mid
        }
    }
    return low
}

/** Number of entries in ascending `sorted` at or below `value`. */
function countAtOrBelow(sorted: readonly number[], value: number): number {
    let low = 0
    let high = sorted.length
    while (low < high) {
        const mid = (low + high) >> 1
        const at = sorted[mid]
        if (at !== undefined && at <= value) {
            low = mid + 1
        } else {
            high = mid
        }
    }
    return low
}

/**
 * Cliff's delta, `P(a > b) - P(a < b)` over all pairs, in thousandths.
 *
 * Scale-free and bounded in [-1000, +1000], which is what makes it a stable
 * assertion target across tuning changes (design.md D8). Ties count for
 * neither side, so a tied distribution reads 0 and the assertion is stricter
 * for it, not looser. Computed in O(n log n) by sorting `b` once.
 */
export function cliffsDelta(a: readonly number[], b: readonly number[]): number {
    if (a.length === 0 || b.length === 0) {
        throw new Error('harness: cannot compare an empty sample')
    }
    const sorted = [...b].toSorted((x, y) => x - y)

    let greater = 0
    let less = 0
    for (const value of a) {
        greater += countBelow(sorted, value)
        less += sorted.length - countAtOrBelow(sorted, value)
    }

    return Math.trunc(((greater - less) * MILLI) / (a.length * sorted.length))
}
