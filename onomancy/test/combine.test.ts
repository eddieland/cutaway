import * as fc from 'fast-check'
import { describe, expect, it } from 'vitest'

import { STAT_IDS } from '@content/schema/index'
import { offspringStats } from '@sim/index'
import { idiv } from '@sim/math'

import { centreOrigin, content, defaultBreed, flatStats, tuning } from './helpers.ts'

const otherBreed = content.breeds[1]
if (otherBreed === undefined) {
    throw new Error('content has fewer than two breeds')
}

// The surplus is measured over an origin's base and lands on an origin's base.
// These two are breed centres, so every expectation below reads as it did
// before origins existed and the arithmetic is unchanged.
const parentOrigin = centreOrigin(defaultBreed)
const otherOrigin = centreOrigin(otherBreed)

/** A stat block drawn over the whole legal range, so surpluses go both ways. */
const statsArbitrary = fc
    .record(Object.fromEntries(STAT_IDS.map((stat) => [stat, fc.integer({ min: 0, max: tuning.stats.cap })])))
    .map((drawn) => drawn as unknown as Record<(typeof STAT_IDS)[number], number>)

describe('offspring inherit a fraction of surplus', () => {
    it('takes the inherited share of a same-breed parent surplus', () => {
        const parent = flatStats(200)
        const child = offspringStats(parent, parentOrigin, parentOrigin, tuning)

        for (const stat of STAT_IDS) {
            const surplus = parent[stat] - defaultBreed.baseStats[stat]
            expect(child[stat]).toBe(
                defaultBreed.baseStats[stat] + idiv(surplus * tuning.combine.inheritance, tuning.scale),
            )
        }
    })

    it('measures the surplus against the parent origin and the base against the child origin', () => {
        const parent = flatStats(200)
        const child = offspringStats(parent, parentOrigin, otherOrigin, tuning)

        for (const stat of STAT_IDS) {
            const surplus = parent[stat] - defaultBreed.baseStats[stat]
            expect(child[stat]).toBe(
                otherBreed.baseStats[stat] + idiv(surplus * tuning.combine.inheritance, tuning.scale),
            )
        }
    })

    it('gives an untrained parent a plain newborn', () => {
        const child = offspringStats(defaultBreed.baseStats, parentOrigin, parentOrigin, tuning)
        expect(child).toEqual({ ...defaultBreed.baseStats })
    })

    it('floors a deficit at zero rather than passing it on', () => {
        const stunted = flatStats(0)
        const child = offspringStats(stunted, parentOrigin, parentOrigin, tuning)
        expect(child).toEqual({ ...defaultBreed.baseStats })
    })

    it('clamps at the stat cap', () => {
        const capped = offspringStats(flatStats(tuning.stats.cap), parentOrigin, parentOrigin, tuning)
        for (const stat of STAT_IDS) {
            expect(capped[stat]).toBeLessThanOrEqual(tuning.stats.cap)
        }
    })

    it('never keeps the whole surplus, over random parents and both breeds', () => {
        fc.assert(
            fc.property(statsArbitrary, fc.constantFrom(parentOrigin, otherOrigin), (parent, origin) => {
                const child = offspringStats(parent, parentOrigin, origin, tuning)
                for (const stat of STAT_IDS) {
                    const surplus = Math.max(0, parent[stat] - parentOrigin.base[stat])
                    const inherited = child[stat] - origin.base[stat]
                    expect(inherited).toBeLessThanOrEqual(surplus)
                    if (surplus > 0) {
                        expect(inherited).toBeLessThan(surplus)
                    }
                }
            }),
            { numRuns: 500 },
        )
    })

    it('converges rather than compounds along a chain of offspring', () => {
        // One "lifetime of training" added between generations. The fixed point is
        // G / (1 - f); the chain must approach it from below and never pass it.
        const gain = 100
        let stats = { ...defaultBreed.baseStats }
        let previousSurplus = -1

        for (let generation = 0; generation < 20; generation += 1) {
            const before = stats
            const trained = Object.fromEntries(
                STAT_IDS.map((stat) => [stat, Math.min(tuning.stats.cap, before[stat] + gain)]),
            ) as unknown as typeof stats
            stats = { ...offspringStats(trained, parentOrigin, parentOrigin, tuning) }

            const surplus = stats.might - defaultBreed.baseStats.might
            expect(surplus).toBeGreaterThanOrEqual(previousSurplus)
            expect(surplus).toBeLessThanOrEqual(idiv(gain * tuning.scale, tuning.scale - tuning.combine.inheritance))
            previousSurplus = surplus
        }
    })
})
