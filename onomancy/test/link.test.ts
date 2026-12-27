import * as fc from 'fast-check'
/**
 * A link is a save in few letters.
 *
 * What comes out is what went in, or nothing. A text that was cut, mistyped, or
 * written under other content must never open as a farm that is not the one
 * that was sent.
 */
import { describe, expect, it } from 'vitest'

import type { TechniqueClass } from '@content/schema/index'
import { TECHNIQUE_CLASSES } from '@content/schema/index'
import { balanced } from '@policies/index'
import type { Session } from '@portal/index.ts'
import { dispatch, fromLink, moves, startSession, toLink, toSave, withCalls } from '@portal/index.ts'
import type { Action } from '@sim/index'

import { actionSequenceArbitrary, keywordArbitrary, seedArbitrary } from './arbitraries.ts'
import { content, FIXTURE_KEYWORD } from './helpers.ts'

function play(session: Session, log: readonly Action[]): Session {
    return log.reduce((farm, action) => dispatch(farm, action), session)
}

/** The balanced policy, until the creature dies. */
function live(session: Session): Session {
    let farm = session
    while (farm.state.creature.lifespan > 0) {
        farm = dispatch(farm, balanced(farm.state, content))
    }
    return farm
}

function entryOf(session: Session) {
    return moves(session.state, content).find((m) => m.action.type === 'enter_tournament' && m.applicability.ok)
}

function expectSame(session: Session): void {
    const back = fromLink(toLink(session), content)
    expect(back && toSave(back)).toEqual(toSave(session))
    expect(back?.state).toEqual(session.state)
}

const oneLife = live(startSession(3_012_345_678, FIXTURE_KEYWORD, content))

describe('the link round trip', () => {
    it('brings back the same log and the same state', () => {
        fc.assert(
            fc.property(seedArbitrary, keywordArbitrary, actionSequenceArbitrary(content), (seed, keyword, log) => {
                expectSame(play(startSession(seed, keyword, content), log))
            }),
        )
    })

    it('brings back every seed that a save can hold', () => {
        fc.assert(
            fc.property(fc.maxSafeInteger(), (seed) => {
                expectSame(startSession(seed, FIXTURE_KEYWORD, content))
            }),
        )
    })

    it('goes past a succession, with any word and each legacy', () => {
        fc.assert(
            fc.property(keywordArbitrary, actionSequenceArbitrary(content), (keyword, log) => {
                const dead = live(play(oneLife, [{ type: 'succeed', legacy: 'coach', keyword }]))
                for (const next of [
                    { type: 'succeed', legacy: 'offspring', keyword },
                    { type: 'succeed', legacy: 'none', keyword },
                    // The roster has a free seat, and the sim allows a replacement anyway.
                    { type: 'succeed', legacy: 'coach', keyword, replace: 0 },
                ] as const) {
                    const farm = play(dead, [next, ...log])
                    expect(farm.state.generation).toBe(2)
                    expectSame(farm)
                }
            }),
            { numRuns: 20 },
        )
    })

    it('keeps the calls of a meet, and an entry without them', () => {
        const stance = fc.constantFrom(...TECHNIQUE_CLASSES)
        const calls = fc.option(fc.array(fc.array(stance, { maxLength: 3 }), { maxLength: 4 }), { nil: undefined })
        let farm = startSession(5, FIXTURE_KEYWORD, content)
        while (entryOf(farm) === undefined) {
            farm = dispatch(farm, { type: 'advance_month' })
        }
        const entry = entryOf(farm)?.action
        fc.assert(
            fc.property(calls, (made: TechniqueClass[][] | undefined) => {
                if (entry?.type !== 'enter_tournament') {
                    throw new Error('no meet is open')
                }
                const entered = dispatch(farm, made === undefined ? entry : withCalls(entry, made))
                expect(entered).not.toBe(farm)
                expectSame(entered)
            }),
        )
    })
})

describe('the text of a link', () => {
    it('is letters and digits after its version', () => {
        expect(toLink(oneLife)).toMatch(/^1-[\da-z]+$/u)
    })

    it('is short enough to send: a whole life is under 500 characters', () => {
        expect(toLink(oneLife).length).toBeLessThan(500)
    })

    it('does not mind capitals', () => {
        expect(fromLink(toLink(oneLife).toUpperCase(), content)?.state).toEqual(oneLife.state)
    })
})

describe('a link that does not hold', () => {
    const text = toLink(oneLife)

    it('refuses a text that was cut', () => {
        fc.assert(
            fc.property(fc.integer({ min: 0, max: text.length - 1 }), (length) => {
                expect(fromLink(text.slice(0, length), content)).toBeNull()
            }),
        )
    })

    it('refuses a text with one other letter', () => {
        fc.assert(
            fc.property(
                fc.integer({ min: 2, max: text.length - 1 }),
                fc.integer({ min: 0, max: 35 }).map((digit) => digit.toString(36)),
                (at, letter) => {
                    fc.pre(text[at] !== letter)
                    expect(fromLink(text.slice(0, at) + letter + text.slice(at + 1), content)).toBeNull()
                },
            ),
        )
    })

    it('refuses any other text, and never throws', () => {
        const noise = fc.oneof(fc.string(), fc.stringMatching(/^1-[\da-z]{1,400}$/u), fc.constantFrom('', '1-', '1-0'))
        fc.assert(
            fc.property(noise, (other) => {
                expect(fromLink(other, content)).toBeNull()
            }),
        )
    })

    it('refuses a version that it does not know', () => {
        expect(fromLink(text.replace(/^1/u, '2'), content)).toBeNull()
    })

    it('refuses a farm that comes out otherwise under changed tuning', () => {
        const { tuning } = content
        const changed = {
            ...content,
            tuning: { ...tuning, money: { ...tuning.money, initial: tuning.money.initial + 1 } },
        }
        expect(fromLink(text, changed)).toBeNull()
    })
})
