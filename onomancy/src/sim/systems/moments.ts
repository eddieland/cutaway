/**
 * Moments: the creature does something, and the player may answer.
 *
 * A moment opens after the month's regimen action, never before it, so what
 * the creature was doing is one of the things that decides what it does. The
 * ledger holds it until the month ends. An answer is given once. No answer is
 * silence, and the month's end is where silence takes effect.
 *
 * **Two draws, always.** Every regimen action ends in `openMoment`, and
 * `openMoment` draws twice from the same fixed range whether or not anything
 * happens. A `train` is therefore 3 draws, a `rest` and a `play` 2, and an
 * `enter_tournament` 2 more than its battles. Answering draws nothing.
 */
import type { Content, Habit, Tuning } from '@content/schema/index.ts'

import { clamp, idiv } from '../math.ts'
import type { RngState } from '../rng.ts'
import { nextInt } from '../rng.ts'
import type { Answer, Creature, Moment } from '../state.ts'
import { habitStrength } from './habits.ts'
import { feel, leaning } from './temper.ts'

/** What a creature can have been doing when a moment opens. */
export type Occasion = keyof Habit['during']

/**
 * How likely each habit is to be the one that shows, in content order: what
 * the month was, what the temper leans to, and what the creature already does.
 * At least 1, so no creature is ever past surprising anybody.
 */
export function momentWeights(creature: Creature, occasion: Occasion, content: Content): readonly number[] {
    const { scale } = content.tuning
    const { perLeaning, perStrength } = content.tuning.habits.moment
    return content.habits.map((habit) => {
        const taken = leaning(creature.origin.temper, habit.leaning) * perLeaning
        const kept = habitStrength(creature.habits, habit.id) * perStrength
        return Math.max(1, habit.during[occasion] + idiv(taken + kept, scale))
    })
}

/** The moment this month holds, or `null`, and the RNG state after two draws. */
export function openMoment(
    creature: Creature,
    occasion: Occasion,
    content: Content,
    rng: RngState,
): { readonly moment: Moment | null; readonly rng: RngState } {
    const { tuning } = content
    const { chance, chancePerLively } = tuning.habits.moment
    const [whether, afterFirst] = nextInt(rng, 0, tuning.scale - 1)
    const [which, next] = nextInt(afterFirst, 0, tuning.scale - 1)

    if (whether >= chance + creature.origin.temper.lively * chancePerLively) {
        return { moment: null, rng: next }
    }

    const weights = momentWeights(creature, occasion, content)
    let left = idiv(which * weights.reduce((total, weight) => total + weight, 0), tuning.scale)
    for (const [index, habit] of content.habits.entries()) {
        const weight = weights[index] ?? 0
        if (left < weight) {
            return { moment: { habit: habit.id, answer: 'none' }, rng: next }
        }
        left -= weight
    }
    // Content holds at least one habit and `left` starts below the total.
    return { moment: null, rng: next }
}

/** The creature with one habit moved, by less the more stubborn it is. */
function shiftHabit(creature: Creature, id: string, points: number, tuning: Tuning): Creature {
    const give = tuning.scale - creature.origin.temper.stubborn * tuning.answers.stubbornness
    const held = habitStrength(creature.habits, id)
    const moved = clamp(held + idiv(points * give, tuning.scale), 0, tuning.habits.cap)
    return moved === held ? creature : { ...creature, habits: { ...creature.habits, [id]: moved } }
}

/** What a scolding costs this creature's bond. A bold or stubborn one minds less. */
export function scoldingCost(creature: Creature, tuning: Tuning): number {
    const { bond, bondPerTemper } = tuning.answers.scold
    return Math.max(0, bond + idiv(leaning(creature.origin.temper, bondPerTemper), tuning.scale))
}

/** What praise is worth right now, in scale units: less the more it has had lately. */
export function praiseWorth(creature: Creature, tuning: Tuning): number {
    const { cap } = tuning.answers.indulgence
    return idiv((cap - creature.indulgence) * tuning.scale, cap)
}

/**
 * What you praise, it becomes. Praise strengthens the habit and lifts both
 * meters, by its worth. A scolding weakens the habit and costs both.
 */
export function applyAnswer(creature: Creature, habit: string, answer: Answer, tuning: Tuning): Creature {
    const { praise, scold, indulgence } = tuning.answers
    if (answer === 'scold') {
        const scolded = feel(creature, -scold.spirits, -scoldingCost(creature, tuning), tuning)
        return shiftHabit(scolded, habit, -scold.habit, tuning)
    }

    const worth = praiseWorth(creature, tuning)
    const share = (points: number) => idiv(points * worth, tuning.scale)
    const praised = feel(creature, share(praise.spirits), share(praise.bond), tuning)
    return {
        ...shiftHabit(praised, habit, share(praise.habit), tuning),
        indulgence: clamp(creature.indulgence + indulgence.perPraise, 0, indulgence.cap),
    }
}

/** The month's end: praise wears off, and a moment nobody answered fades. */
export function settleMoment(creature: Creature, moment: Moment | null, tuning: Tuning): Creature {
    const { silence, indulgence } = tuning.answers
    const settled = {
        ...creature,
        indulgence: clamp(creature.indulgence - indulgence.fadePerMonth, 0, indulgence.cap),
    }
    return moment?.answer === 'none' ? shiftHabit(settled, moment.habit, -silence.habit, tuning) : settled
}
