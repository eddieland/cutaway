/**
 * A session: the farm as a client holds it.
 *
 * There is no store here. `State` is the store, `reduce` is the only thing
 * that writes it, and a session is that state plus the two inputs and the
 * log it came from -- so `state` is always `replay(seed, keyword, actions)`
 * and a client that lost it could get it back (ADR 0014).
 *
 * `dispatch` appends only when `reduce` returned a new reference, which is
 * the sim's own definition of "applied": a log never carries an action that
 * did nothing, so a save is the shortest thing that reproduces the farm.
 * `undo` replays a shorter log rather than popping a stack of states, because
 * a stack would be a second source of truth about a state the log already
 * determines -- and a whole life replays in milliseconds.
 */
import type { Content } from '@content/schema/index.ts'
import type { Action, State } from '@sim/index.ts'
import { initialState, reduce, replay } from '@sim/index.ts'

export interface Session {
    /** The content this farm is being played under. Never mutated, never saved. */
    readonly content: Content
    readonly seed: number
    /**
     * The keyword the first creature was read from, exactly as the sim hashed
     * it. Canonicalisation happens above this, at the input boundary, and never
     * here: a session takes what it is given, so it cannot canonicalise twice
     * or canonicalise a save (ADR 0015).
     */
    readonly keyword: string
    /** Every action that applied, in order. The save, and the undo stack.  */
    readonly actions: readonly Action[]
    /** Always `replay(seed, keyword, actions, content)`. */
    readonly state: State
}

/** A farm at month 0, seated with whatever `keyword` reads to. */
export function startSession(seed: number, keyword: string, content: Content): Session {
    return { content, seed, keyword, actions: [], state: initialState(seed, keyword, content) }
}

/**
 * The session after `action`, or the input session by reference when the
 * action was the identity.
 *
 * Returning the input by reference is what lets a client tell a refused move
 * from an applied one with `===`, the same way a caller of `reduce` can, and
 * it is why an inapplicable action never reaches the log.
 */
export function dispatch(session: Session, action: Action): Session {
    const next = reduce(session.state, action, session.content)
    if (next === session.state) {
        return session
    }
    return { ...session, actions: [...session.actions, action], state: next }
}

/**
 * The session one action shorter, or the input session by reference when
 * there is nothing to take back.
 *
 * A replay, not a stored state: the log is the truth, and the state it
 * produces is the same one it produced the first time (AGENTS.md invariant 1).
 */
export function undo(session: Session): Session {
    if (session.actions.length === 0) {
        return session
    }
    const actions = session.actions.slice(0, -1)
    return { ...session, actions, state: replay(session.seed, session.keyword, actions, session.content) }
}

/**
 * The state after the first `count` actions of the log: what an earlier month
 * looked like.
 *
 * A client reviewing an earlier month holds one of these in its own UI state
 * and dispatches nothing. Time travel is a shorter replay, never a write.
 */
export function stateAt(session: Session, count: number): State {
    const taken = Math.max(count, 0)
    return replay(session.seed, session.keyword, session.actions.slice(0, taken), session.content)
}
