/**
 * Combines every time: each creature is the offspring of the last, and the
 * surplus converges to one lifetime of training over `1 - inheritance`.
 *
 * Never seats a coach, so its curve is inheritance alone.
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
export function alwaysCombine(state: State, _content: Content): Action {
    return { type: 'succeed', legacy: 'offspring', keyword: state.creature.origin.keyword }
}
