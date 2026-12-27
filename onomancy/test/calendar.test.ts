import * as fc from 'fast-check'
/**
 * The calendar ahead.
 *
 * `calendar` is `canEnter`'s month check turned from a yes-or-no into a
 * distance, so the property that matters is that the two never disagree: a
 * meet is `monthsUntil` 0 exactly when entering it is not refused for being
 * the wrong month. The scenarios pin the wrap and the order.
 */
import { describe, expect, it } from 'vitest'

import type { State } from '@sim/index'
import { applicability, calendar, replay, TECHNIQUE_CLASSES } from '@sim/index'

import { actionSequenceArbitrary, keywordArbitrary, seedArbitrary } from './arbitraries.ts'
import { content, freshState, tuning } from './helpers.ts'

const { monthsPerYear } = tuning.calendar

const stateArbitrary: fc.Arbitrary<State> = fc.oneof(
    fc
        .tuple(seedArbitrary, keywordArbitrary, actionSequenceArbitrary(content))
        .map(([seed, keyword, actions]) => replay(seed, keyword, actions, content)),
    // Reached states cluster in the first years; this walks the whole wheel.
    fc.integer({ min: 0, max: 400 }).map((month) => ({ ...freshState(), month })),
)

/** Whether entering `id` in every stance is refused for the calendar. */
function refusedForMonth(state: State, id: string): boolean {
    return TECHNIQUE_CLASSES.every((stance) => {
        const verdict = applicability(state, { type: 'enter_tournament', tournament: id, stance }, content)
        return !verdict.ok && verdict.reason === 'wrong_month'
    })
}

describe('the calendar agrees with entry', () => {
    it('never lets a meet 0 months off be refused for the month', () => {
        fc.assert(
            fc.property(stateArbitrary, (state) => {
                for (const entry of calendar(state, content)) {
                    if (entry.monthsUntil !== 0) {
                        continue
                    }
                    expect({ id: entry.tournament.id, refused: refusedForMonth(state, entry.tournament.id) }).toEqual({
                        id: entry.tournament.id,
                        refused: false,
                    })
                }
            }),
            { numRuns: 500 },
        )
    })

    it('refuses every other meet for the month, once the earlier clauses pass', () => {
        fc.assert(
            fc.property(stateArbitrary, (state) => {
                // The month clause only gets to speak when the regimen is still
                // free: a spent month refuses every entry before the calendar is
                // consulted, which is `applicability`'s order and not a disagreement.
                const free = { ...state, ledger: { ...state.ledger, regimen: 'none' as const } }
                for (const entry of calendar(free, content)) {
                    if (entry.monthsUntil === 0) {
                        continue
                    }
                    expect({ id: entry.tournament.id, refused: refusedForMonth(free, entry.tournament.id) }).toEqual({
                        id: entry.tournament.id,
                        refused: true,
                    })
                }
            }),
            { numRuns: 500 },
        )
    })

    it('lists every meet in content exactly once, inside one year', () => {
        fc.assert(
            fc.property(stateArbitrary, (state) => {
                const listed = calendar(state, content)
                expect(listed).toHaveLength(content.tournaments.length)
                expect(new Set(listed.map((entry) => entry.tournament.id)).size).toBe(listed.length)
                for (const entry of listed) {
                    expect(entry.monthsUntil).toBeGreaterThanOrEqual(0)
                    expect(entry.monthsUntil).toBeLessThan(monthsPerYear)
                }
            }),
            { numRuns: 300 },
        )
    })

    it('is ordered soonest first, and in content order within a month', () => {
        fc.assert(
            fc.property(stateArbitrary, (state) => {
                const listed = calendar(state, content)
                const waits = listed.map((entry) => entry.monthsUntil)
                expect(waits).toEqual([...waits].toSorted((left, right) => left - right))

                const order = content.tournaments.map((meet) => meet.id)
                for (const wait of new Set(waits)) {
                    const sameMonth = listed
                        .filter((entry) => entry.monthsUntil === wait)
                        .map((entry) => order.indexOf(entry.tournament.id))
                    expect(sameMonth).toEqual([...sameMonth].toSorted((left, right) => left - right))
                }
            }),
            { numRuns: 200 },
        )
    })
})

/** The wait for `id` from a farm standing in `month`. */
function waitFrom(month: number, id: string): number | undefined {
    const state = { ...freshState(), month }
    return calendar(state, content).find((entry) => entry.tournament.id === id)?.monthsUntil
}

describe('the year wraps', () => {
    const onMonthZero = content.tournaments.find((meet) => meet.monthOfYear === 0)
    if (onMonthZero === undefined) {
        throw new Error('test fixture: no meet falls on month 0')
    }

    it('counts a month-0 meet as one month off from the last month of the year', () => {
        expect(waitFrom(monthsPerYear - 1, onMonthZero.id)).toBe(1)
    })

    it('counts it as 0 on the month itself, and as a full year the month after', () => {
        expect(waitFrom(0, onMonthZero.id)).toBe(0)
        expect(waitFrom(1, onMonthZero.id)).toBe(monthsPerYear - 1)
    })

    it('reads the same in every year the farm lives through', () => {
        for (const year of [0, 1, 5, 30]) {
            expect(waitFrom(year * monthsPerYear + 3, onMonthZero.id)).toBe(monthsPerYear - 3)
        }
    })
})
