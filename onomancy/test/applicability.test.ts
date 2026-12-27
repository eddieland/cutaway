import * as fc from 'fast-check'
/**
 * Applicability, explained.
 *
 * `applicability` is the predicate `reduce` already consulted, with the
 * clause that refused named. So the first two tests here are the ones that
 * say the refactor moved nothing: the boolean is the explanation's `.ok`, and
 * `reduce` is the identity on exactly the refusals. Everything after them is
 * about the reason itself -- that it is the *first* failing clause, and that
 * every member of the closed set is reachable.
 */
import { describe, expect, it } from 'vitest'

import type { Action, InapplicableReason, State } from '@sim/index'
import { applicability, isApplicable, reduce, replay } from '@sim/index'

import {
    actionArbitrary,
    actionSequenceArbitrary,
    deadFarmArbitrary,
    keywordArbitrary,
    seedArbitrary,
} from './arbitraries.ts'
import { content, firstDrill, firstFood, freshState, tuning, withCreature, withFarm } from './helpers.ts'

/**
 * A state some action log actually reaches, drawn the way the reducer would
 * meet one: replay a random sequence from a random keyword and seed. Dead
 * farms are drawn separately because a random sequence never reaches one --
 * a creature needs hundreds of actions to die.
 */
const reachableStateArbitrary: fc.Arbitrary<State> = fc.oneof(
    { weight: 4, arbitrary: fc.constant(freshState()) },
    {
        weight: 12,
        arbitrary: fc
            .tuple(seedArbitrary, keywordArbitrary, actionSequenceArbitrary(content))
            .map(([seed, keyword, actions]) => replay(seed, keyword, actions, content)),
    },
    { weight: 4, arbitrary: deadFarmArbitrary(content) },
)

/** The reason, or null when the action applies. Flattens the union for a diff. */
function reasonOf(state: State, action: Action): InapplicableReason | null {
    const verdict = applicability(state, action, content)
    return verdict.ok ? null : verdict.reason
}

describe('applicability', () => {
    it('is the boolean, and the boolean is nothing else', () => {
        fc.assert(
            fc.property(reachableStateArbitrary, actionArbitrary(content), (state, action) => {
                const verdict = applicability(state, action, content)
                expect(isApplicable(state, action, content)).toBe(verdict.ok)
            }),
            { numRuns: 1000 },
        )
    })

    it('marks exactly the actions `reduce` treats as the identity', () => {
        fc.assert(
            fc.property(reachableStateArbitrary, actionArbitrary(content), (state, action) => {
                const verdict = applicability(state, action, content)
                // Identity is by reference: that is the sim's own definition of
                // "did not apply", and the reason `dispatch` can append on `!==`.
                expect(reduce(state, action, content) === state).toBe(!verdict.ok)
            }),
            { numRuns: 1000 },
        )
    })

    it('names a reason from the closed set, and only when it refuses', () => {
        const reasons: readonly InapplicableReason[] = [
            'dead',
            'alive',
            'regimen_spent',
            'already_fed',
            'no_moment',
            'already_answered',
            'unknown_drill',
            'unknown_pastime',
            'not_open_yet',
            'unknown_food',
            'unknown_tournament',
            'wrong_month',
            'rank_too_low',
            'cannot_pay',
            'roster_full',
            'bad_replace',
            'no_breeds',
        ]
        fc.assert(
            fc.property(reachableStateArbitrary, actionArbitrary(content), (state, action) => {
                const verdict = applicability(state, action, content)
                if (verdict.ok) {
                    expect(Object.hasOwn(verdict, 'reason')).toBe(false)
                    return
                }
                expect(reasons).toContain(verdict.reason)
            }),
            { numRuns: 500 },
        )
    })
})

describe('the first failing clause is the reason', () => {
    /** The rank D meet: month 2 of the year, and a fee. */
    const coppice = content.tournaments.find((meet) => meet.id === 'coppice-circuit')
    if (coppice === undefined) {
        throw new Error('test fixture: content has no coppice-circuit')
    }

    const enter: Action = { type: 'enter_tournament', tournament: coppice.id, stance: 'strike' }

    it('says wrong_month before it says rank_too_low, and cannot_pay last', () => {
        const broke = withFarm(freshState(), { money: 0 })
        // Month 0, rank E, no money: three things are wrong and the calendar is
        // the first of them.
        expect(broke.month).not.toBe(coppice.monthOfYear)
        expect(reasonOf(broke, enter)).toBe('wrong_month')

        const onTheDay = { ...broke, month: coppice.monthOfYear }
        expect(reasonOf(onTheDay, enter)).toBe('rank_too_low')

        // Climbed far enough, still broke.
        const ranked = withCreature(onTheDay, { rank: coppice.rank })
        expect(reasonOf(ranked, enter)).toBe('cannot_pay')
        expect(reasonOf(withFarm(ranked, { money: coppice.entryFee }), enter)).toBeNull()
    })

    it('says regimen_spent before it looks at the calendar at all', () => {
        const paid = withFarm(withCreature(freshState(), { rank: coppice.rank }), { money: coppice.entryFee })
        const onTheDay = { ...paid, month: coppice.monthOfYear }
        expect(reasonOf(onTheDay, enter)).toBeNull()

        const spent = { ...onTheDay, ledger: { ...onTheDay.ledger, regimen: 'rest' as const } }
        expect(reasonOf(spent, enter)).toBe('regimen_spent')
    })
})

describe('death explains everything', () => {
    const dead = withCreature(freshState(), { lifespan: 0 })

    it('refuses every action but a succession with `dead`, whatever else is true', () => {
        const actions: readonly Action[] = [
            { type: 'train', drill: firstDrill.id, intensity: 'normal' },
            { type: 'train', drill: 'no-such-drill', intensity: 'normal' },
            { type: 'rest' },
            { type: 'feed', food: firstFood.id },
            { type: 'feed', food: 'no-such-food' },
            { type: 'enter_tournament', tournament: 'no-such-meet', stance: 'strike' },
            { type: 'advance_month' },
        ]
        // A spent regimen, a spent feed slot, and unknown ids are all true at
        // once here. None of them is the reason.
        const busy = { ...dead, ledger: { regimen: 'train' as const, fed: true, tournament: null, moment: null } }
        for (const action of actions) {
            expect({ action, reason: reasonOf(busy, action) }).toEqual({ action, reason: 'dead' })
        }
    })

    it('refuses a succession on a living creature with `alive`', () => {
        expect(reasonOf(freshState(), { type: 'succeed', legacy: 'none', keyword: 'x' })).toBe('alive')
    })
})

describe('the succession clauses', () => {
    const dead = withCreature(freshState(), { lifespan: 0 })
    const coach = { breed: 'loam-strider', stats: { ...dead.creature.stats } }

    it('refuses a full roster with roster_full and names the slot to free', () => {
        const full = withFarm(dead, { coaches: Array.from({ length: tuning.coach.slots }, () => coach) })
        expect(reasonOf(full, { type: 'succeed', legacy: 'coach', keyword: 'x' })).toBe('roster_full')
        expect(reasonOf(full, { type: 'succeed', legacy: 'coach', keyword: 'x', replace: 0 })).toBeNull()
    })

    it('refuses a replacement that names no seated coach, or no roster at all', () => {
        expect(reasonOf(dead, { type: 'succeed', legacy: 'coach', keyword: 'x', replace: 0 })).toBe('bad_replace')
        expect(reasonOf(dead, { type: 'succeed', legacy: 'offspring', keyword: 'x', replace: 0 })).toBe('bad_replace')
    })

    it('refuses every succession when content has nothing for the shrine to read', () => {
        const empty = { ...content, breeds: [] }
        const verdict = applicability(dead, { type: 'succeed', legacy: 'none', keyword: 'x' }, empty)
        expect(verdict).toEqual({ ok: false, reason: 'no_breeds' })
    })
})

describe('the everyday refusals', () => {
    const state = freshState()

    it('spends the regimen once and the feed slot once', () => {
        const trained = reduce(state, { type: 'train', drill: firstDrill.id, intensity: 'light' }, content)
        expect(reasonOf(trained, { type: 'train', drill: firstDrill.id, intensity: 'light' })).toBe('regimen_spent')
        expect(reasonOf(trained, { type: 'rest' })).toBe('regimen_spent')

        const fed = reduce(state, { type: 'feed', food: firstFood.id }, content)
        expect(reasonOf(fed, { type: 'feed', food: firstFood.id })).toBe('already_fed')
        // A spent feed slot says nothing about the regimen.
        expect(reasonOf(fed, { type: 'rest' })).toBeNull()
    })

    it('names the collection an unknown id was looked for in', () => {
        expect(reasonOf(state, { type: 'train', drill: 'nope', intensity: 'normal' })).toBe('unknown_drill')
        expect(reasonOf(state, { type: 'feed', food: 'nope' })).toBe('unknown_food')
        expect(reasonOf(state, { type: 'enter_tournament', tournament: 'nope', stance: 'ward' })).toBe(
            'unknown_tournament',
        )
    })
})
