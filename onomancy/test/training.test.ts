import { describe, expect, it } from 'vitest'

import { STAT_IDS } from '@content/schema/index'
import type { Action } from '@sim/index'
import { reduce } from '@sim/index'
import { idiv } from '@sim/math'
import { nextInt } from '@sim/rng'

import { afterMoment, content, evenState, firstDrill, firstFood, freshState, tuning, withCreature } from './helpers.ts'

const train: Action = { type: 'train', drill: firstDrill.id, intensity: 'normal' }

describe('training raises stats', () => {
    it('lands the gain on every stat the drill names and no other', () => {
        const before = freshState(3)
        const after = reduce(before, train, content)

        for (const stat of STAT_IDS) {
            if (firstDrill.gains[stat] > 0) {
                expect(after.creature.stats[stat]).toBeGreaterThan(before.creature.stats[stat])
            } else {
                expect(after.creature.stats[stat]).toBe(before.creature.stats[stat])
            }
        }
        expect(after.ledger.regimen).toBe('train')
    })

    it('charges the drill cost scaled by intensity', () => {
        const before = evenState(3)
        const normal = tuning.intensity.normal
        const after = reduce(before, train, content)

        expect(after.creature.fatigue).toBe(idiv(firstDrill.fatigue * normal.fatigue, tuning.scale))
        expect(after.creature.stress).toBe(idiv(firstDrill.stress * normal.stress, tuning.scale))
    })

    it('matches the fixed-point formula exactly', () => {
        const before = evenState(3)
        const [jitter] = nextInt(
            before.rng,
            tuning.scale - tuning.training.jitter,
            tuning.scale + tuning.training.jitter,
        )
        const after = reduce(before, train, content)
        const denominator = tuning.scale * tuning.scale * tuning.scale * tuning.scale

        for (const stat of STAT_IDS) {
            const numerator =
                firstDrill.gains[stat] *
                tuning.intensity.normal.gain *
                before.creature.origin.affinity[stat] *
                tuning.scale *
                jitter
            const expected =
                before.creature.stats[stat] + (firstDrill.gains[stat] === 0 ? 0 : idiv(numerator, denominator))
            expect(after.creature.stats[stat]).toBe(expected)
        }
    })

    it('holds the stat cap', () => {
        const nearCap = withCreature(freshState(3), {
            stats: Object.fromEntries(STAT_IDS.map((stat) => [stat, tuning.stats.cap - 1])) as Record<
                (typeof STAT_IDS)[number],
                number
            >,
        })
        const after = reduce(nearCap, train, content)

        for (const stat of STAT_IDS) {
            expect(after.creature.stats[stat]).toBe(
                firstDrill.gains[stat] > 0 ? tuning.stats.cap : tuning.stats.cap - 1,
            )
        }
    })

    it('penalises a fatigued creature on every stat', () => {
        const base = freshState(3)
        const fresh = reduce(
            withCreature(base, { fatigue: tuning.fatigue.trainingPenaltyThreshold - 1 }),
            train,
            content,
        )
        const tired = reduce(withCreature(base, { fatigue: tuning.fatigue.trainingPenaltyThreshold }), train, content)

        for (const stat of STAT_IDS) {
            const freshGain = fresh.creature.stats[stat] - base.creature.stats[stat]
            const tiredGain = tired.creature.stats[stat] - base.creature.stats[stat]
            expect(tiredGain).toBeLessThanOrEqual(freshGain)
        }
        expect(tuning.fatigue.trainingPenaltyMultiplier).toBeLessThan(tuning.scale)
    })

    it('draws the jitter once and the moment twice, and nothing else', () => {
        const before = freshState(3)
        const jittered = nextInt(
            before.rng,
            tuning.scale - tuning.training.jitter,
            tuning.scale + tuning.training.jitter,
        )[1]

        expect(reduce(before, train, content).rng).toEqual(afterMoment(jittered))

        for (const action of [{ type: 'feed', food: firstFood.id }, { type: 'advance_month' }] satisfies Action[]) {
            expect(reduce(before, action, content).rng).toEqual(before.rng)
        }
    })

    it('scales with intensity', () => {
        const base = freshState(3)
        const light = reduce(base, { ...train, intensity: 'light' }, content)
        const normal = reduce(base, train, content)
        const hard = reduce(base, { ...train, intensity: 'hard' }, content)

        const might = (state: typeof base) => state.creature.stats.might
        expect(might(light)).toBeLessThanOrEqual(might(normal))
        expect(might(normal)).toBeLessThanOrEqual(might(hard))
        expect(light.creature.fatigue).toBeLessThan(normal.creature.fatigue)
        expect(normal.creature.fatigue).toBeLessThan(hard.creature.fatigue)
    })
})
