import * as fc from 'fast-check'
/**
 * The session is the action log.
 *
 * Every claim here is a claim about replay: the state a session holds is the
 * one its log produces, `dispatch` is `reduce` plus an append, and `undo` is
 * the same fold over a shorter log. Nothing caches a state, so nothing can
 * disagree with the sim about one.
 */
import { describe, expect, it } from 'vitest'

import { dispatch, startSession, stateAt, undo } from '@portal/index.ts'
import type { Action } from '@sim/index'
import { applicability, initialState, reduce, replay } from '@sim/index'

import { actionArbitrary, actionSequenceArbitrary, keywordArbitrary, seedArbitrary } from './arbitraries.ts'
import { content, firstDrill, firstFood, FIXTURE_KEYWORD } from './helpers.ts'

const train: Action = { type: 'train', drill: firstDrill.id, intensity: 'normal' }
const feed: Action = { type: 'feed', food: firstFood.id }

describe('starting a session', () => {
    it('is the sim at month 0 with an empty log', () => {
        const session = startSession(42, FIXTURE_KEYWORD, content)
        expect(session.actions).toEqual([])
        expect(session.state).toEqual(initialState(42, FIXTURE_KEYWORD, content))
        expect(session.seed).toBe(42)
        expect(session.keyword).toBe(FIXTURE_KEYWORD)
    })

    it('takes the keyword exactly as given, canonical or not', () => {
        // Canonicalisation happens at the input boundary, never here (ADR 0015).
        const padded = startSession(1, ' Fable ', content)
        expect(padded.keyword).toBe(' Fable ')
        expect(padded.state.creature.origin.keyword).toBe(' Fable ')
    })
})

describe('dispatch is reduce plus an append', () => {
    it('grows the log by one and the state by that action', () => {
        const start = startSession(42, FIXTURE_KEYWORD, content)
        const next = dispatch(start, train)
        expect(next.actions).toEqual([train])
        expect(next.state).toEqual(reduce(start.state, train, content))
        // The input session is untouched: nothing here mutates.
        expect(start.actions).toEqual([])
    })

    it('appends every applicable action in order', () => {
        fc.assert(
            fc.property(seedArbitrary, keywordArbitrary, actionSequenceArbitrary(content), (seed, keyword, log) => {
                let session = startSession(seed, keyword, content)
                const applied: Action[] = []
                for (const action of log) {
                    const next = dispatch(session, action)
                    if (next !== session) {
                        applied.push(action)
                    }
                    session = next
                }
                expect(session.actions).toEqual(applied)
            }),
            { numRuns: 200 },
        )
    })
})

describe('an inapplicable action leaves the session', () => {
    it('returns the input session by reference and logs nothing', () => {
        const start = startSession(42, FIXTURE_KEYWORD, content)
        const spent = dispatch(start, train)
        // The regimen is spent; a second one is the identity.
        expect(dispatch(spent, train)).toBe(spent)
        expect(dispatch(start, { type: 'train', drill: 'no-such-drill', intensity: 'light' })).toBe(start)
    })

    it('appends exactly the actions the sim says applied', () => {
        fc.assert(
            fc.property(seedArbitrary, keywordArbitrary, actionSequenceArbitrary(content), (seed, keyword, log) => {
                let session = startSession(seed, keyword, content)
                for (const action of log) {
                    const applied = applicability(session.state, action, content).ok
                    const next = dispatch(session, action)
                    expect(next !== session).toBe(applied)
                    session = next
                }
            }),
            { numRuns: 200 },
        )
    })
})

describe('undo is a shorter replay', () => {
    it('is the replay of the log without its last action', () => {
        const session = [train, feed, { type: 'advance_month' } as const].reduce(
            (farm, action) => dispatch(farm, action),
            startSession(7, FIXTURE_KEYWORD, content),
        )
        const back = undo(session)
        expect(back.actions).toEqual(session.actions.slice(0, -1))
        expect(back.state).toEqual(replay(7, FIXTURE_KEYWORD, back.actions, content))
    })

    it('returns the input session by reference on an empty log', () => {
        const start = startSession(1, FIXTURE_KEYWORD, content)
        expect(undo(start)).toBe(start)
    })

    it('returns to the starting state after undoing every dispatch', () => {
        fc.assert(
            fc.property(seedArbitrary, keywordArbitrary, actionSequenceArbitrary(content), (seed, keyword, log) => {
                const start = startSession(seed, keyword, content)
                let session = start
                for (const action of log) {
                    session = dispatch(session, action)
                }
                while (session.actions.length > 0) {
                    session = undo(session)
                }
                expect(session.state).toEqual(start.state)
                expect(session.actions).toEqual([])
            }),
            { numRuns: 100 },
        )
    })
})

describe('the state is always the replay', () => {
    it('holds after every dispatch and every undo', () => {
        fc.assert(
            fc.property(
                seedArbitrary,
                keywordArbitrary,
                fc.array(fc.oneof(actionArbitrary(content), fc.constant('undo' as const)), { maxLength: 120 }),
                (seed, keyword, steps) => {
                    let session = startSession(seed, keyword, content)
                    for (const step of steps) {
                        session = step === 'undo' ? undo(session) : dispatch(session, step)
                        expect(session.state).toEqual(replay(seed, keyword, session.actions, content))
                    }
                },
            ),
            { numRuns: 200 },
        )
    })

    it('reviews an earlier month as a shorter replay, and writes nothing', () => {
        const start = startSession(3, FIXTURE_KEYWORD, content)
        let session = start
        for (const action of [train, feed, { type: 'advance_month' } as const, { type: 'rest' } as const]) {
            session = dispatch(session, action)
        }
        for (let count = 0; count <= session.actions.length; count += 1) {
            expect(stateAt(session, count)).toEqual(
                replay(3, FIXTURE_KEYWORD, session.actions.slice(0, count), content),
            )
        }
        expect(stateAt(session, -5)).toEqual(start.state)
        expect(session.actions).toHaveLength(4)
    })
})
