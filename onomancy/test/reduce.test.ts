import { describe, expect, it } from 'vitest'

import type { Action } from '@sim/index'
import { EMPTY_LEDGER, isApplicable, reduce } from '@sim/index'

import { content, firstDrill, firstFood, FIXTURE_KEYWORD, freshState, withCreature } from './helpers.ts'

const train: Action = { type: 'train', drill: firstDrill.id, intensity: 'normal' }
const rest: Action = { type: 'rest' }
const feed: Action = { type: 'feed', food: firstFood.id }
const advance: Action = { type: 'advance_month' }

describe('the reducer is total', () => {
    it('returns the input state when a second regimen action lands in one month', () => {
        const trained = reduce(freshState(), train, content)
        expect(trained.ledger.regimen).toBe('train')
        expect(reduce(trained, rest, content)).toBe(trained)
        expect(reduce(trained, train, content)).toBe(trained)

        const rested = reduce(freshState(), rest, content)
        expect(reduce(rested, train, content)).toBe(rested)
        expect(reduce(rested, rest, content)).toBe(rested)
    })

    it('returns the input state on a second feed', () => {
        const fed = reduce(freshState(), feed, content)
        expect(fed.ledger.fed).toBe(true)
        expect(reduce(fed, feed, content)).toBe(fed)
    })

    it('returns the input state on an id content does not have', () => {
        const state = freshState()
        expect(reduce(state, { type: 'train', drill: 'no-such-drill', intensity: 'normal' }, content)).toBe(state)
        expect(reduce(state, { type: 'feed', food: 'no-such-food' }, content)).toBe(state)
    })

    it('agrees with isApplicable', () => {
        const state = freshState()
        const cases: Action[] = [
            train,
            rest,
            feed,
            advance,
            { type: 'train', drill: 'no-such-drill', intensity: 'normal' },
            { type: 'feed', food: 'no-such-food' },
        ]
        for (const action of cases) {
            const applicable = isApplicable(state, action, content)
            expect(reduce(state, action, content) === state).toBe(!applicable)
        }
    })
})

describe('death is absorbing', () => {
    const dead = withCreature(freshState(), { lifespan: 0 })
    const succeed: Action = { type: 'succeed', legacy: 'none', keyword: FIXTURE_KEYWORD }

    it('makes every action but succeed the identity', () => {
        for (const action of [train, rest, feed, advance]) {
            expect(reduce(dead, action, content)).toBe(dead)
            expect(isApplicable(dead, action, content)).toBe(false)
        }
    })

    it('does not advance the month', () => {
        expect(reduce(dead, advance, content).month).toBe(dead.month)
    })

    it('admits succeed, and only while dead', () => {
        expect(isApplicable(dead, succeed, content)).toBe(true)
        expect(reduce(dead, succeed, content)).not.toBe(dead)

        const alive = freshState()
        expect(isApplicable(alive, succeed, content)).toBe(false)
        expect(reduce(alive, succeed, content)).toBe(alive)
    })

    it('does not revive: the successor is a different creature at a new generation', () => {
        const after = reduce(dead, succeed, content)
        expect(after.generation).toBe(dead.generation + 1)
        expect(after.creature.lifespan).toBe(after.creature.origin.lifespanMonths)
        expect(after.month).toBe(dead.month)

        // And the successor is subject to the same rule once its own months run out.
        const succeeded = withCreature(after, { lifespan: 0 })
        for (const action of [train, rest, feed, advance]) {
            expect(reduce(succeeded, action, content)).toBe(succeeded)
        }
    })
})

describe('the month ledger', () => {
    it('resets when the month advances', () => {
        let state = reduce(freshState(), train, content)
        state = reduce(state, feed, content)
        expect(state.ledger).toMatchObject({ regimen: 'train', fed: true, tournament: null })

        const next = reduce(state, advance, content)
        expect(next.ledger).toEqual(EMPTY_LEDGER)
        expect(next.month).toBe(state.month + 1)
    })

    it('lets an idle month pass with no regimen at all', () => {
        const state = freshState()
        const next = reduce(state, advance, content)
        expect(next.month).toBe(1)
        expect(next.ledger.regimen).toBe('none')
        expect(next.creature.stats).toEqual(state.creature.stats)
    })
})
