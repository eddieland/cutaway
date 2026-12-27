import { describe, expect, it } from 'vitest'

import type { Action } from '@sim/index'
import { reduce } from '@sim/index'

import { content, evenState, freshState, tuning, withCreature } from './helpers.ts'

const rest: Action = { type: 'rest' }

describe('rest recovers meters', () => {
    it('lowers fatigue and stress and leaves everything else alone', () => {
        const before = withCreature(evenState(), { fatigue: 80, stress: 50 })
        const after = reduce(before, rest, content)

        expect(after.creature.fatigue).toBe(80 - tuning.fatigue.restRecovery)
        expect(after.creature.stress).toBe(50 - tuning.stress.restRecovery)
        expect(after.creature.stats).toEqual(before.creature.stats)
        expect(after.creature.fullness).toBe(before.creature.fullness)
        expect(after.creature.weight).toBe(before.creature.weight)
        expect(after.creature.lifespan).toBe(before.creature.lifespan)
        expect(after.ledger.regimen).toBe('rest')
    })

    it('stops at zero rather than going negative', () => {
        const before = withCreature(freshState(), { fatigue: 1, stress: 0 })
        const after = reduce(before, rest, content)
        expect(after.creature.fatigue).toBe(0)
        expect(after.creature.stress).toBe(0)
    })
})

describe('feeding raises fullness and weight', () => {
    it('applies the food and marks the month fed', () => {
        const before = freshState()
        const treat = content.foods.find((food) => food.stress < 0)
        if (treat === undefined) {
            throw new Error('content has no calming food')
        }

        const after = reduce(withCreature(before, { stress: 40 }), { type: 'feed', food: treat.id }, content)

        expect(after.creature.fullness).toBe(Math.min(before.creature.fullness + treat.fullness, tuning.fullness.cap))
        expect(after.creature.weight).toBe(before.creature.weight + treat.weight)
        expect(after.creature.stress).toBe(40 + treat.stress)
        expect(after.creature.stats).toEqual(before.creature.stats)
        expect(after.creature.fatigue).toBe(before.creature.fatigue)
        expect(after.creature.lifespan).toBe(before.creature.lifespan)
        expect(after.ledger.fed).toBe(true)
    })

    it('clamps fullness at its cap and stress at zero', () => {
        const stuffed = withCreature(freshState(), { fullness: tuning.fullness.cap, stress: 0 })
        const treat = content.foods.find((food) => food.stress < 0)
        if (treat === undefined) {
            throw new Error('content has no calming food')
        }

        const after = reduce(stuffed, { type: 'feed', food: treat.id }, content)
        expect(after.creature.fullness).toBe(tuning.fullness.cap)
        expect(after.creature.stress).toBe(0)
    })
})
