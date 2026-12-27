import { describe, expect, it } from 'vitest'

import { cliffsDelta, summarize } from '@harness/stats'

describe('summarize', () => {
    it('uses nearest-rank percentiles on a hand-checked sample', () => {
        const values = [10, 20, 30, 40, 50, 60, 70, 80, 90, 100]
        expect(summarize(values)).toEqual({
            count: 10,
            min: 10,
            p05: 10,
            p25: 30,
            p50: 50,
            p75: 80,
            p95: 100,
            max: 100,
            meanMilli: 55_000,
        })
    })

    it('reports the mean in thousandths, truncated', () => {
        expect(summarize([1, 2]).meanMilli).toBe(1500)
        expect(summarize([1, 1, 2]).meanMilli).toBe(1333)
    })

    it('handles a single value', () => {
        expect(summarize([7])).toEqual({
            count: 1,
            min: 7,
            p05: 7,
            p25: 7,
            p50: 7,
            p75: 7,
            p95: 7,
            max: 7,
            meanMilli: 7000,
        })
    })

    it('leaves the array it was given alone', () => {
        const values = [3, 1, 2]
        summarize(values)
        expect(values).toEqual([3, 1, 2])
    })

    it('refuses an empty sample', () => {
        expect(() => summarize([])).toThrow(/empty sample/u)
    })
})

describe('cliffsDelta', () => {
    it('is zero when every value ties', () => {
        expect(cliffsDelta([5, 5, 5], [5, 5, 5])).toBe(0)
    })

    it('is +1000 when the samples are disjoint and a is above b', () => {
        expect(cliffsDelta([10, 11, 12], [1, 2, 3])).toBe(1000)
    })

    it('is -1000 when a is entirely below b', () => {
        expect(cliffsDelta([1, 2, 3], [10, 11, 12])).toBe(-1000)
    })

    it('is zero on identical overlapping samples', () => {
        expect(cliffsDelta([1, 2, 3], [1, 2, 3])).toBe(0)
    })

    it('counts ties for neither side', () => {
        // 4 pairs: (1,1) tie, (1,2) less, (3,1) greater, (3,2) greater.
        expect(cliffsDelta([1, 3], [1, 2])).toBe(250)
    })

    it('is antisymmetric', () => {
        const a = [4, 8, 15, 16, 23, 42]
        const b = [3, 8, 12, 20, 30]
        expect(cliffsDelta(a, b)).toBe(-cliffsDelta(b, a))
    })

    it('refuses an empty sample', () => {
        expect(() => cliffsDelta([], [1])).toThrow(/empty sample/u)
        expect(() => cliffsDelta([1], [])).toThrow(/empty sample/u)
    })
})
