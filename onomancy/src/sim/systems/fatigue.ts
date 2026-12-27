/**
 * Stress and fatigue: accumulation from training, recovery from rest, and the
 * passive drift of every meter across a month. Owns fullness and weight too,
 * so every one of those four is clamped in one place. Spirits and bond are
 * `temper.ts`'s.
 *
 * A habit moves three numbers here: what a drill costs, what a rest gives
 * back, and what a month eats. This module never touches stats or lifespan.
 */
import type { Content, Drill, Food, Intensity, Tuning } from '@content/schema/index.ts'

import { clamp, idiv } from '../math.ts'
import type { Creature } from '../state.ts'
import { withHabits } from './habits.ts'

/** The fatigue and stress a drill costs at this intensity. */
export function applyTrainingCost(creature: Creature, drill: Drill, intensity: Intensity, content: Content): Creature {
    const { tuning } = content
    const scaled = tuning.intensity[intensity]
    const fatigue = withHabits(
        idiv(drill.fatigue * scaled.fatigue, tuning.scale),
        creature.habits,
        'fatigue_cost',
        content,
    )
    const stress = withHabits(idiv(drill.stress * scaled.stress, tuning.scale), creature.habits, 'stress_cost', content)
    return {
        ...creature,
        fatigue: clamp(creature.fatigue + fatigue, 0, tuning.fatigue.cap),
        stress: clamp(creature.stress + stress, 0, tuning.stress.cap),
    }
}

/** A month spent recovering. Stats, fullness, weight, and lifespan are untouched. */
export function applyRest(creature: Creature, content: Content): Creature {
    const { tuning } = content
    const recovered = (points: number) => withHabits(points, creature.habits, 'rest', content)
    return {
        ...creature,
        fatigue: clamp(creature.fatigue - recovered(tuning.fatigue.restRecovery), 0, tuning.fatigue.cap),
        stress: clamp(creature.stress - recovered(tuning.stress.restRecovery), 0, tuning.stress.cap),
    }
}

/** One meal. Stats, fatigue, and lifespan are untouched. */
export function applyFeed(creature: Creature, food: Food, tuning: Tuning): Creature {
    return {
        ...creature,
        fullness: clamp(creature.fullness + food.fullness, 0, tuning.fullness.cap),
        weight: clamp(creature.weight + food.weight, 0, tuning.weight.cap),
        stress: clamp(creature.stress + food.stress, 0, tuning.stress.cap),
    }
}

/**
 * The part of a month that happens whether or not anyone was paying
 * attention: food burns off and the creature unwinds a little.
 */
export function applyPassiveStep(creature: Creature, content: Content): Creature {
    const { tuning } = content
    const eaten = withHabits(tuning.fullness.decayPerMonth, creature.habits, 'appetite', content)
    return {
        ...creature,
        fullness: clamp(creature.fullness - eaten, 0, tuning.fullness.cap),
        weight: clamp(creature.weight - tuning.weight.burnPerMonth, 0, tuning.weight.cap),
        fatigue: clamp(creature.fatigue - tuning.fatigue.passiveRecovery, 0, tuning.fatigue.cap),
        stress: clamp(creature.stress - tuning.stress.passiveRecovery, 0, tuning.stress.cap),
    }
}
