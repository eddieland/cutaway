/**
 * Seats one coach, then combines forever. The mixed disposition.
 *
 * One coach rather than a full roster: with equal profiles and a binding
 * `coach.totalCap`, the second slot adds nothing, and a flat generation
 * inside the first six is what the ratchet-climbs assertion forbids. The
 * two-slot roster is exercised by `always-coach` instead.
 */
import type { Content } from '@content/schema/index.ts'
import type { Action, State } from '@sim/index.ts'

/**
 * The line keeps the name it started with: every disposition names
 * `state.creature.origin.keyword`, so a chained farm is one shrine creature
 * across every generation plus whatever the ratchet added. Naming a fixed
 * literal instead would make generation 1 a different creature and confound
 * every chained assertion, the control's included (ADR 0009's lesson, applied
 * to the shrine).
 */
export function coachThenCombine(state: State, _content: Content): Action {
    const keyword = state.creature.origin.keyword
    if (state.coaches.length === 0) {
        return { type: 'succeed', legacy: 'coach', keyword }
    }
    return { type: 'succeed', legacy: 'offspring', keyword }
}
