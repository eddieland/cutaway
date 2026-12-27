/**
 * Lifespan drain per month. Lifespan is monotonically decreasing; nothing in
 * the game may extend it. This is the only module that writes it.
 *
 * A month costs the natural decay plus one term for every meter left out of
 * band. The terms are independent and they stack.
 */
import type { Tuning } from '@content/schema/index.ts'

import { clamp } from '../math.ts'
import type { Creature } from '../state.ts'

/**
 * Months of lifespan this month costs. Evaluated on the meters as they stand
 * after the passive step, so a creature that was rested this month is judged
 * rested.
 */
export function monthlyDecay(creature: Creature, tuning: Tuning): number {
    const { mistreatment } = tuning
    let decay = tuning.aging.naturalDecayPerMonth
    if (creature.fatigue >= mistreatment.fatigue.threshold) {
        decay += mistreatment.fatigue.decay
    }
    if (creature.stress >= mistreatment.stress.threshold) {
        decay += mistreatment.stress.decay
    }
    if (creature.fullness < mistreatment.fullness.threshold) {
        decay += mistreatment.fullness.decay
    }
    return decay
}

/** Spends this month's decay. Never returns a larger lifespan than it was given. */
export function applyAging(creature: Creature, tuning: Tuning): Creature {
    return {
        ...creature,
        lifespan: clamp(creature.lifespan - monthlyDecay(creature, tuning), 0, creature.lifespan),
    }
}
