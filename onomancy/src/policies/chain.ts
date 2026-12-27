/**
 * A raising policy and a disposition policy, composed into one `Policy`.
 *
 * The state says which of the two is next: a living creature is the raising
 * policy's business and a dead one is the disposition's. Neither needs a
 * memory, and the composition is still a pure function of the state, so a
 * chained policy drops into `runLifecycle`, the CLI, and the tests exactly
 * where an unchained one does.
 */
import type { Content } from '@content/schema/index.ts'
import type { Action, State } from '@sim/index.ts'
import { isAlive } from '@sim/index.ts'

import type { Disposition, Policy } from './types.ts'

export function chain(raising: Policy, disposition: Disposition): Policy {
    return (state: State, content: Content): Action =>
        isAlive(state) ? raising(state, content) : disposition(state, content)
}
