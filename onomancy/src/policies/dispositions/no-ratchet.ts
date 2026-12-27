/**
 * The control. Retires with nothing kept, so every creature starts from its
 * own origin's base stats and the generation index is the only thing that
 * moved.
 *
 * The chained harness asserts this one is flat. A drifting control means
 * something other than the ratchet changes outcomes across generations -- a
 * calendar phase shift, say, the day lifetimes stop dividing the year -- and
 * every other chained assertion is confounded until it is explained.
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
export function noRatchet(state: State, _content: Content): Action {
    return { type: 'succeed', legacy: 'none', keyword: state.creature.origin.keyword }
}
