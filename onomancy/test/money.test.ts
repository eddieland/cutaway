import * as fc from 'fast-check'
import { describe, expect, it } from 'vitest'

import type { State } from '@sim/index'
import { reduce } from '@sim/index'

import { actionSequenceArbitrary, deadFarmArbitrary, seedArbitrary } from './arbitraries.ts'
import { content, freshState, tuning } from './helpers.ts'

/** AGENTS.md invariant 4, as a curve: the purse cannot outrun the calendar. */
function expectBounded(state: State): void {
    expect(state.money).toBeGreaterThanOrEqual(0)
    expect(state.money).toBeLessThanOrEqual(tuning.money.initial + state.month * tuning.money.boundPerMonth)
}

describe('money is bounded', () => {
    it('holds after every action of a random sequence', () => {
        fc.assert(
            fc.property(seedArbitrary, actionSequenceArbitrary(content), (seed, actions) => {
                let state = freshState(seed)
                expectBounded(state)
                for (const action of actions) {
                    state = reduce(state, action, content)
                    expectBounded(state)
                }
            }),
            { numRuns: 500 },
        )
    })

    it('starts at the tuned initial purse', () => {
        expect(freshState(1).money).toBe(tuning.money.initial)
    })
})

describe('money stays bounded across generations', () => {
    it('holds over a suffix appended to a dead farm', () => {
        fc.assert(
            fc.property(deadFarmArbitrary(content), actionSequenceArbitrary(content), (start, actions) => {
                let state = start
                expectBounded(state)
                for (const action of actions) {
                    state = reduce(state, action, content)
                    expectBounded(state)
                }
            }),
            { numRuns: 200 },
        )
    })

    it('resets to the starting stake at every succession', () => {
        // Each creature's economy is its own; the purse is not a hidden ratchet,
        // and a spent-out parent no longer strands its successor (ADR 0009).
        fc.assert(
            fc.property(deadFarmArbitrary(content), (state) => {
                const after = reduce(
                    state,
                    { type: 'succeed', legacy: 'none', keyword: state.creature.origin.keyword },
                    content,
                )
                expect(after.money).toBe(tuning.money.initial)
                expectBounded(after)
            }),
            { numRuns: 30 },
        )
    })
})
