import * as fc from 'fast-check'
import { describe, expect, it } from 'vitest'

import { rankIndex } from '@content/schema/index'
import { reduce } from '@sim/index'

import { actionSequenceArbitrary, deadFarmArbitrary, seedArbitrary } from './arbitraries.ts'
import { content, freshState } from './helpers.ts'

describe('rank is monotone', () => {
    it('never decreases across any action sequence', () => {
        fc.assert(
            fc.property(seedArbitrary, actionSequenceArbitrary(content), (seed, actions) => {
                let state = freshState(seed)
                expect(rankIndex(state.creature.rank)).toBe(0)

                for (const action of actions) {
                    const next = reduce(state, action, content)
                    expect(rankIndex(next.creature.rank)).toBeGreaterThanOrEqual(rankIndex(state.creature.rank))
                    state = next
                }
            }),
            { numRuns: 500 },
        )
    })

    it('resets to the bottom of the ladder at a succession, and climbs again from there', () => {
        fc.assert(
            fc.property(deadFarmArbitrary(content), actionSequenceArbitrary(content), (start, actions) => {
                let state = start
                for (const action of actions) {
                    const next = reduce(state, action, content)
                    if (next.generation === state.generation) {
                        expect(rankIndex(next.creature.rank)).toBeGreaterThanOrEqual(rankIndex(state.creature.rank))
                    } else {
                        expect(rankIndex(next.creature.rank)).toBe(0)
                    }
                    state = next
                }
            }),
            { numRuns: 200 },
        )
    })
})
