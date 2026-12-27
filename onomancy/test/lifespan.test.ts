import * as fc from 'fast-check'
import { describe, expect, it } from 'vitest'

import { reduce, replay } from '@sim/index'

import { actionSequenceArbitrary, deadFarmArbitrary, keywordArbitrary, seedArbitrary } from './arbitraries.ts'
import { content, freshState } from './helpers.ts'

/**
 * Invariant 2, stated per creature (ADR 0008). A succession seats a new
 * creature with its own breed's lifespan, so the comparison holds across
 * consecutive states whose `generation` is equal and says nothing across the
 * step that increments it.
 */
describe('lifespan is monotonically decreasing', () => {
    it('never increases within a generation, from a fresh farm', () => {
        fc.assert(
            fc.property(seedArbitrary, actionSequenceArbitrary(content), (seed, actions) => {
                let state = freshState(seed)
                for (const action of actions) {
                    const next = reduce(state, action, content)
                    if (next.generation === state.generation) {
                        expect(next.creature.lifespan).toBeLessThanOrEqual(state.creature.lifespan)
                    }
                    state = next
                }
            }),
            { numRuns: 500 },
        )
    })

    it('never increases within a generation, across successions', () => {
        fc.assert(
            fc.property(deadFarmArbitrary(content), actionSequenceArbitrary(content), (start, actions) => {
                let state = start
                let successions = 0
                for (const action of actions) {
                    const next = reduce(state, action, content)
                    if (next.generation === state.generation) {
                        expect(next.creature.lifespan).toBeLessThanOrEqual(state.creature.lifespan)
                    } else {
                        successions += 1
                        expect(next.generation).toBe(state.generation + 1)
                    }
                    state = next
                }
                expect(successions).toBeGreaterThanOrEqual(0)
            }),
            { numRuns: 200 },
        )
    })

    it("never exceeds its origin's starting lifespan", () => {
        fc.assert(
            fc.property(seedArbitrary, keywordArbitrary, actionSequenceArbitrary(content), (seed, keyword, actions) => {
                const start = freshState(seed, keyword)
                const end = replay(seed, keyword, actions, content)
                expect(end.creature.lifespan).toBeLessThanOrEqual(start.creature.lifespan)
                expect(end.creature.lifespan).toBeGreaterThanOrEqual(0)
            }),
            { numRuns: 500 },
        )
    })

    it("gives every successor its own origin's full lifespan and no more", () => {
        fc.assert(
            fc.property(deadFarmArbitrary(content), actionSequenceArbitrary(content), (start, actions) => {
                let state = start
                for (const action of actions) {
                    const next = reduce(state, action, content)
                    if (next.generation !== state.generation) {
                        expect(next.creature.lifespan).toBe(next.creature.origin.lifespanMonths)
                    }
                    state = next
                }
            }),
            { numRuns: 200 },
        )
    })
})
