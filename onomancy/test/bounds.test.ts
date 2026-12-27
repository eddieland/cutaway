import * as fc from 'fast-check'
import { describe, expect, it } from 'vitest'

import { STAT_IDS } from '@content/schema/index'
import type { State } from '@sim/index'
import { reduce } from '@sim/index'

import { actionSequenceArbitrary, deadFarmArbitrary, seedArbitrary } from './arbitraries.ts'
import { content, freshState, tuning } from './helpers.ts'

function expectInBounds(state: State): void {
    for (const stat of STAT_IDS) {
        expect(state.creature.stats[stat]).toBeGreaterThanOrEqual(0)
        expect(state.creature.stats[stat]).toBeLessThanOrEqual(tuning.stats.cap)
    }
    const meters = [
        [state.creature.fatigue, tuning.fatigue.cap],
        [state.creature.stress, tuning.stress.cap],
        [state.creature.fullness, tuning.fullness.cap],
        [state.creature.weight, tuning.weight.cap],
    ] as const
    for (const [value, cap] of meters) {
        expect(value).toBeGreaterThanOrEqual(0)
        expect(value).toBeLessThanOrEqual(cap)
    }
}

describe('stats and meters stay within bounds', () => {
    it('holds after every action of a random sequence', () => {
        fc.assert(
            fc.property(seedArbitrary, actionSequenceArbitrary(content), (seed, actions) => {
                let state = freshState(seed)
                expectInBounds(state)
                for (const action of actions) {
                    state = reduce(state, action, content)
                    expectInBounds(state)
                }
            }),
            { numRuns: 500 },
        )
    })

    it('holds every value as an integer', () => {
        fc.assert(
            fc.property(seedArbitrary, actionSequenceArbitrary(content), (seed, actions) => {
                let state = freshState(seed)
                for (const action of actions) {
                    state = reduce(state, action, content)
                }
                const numbers = [
                    state.month,
                    state.creature.lifespan,
                    state.creature.fatigue,
                    state.creature.stress,
                    state.creature.fullness,
                    state.creature.weight,
                    ...STAT_IDS.map((stat) => state.creature.stats[stat]),
                ]
                for (const value of numbers) {
                    expect(Number.isSafeInteger(value)).toBe(true)
                }
            }),
            { numRuns: 300 },
        )
    })
})

describe('bounds survive a succession', () => {
    it('holds after every action of a suffix appended to a dead farm', () => {
        fc.assert(
            fc.property(deadFarmArbitrary(content), actionSequenceArbitrary(content), (start, actions) => {
                let state = start
                expectInBounds(state)
                for (const action of actions) {
                    state = reduce(state, action, content)
                    expectInBounds(state)
                }
            }),
            { numRuns: 200 },
        )
    })
})
