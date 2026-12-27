import { describe, expect, it } from 'vitest'

import type { Action } from '@sim/index'
import { reduce } from '@sim/index'

import { content, freshState, tuning, withCreature } from './helpers.ts'

const advance: Action = { type: 'advance_month' }
const { mistreatment } = tuning

/** Meters comfortably inside every band, so only natural decay applies. */
function wellKept() {
    return withCreature(freshState(), {
        fatigue: 0,
        stress: 0,
        fullness: tuning.fullness.cap,
    })
}

describe('advancing the month', () => {
    it('ages a well-kept creature naturally', () => {
        const before = wellKept()
        const after = reduce(before, advance, content)

        expect(after.creature.lifespan).toBe(before.creature.lifespan - tuning.aging.naturalDecayPerMonth)
        expect(after.month).toBe(before.month + 1)
    })

    it('drifts the meters before charging the month', () => {
        const before = withCreature(freshState(), { fatigue: 50, stress: 30, fullness: 80, weight: 40 })
        const after = reduce(before, advance, content)

        expect(after.creature.fatigue).toBe(50 - tuning.fatigue.passiveRecovery)
        expect(after.creature.stress).toBe(30 - tuning.stress.passiveRecovery)
        expect(after.creature.fullness).toBe(80 - tuning.fullness.decayPerMonth)
        expect(after.creature.weight).toBe(40 - tuning.weight.burnPerMonth)
    })

    it('stacks every mistreatment term', () => {
        // Set the meters so they are still out of band after the passive step.
        const before = withCreature(freshState(), {
            fatigue: mistreatment.fatigue.threshold + tuning.fatigue.passiveRecovery,
            stress: mistreatment.stress.threshold + tuning.stress.passiveRecovery,
            fullness: 0,
        })
        const after = reduce(before, advance, content)

        const expected =
            tuning.aging.naturalDecayPerMonth +
            mistreatment.fatigue.decay +
            mistreatment.stress.decay +
            mistreatment.fullness.decay
        expect(before.creature.lifespan - after.creature.lifespan).toBe(expected)
    })

    it('judges mistreatment on the drifted meters, not the ones it started with', () => {
        // Just over the fatigue line before the passive step, just under it after.
        const before = withCreature(freshState(), {
            fatigue: mistreatment.fatigue.threshold,
            stress: 0,
            fullness: tuning.fullness.cap,
        })
        const after = reduce(before, advance, content)

        expect(tuning.fatigue.passiveRecovery).toBeGreaterThan(0)
        expect(before.creature.lifespan - after.creature.lifespan).toBe(tuning.aging.naturalDecayPerMonth)
    })

    it('clamps lifespan at zero instead of going negative', () => {
        const dying = withCreature(wellKept(), { lifespan: 1, fatigue: 100, stress: 100, fullness: 0 })
        const after = reduce(dying, advance, content)

        expect(after.creature.lifespan).toBe(0)
        expect(after.month).toBe(dying.month + 1)
        expect(reduce(after, advance, content)).toBe(after)
    })
})
