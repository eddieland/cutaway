/**
 * The two function shapes this directory deals in. They live apart from
 * `index.ts` so `chain.ts` can name them without importing the barrel that
 * imports it back.
 */
import type { Content } from '@content/schema/index.ts'
import type { Action, State } from '@sim/index.ts'

/** A scripted player: the next action, from the state and content alone. */
export type Policy = (state: State, content: Content) => Action

/** What a policy does with a creature whose months have run out. */
export type Disposition = (state: State, content: Content) => Action
