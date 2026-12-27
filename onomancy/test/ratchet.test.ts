import * as fc from 'fast-check'
import { describe, expect, it } from 'vitest'

import { STAT_IDS } from '@content/schema/index'
import type { Coach, State } from '@sim/index'
import { coachBonus, consultShrine, reduce, SHRINE_VERSION, statTotal } from '@sim/index'

import { actionSequenceArbitrary, deadFarmArbitrary, keywordArbitrary, seedArbitrary } from './arbitraries.ts'
import { content, freshState, tuning } from './helpers.ts'

/** A coach entry as a comparable string. Deep equality, cheap to keep around. */
function fingerprint(coach: Coach): string {
    return JSON.stringify([coach.breed, coach.stats])
}

function expectBounded(state: State): void {
    expect(state.coaches.length).toBeLessThanOrEqual(tuning.coach.slots)
    const bonus = coachBonus(state.coaches, tuning)
    for (const stat of STAT_IDS) {
        expect(bonus[stat]).toBeGreaterThanOrEqual(0)
        expect(bonus[stat]).toBeLessThanOrEqual(tuning.coach.totalCap)
    }
}

/**
 * AGENTS.md invariant 7. The ratchet is bounded by construction -- a capped
 * roster, a capped bonus, an inheritance fraction below 1 -- and these are the
 * properties that say so over states the reducer can actually reach.
 */
describe('the ratchet is bounded', () => {
    it('holds the roster and the bonus after every action of a random sequence', () => {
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

    it('holds them from a dead farm, where successions actually land', () => {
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

    // Invariant 7, stated over origins: the surplus is measured over the
    // parent's own base and lands on the child's own, and neither is its
    // breed's centre any more.
    it('never lets an offspring keep the whole surplus it was born from', () => {
        fc.assert(
            fc.property(deadFarmArbitrary(content), keywordArbitrary, (parent, keyword) => {
                const child = reduce(parent, { type: 'succeed', legacy: 'offspring', keyword }, content)
                const from = parent.creature.origin
                const to = child.creature.origin

                for (const stat of STAT_IDS) {
                    const surplus = Math.max(0, parent.creature.stats[stat] - from.base[stat])
                    const inherited = child.creature.stats[stat] - to.base[stat]
                    expect(inherited).toBeLessThanOrEqual(surplus)
                    if (surplus > 0) {
                        expect(inherited).toBeLessThan(surplus)
                    }
                }
            }),
            { numRuns: 500 },
        )
    })

    it('records the shrine version in every origin it ever produces', () => {
        fc.assert(
            fc.property(deadFarmArbitrary(content), actionSequenceArbitrary(content), (start, actions) => {
                let state = start
                expect(state.creature.origin.version).toBe(SHRINE_VERSION)
                for (const action of actions) {
                    state = reduce(state, action, content)
                    expect(state.creature.origin.version).toBe(SHRINE_VERSION)
                }
            }),
            { numRuns: 500 },
        )
    })

    it('keeps every reading inside its bands', () => {
        const { shrine } = content.tuning
        fc.assert(
            fc.property(keywordArbitrary, (keyword) => {
                const origin = consultShrine(keyword, content)
                const breed = content.breeds.find((candidate) => candidate.id === origin.breed)
                if (breed === undefined) {
                    throw new Error('the shrine named a breed content does not have')
                }

                for (const stat of STAT_IDS) {
                    expect(Math.abs(origin.base[stat] - breed.baseStats[stat])).toBeLessThanOrEqual(shrine.base.spread)
                    expect(Math.abs(origin.affinity[stat] - breed.affinity[stat])).toBeLessThanOrEqual(
                        shrine.affinity.spread,
                    )
                    expect(origin.base[stat]).toBeGreaterThanOrEqual(0)
                    expect(origin.base[stat]).toBeLessThanOrEqual(content.tuning.stats.cap)
                    expect(origin.affinity[stat]).toBeGreaterThan(0)
                }
                expect(Math.abs(origin.lifespanMonths - breed.lifespanMonths)).toBeLessThanOrEqual(
                    shrine.lifespan.spread,
                )
                expect(origin.lifespanMonths).toBeGreaterThan(0)
            }),
            { numRuns: 500 },
        )
    })
})

describe('coach entries are immutable once written', () => {
    it('holds across an arbitrary sequence, except where replace names the slot', () => {
        fc.assert(
            fc.property(deadFarmArbitrary(content), actionSequenceArbitrary(content), (start, actions) => {
                let state = start
                let seen = state.coaches.map(fingerprint)

                for (const action of actions) {
                    const next = reduce(state, action, content)
                    const after = next.coaches.map(fingerprint)

                    // Entries survive unless this very action replaced one of them.
                    const replaced = action.type === 'succeed' && action.legacy === 'coach' ? action.replace : undefined
                    for (let slot = 0; slot < seen.length; slot += 1) {
                        if (slot === replaced) {
                            continue
                        }
                        expect(after[slot]).toBe(seen[slot])
                    }
                    expect(after.length).toBeGreaterThanOrEqual(seen.length)

                    seen = after
                    state = next
                }
            }),
            { numRuns: 200 },
        )
    })
})

describe('a succession keeps the farm and replaces only the creature', () => {
    it('leaves month and the RNG alone, resets the purse, and moves generation by one', () => {
        fc.assert(
            fc.property(deadFarmArbitrary(content), actionSequenceArbitrary(content), (start, actions) => {
                let state = start
                for (const action of actions) {
                    const next = reduce(state, action, content)
                    if (next.generation !== state.generation) {
                        expect(next.generation).toBe(state.generation + 1)
                        expect(next.month).toBe(state.month)
                        expect(next.arrival).toBe(state.month)
                        expect(next.money).toBe(tuning.money.initial)
                        expect(next.rng).toEqual(state.rng)
                        expect(next.ledger).toEqual(state.ledger)
                    }
                    state = next
                }
            }),
            { numRuns: 200 },
        )
    })

    it('never seats a successor weaker than a plain newborn of its own reading', () => {
        fc.assert(
            fc.property(deadFarmArbitrary(content), actionSequenceArbitrary(content), (start, actions) => {
                let state = start
                for (const action of actions) {
                    const next = reduce(state, action, content)
                    if (next.generation !== state.generation) {
                        expect(statTotal(next.creature.stats)).toBeGreaterThanOrEqual(
                            statTotal(next.creature.origin.base),
                        )
                    }
                    state = next
                }
            }),
            { numRuns: 200 },
        )
    })
})
