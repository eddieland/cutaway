/**
 * replay(seed, keyword, actions) -> state. Folds reduce over an action log.
 * Must be bit-identical run to run.
 *
 * There is no cleverness here on purpose: replay is `reduce` and nothing
 * else, so anything that breaks determinism breaks a normal run too.
 */
import type { Content } from '@content/schema/index.ts'

import type { Action } from './actions.ts'
import { reduce } from './reduce.ts'
import type { State } from './state.ts'
import { initialState } from './state.ts'

/**
 * Folds an action log from the creature `keyword` reads to. Two inputs, two
 * jobs: the keyword decides who the first creature is and the seed decides
 * how its dice fall. Later creatures name their own keywords in the log.
 */
export function replay(seed: number, keyword: string, actions: readonly Action[], content: Content): State {
    return replayFrom(initialState(seed, keyword, content), actions, content)
}

/** The same fold from an arbitrary starting state. */
export function replayFrom(start: State, actions: readonly Action[], content: Content): State {
    let state = start
    for (const action of actions) {
        state = reduce(state, action, content)
    }
    return state
}

/**
 * The state each creature of a farm ended in, oldest first, and then the state
 * the log stops at. One entry for each generation the log reached.
 *
 * A dead creature is replaced and leaves no field behind but a coach, so its
 * life can only be read off the log. This is the one fold that does it.
 */
export function generations(start: State, actions: readonly Action[], content: Content): readonly State[] {
    const ended: State[] = []
    let state = start
    for (const action of actions) {
        const next = reduce(state, action, content)
        if (next.generation !== state.generation) {
            ended.push(state)
        }
        state = next
    }
    return [...ended, state]
}
