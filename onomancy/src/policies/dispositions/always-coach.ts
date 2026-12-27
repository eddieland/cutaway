/**
 * Fills the roster and then keeps replacing its weakest coach.
 *
 * "Weakest" is the lowest summed contribution across the six stats, read
 * through the sim's own `contributionTotal` so the policy and the trainer
 * agree on what a coach is worth. Lowest index wins a tie, which makes the
 * choice a function of the state and nothing else -- no memory, no draw.
 *
 * It is the only replacement rule available without one: a policy cannot know
 * which coach it seated when, only what each is worth now.
 */
import type { Content } from '@content/schema/index.ts'
import type { Action, State } from '@sim/index.ts'
import { contributionTotal } from '@sim/index.ts'

/** Index of the lowest-contribution entry, lowest index on a tie. */
export function weakestCoach(state: State, content: Content): number {
    let weakest = 0
    let lowest = Number.POSITIVE_INFINITY
    for (const [index, coach] of state.coaches.entries()) {
        const total = contributionTotal(coach, content.tuning)
        if (total < lowest) {
            lowest = total
            weakest = index
        }
    }
    return weakest
}

/**
 * The line keeps the name it started with: every disposition names
 * `state.creature.origin.keyword`, so a chained farm is one shrine creature
 * across every generation plus whatever the ratchet added. Naming a fixed
 * literal instead would make generation 1 a different creature and confound
 * every chained assertion, the control's included (ADR 0009's lesson, applied
 * to the shrine).
 */
export function alwaysCoach(state: State, content: Content): Action {
    const keyword = state.creature.origin.keyword
    if (state.coaches.length < content.tuning.coach.slots) {
        return { type: 'succeed', legacy: 'coach', keyword }
    }
    return { type: 'succeed', legacy: 'coach', keyword, replace: weakestCoach(state, content) }
}
