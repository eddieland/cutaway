/**
 * Spirits and bond: how the creature feels, and what it thinks of you.
 *
 * Temper is the shrine's and never moves. Spirits rest where the temper puts
 * them, get pushed off that point by what a month holds, and drift back.
 * Bond has no resting point: it grows a little in every month that did not
 * overwork the creature, and each unkindness takes back several such months.
 *
 * Nothing here draws. Every rule is a function of the creature and tuning.
 *
 * `state.ts` seats a newborn's spirits from here, so this file names no type
 * from `state.ts`. The shapes below are structural, as in `techniques.ts`.
 */
import type { TemperBlock, TemperId, Tuning } from '@content/schema/index.ts'
import { TEMPER_IDS } from '@content/schema/index.ts'

import { clamp, idiv } from '../math.ts'

/** What the shrine read of a creature's character. Structurally part of `Origin`. */
export interface Character {
    readonly temper: Readonly<Record<TemperId, number>>
    readonly loves: string
    readonly hates: string
}

/** The two meters this module owns. */
export interface Feelings {
    readonly spirits: number
    readonly bond: number
}

/** The sum of a temper against one weight per axis. */
export function leaning(temper: Readonly<Record<TemperId, number>>, weights: TemperBlock): number {
    let total = 0
    for (const axis of TEMPER_IDS) {
        total += temper[axis] * weights[axis]
    }
    return total
}

/** Moves both meters by the given points, inside their caps. */
export function feel<T extends Feelings>(creature: T, spirits: number, bond: number, tuning: Tuning): T {
    return {
        ...creature,
        spirits: clamp(creature.spirits + spirits, 0, tuning.spirits.cap),
        bond: clamp(creature.bond + bond, 0, tuning.bond.cap),
    }
}

/**
 * Where spirits settle when nothing happens. A warm, lively creature rests
 * high and an aloof, calm one rests low, whoever raises it.
 */
export function restingSpirits(temper: Readonly<Record<TemperId, number>>, tuning: Tuning): number {
    const { cap, restingBase, restingPerTemper } = tuning.spirits
    return clamp(restingBase + idiv(leaning(temper, restingPerTemper), tuning.scale), 0, cap)
}

/**
 * What spirits add to the training multiplier, in scale units: 0 at neutral,
 * negative below it, positive above it.
 */
export function spiritsBonus(spirits: number, tuning: Tuning): number {
    return (spirits - tuning.spirits.neutral) * tuning.spirits.trainingPerPoint
}

/**
 * What a meal does besides fill it. A food the creature neither loves nor
 * hates does nothing here.
 */
export function applyTaste<T extends Feelings & { readonly origin: Character }>(
    creature: T,
    food: string,
    tuning: Tuning,
): T {
    const { spirits, bond } = tuning
    if (food === creature.origin.loves) {
        return feel(creature, spirits.lovedMeal, bond.lovedMeal, tuning)
    }
    if (food === creature.origin.hates) {
        return feel(creature, -spirits.hatedMeal, -bond.hatedMeal, tuning)
    }
    return creature
}

/** What the farm knows of a creature's tastes. `null` is "not found out yet". */
export interface Tastes {
    readonly loves: string | null
    readonly hates: string | null
}

/**
 * The tastes the player has found out. A food's place is known once the
 * creature has eaten it and not before, so a client that reads this and not
 * the origin cannot give the answer away.
 */
export function knownTastes(creature: { readonly origin: Character; readonly tasted: readonly string[] }): Tastes {
    const { loves, hates } = creature.origin
    return {
        loves: creature.tasted.includes(loves) ? loves : null,
        hates: creature.tasted.includes(hates) ? hates : null,
    }
}

/**
 * The month's end for both meters. Spirits move toward their resting point by
 * at most `driftPerMonth`. Bond grows, unless the month left fatigue or stress
 * at the threshold that also costs lifespan.
 *
 * Called after the passive step, so overwork is judged on the same meters
 * mistreatment is.
 */
export function applyFeelingsStep<
    T extends Feelings & { readonly origin: Character; readonly fatigue: number; readonly stress: number },
>(creature: T, tuning: Tuning): T {
    const { driftPerMonth } = tuning.spirits
    const towardRest = clamp(
        restingSpirits(creature.origin.temper, tuning) - creature.spirits,
        -driftPerMonth,
        driftPerMonth,
    )
    const overworked =
        creature.fatigue >= tuning.mistreatment.fatigue.threshold ||
        creature.stress >= tuning.mistreatment.stress.threshold
    return feel(creature, towardRest, overworked ? -tuning.bond.overwork : tuning.bond.growthPerMonth, tuning)
}
