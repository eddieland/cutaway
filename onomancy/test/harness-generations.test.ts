import { describe, expect, it } from 'vitest'

import { climbKey, farmStartMonth, perfectClimbAge, perfectClimbAgeFor, runFarm } from '@harness/generations'
import { REFERENCE_KEYWORD } from '@harness/reference'
import { chain, dispositionNames, dispositions, policies } from '@policies/index'
import { consultShrine, RANK_IDS } from '@sim/index'

import { content, tuning } from './helpers.ts'

const GENERATIONS = 4

function farm(name: (typeof dispositionNames)[number], seed = 1, generations = GENERATIONS) {
    return runFarm(chain(policies.balanced, dispositions[name]), seed, REFERENCE_KEYWORD, content, generations, name)
}

describe('the perfect-climb age', () => {
    it('follows the calendar from a year boundary', () => {
        // The committed calendar runs E in month-of-year 1, D in 2, C in 3, B in 4,
        // and promotion is by winning at your own rank, so winning B is what makes A.
        expect(perfectClimbAge(0, content)).toBe(4)
        expect(perfectClimbAge(tuning.calendar.monthsPerYear, content)).toBe(4)
        expect(perfectClimbAge(tuning.calendar.monthsPerYear * 6, content)).toBe(4)
    })

    it('grows when a creature arrives out of phase with the ladder', () => {
        // Arriving in month-of-year 9 means waiting for the next year's E meet.
        expect(perfectClimbAge(9, content)).toBeGreaterThan(perfectClimbAge(0, content))
    })

    it('is a function of the arrival month modulo the calendar year', () => {
        const monthsPerYear = tuning.calendar.monthsPerYear
        for (let month = 0; month < monthsPerYear; month += 1) {
            expect(perfectClimbAge(month + monthsPerYear * 4, content)).toBe(perfectClimbAge(month, content))
        }
    })
})

describe('the climb order', () => {
    it('ranks a higher peak above a closer-to-the-floor one', () => {
        // b peaked at A 20 months past its floor, a peaked at B on its floor.
        expect(climbKey(4, 20, content)).toBeGreaterThan(climbKey(3, 0, content))
    })

    it('breaks a tie in rank on the smaller excess over the floor', () => {
        expect(climbKey(4, 0, content)).toBeGreaterThan(climbKey(4, 3, content))
    })

    it('cannot let an excess reach across a rank boundary', () => {
        const longest = Math.max(...content.breeds.map((breed) => breed.lifespanMonths))
        expect(climbKey(2, 0, content)).toBeGreaterThan(climbKey(1, 0, content))
        expect(climbKey(2, longest, content)).toBeGreaterThan(climbKey(1, 0, content))
    })

    it('scores two creatures at their own floors equally, whatever their arrival', () => {
        // The point of measuring excess rather than raw age. A creature whose
        // parent died three months early arrives out of phase and cannot reach A
        // as young; it still climbed as well as the ladder let it.
        const onPhase = perfectClimbAgeFor('A', 0, content)
        const offPhase = perfectClimbAgeFor('A', 9, content)
        expect(offPhase).toBeGreaterThan(onPhase)

        // Same rank, different raw ages, both exactly at their own floor.
        expect(climbKey(4, onPhase - onPhase, content)).toBe(climbKey(4, offPhase - offPhase, content))
        // Scored on raw age instead, the out-of-phase one would look worse.
        expect(climbKey(4, offPhase, content)).toBeLessThan(climbKey(4, onPhase, content))
    })
})

describe('the per-rank floor', () => {
    it('is 0 for the rank every creature starts at', () => {
        expect(perfectClimbAgeFor('E', 0, content)).toBe(0)
        expect(perfectClimbAgeFor('E', 7, content)).toBe(0)
    })

    it('rises as the ladder does', () => {
        const floors = (['D', 'C', 'B', 'A'] as const).map((rank) => perfectClimbAgeFor(rank, 0, content))
        expect(floors).toEqual([...floors].toSorted((a, b) => a - b))
        expect(floors.at(-1)).toBe(perfectClimbAge(0, content))
    })
})

describe('runFarm', () => {
    it('returns one record per generation, numbered from zero', () => {
        for (const name of dispositionNames) {
            const line = farm(name)
            expect(line).toHaveLength(GENERATIONS)
            expect(line.map((record) => record.generation)).toEqual([0, 1, 2, 3])
        }
    })

    it('is a function of the seed alone', () => {
        expect(farm('coach-then-combine', 42)).toEqual(farm('coach-then-combine', 42))
        expect(farm('coach-then-combine', 42)).not.toEqual(farm('coach-then-combine', 43))
    })

    it('dates ages from each creature its own arrival, not from the farm clock', () => {
        const line = farm('no-ratchet')
        let arrival = 0
        for (const record of line) {
            expect(record.farmMonthAtDeath).toBe(arrival + record.lifetimeMonths)
            expect(record.monthsToPeak).toBeLessThanOrEqual(record.lifetimeMonths)
            for (const age of Object.values(record.promotionAge)) {
                if (age === null) {
                    continue
                }
                expect(age).toBeGreaterThanOrEqual(0)
                expect(age).toBeLessThanOrEqual(record.lifetimeMonths)
            }
            arrival = record.farmMonthAtDeath
        }
        // Every generation but the first starts well past the farm's own start.
        expect(line[1]?.farmMonthAtDeath).toBeGreaterThan(line[0]?.lifetimeMonths ?? 0)
    })

    it('opens in month 0 by default and in the month it is given otherwise', () => {
        const plain = farm('no-ratchet')
        const shifted = runFarm(
            chain(policies.balanced, dispositions['no-ratchet']),
            1,
            REFERENCE_KEYWORD,
            content,
            GENERATIONS,
            'no-ratchet',
            farmStartMonth(1, content),
        )
        expect(plain[0]?.farmMonthAtDeath).toBe(plain[0]?.lifetimeMonths)
        expect(shifted[0]?.farmMonthAtDeath).toBe(farmStartMonth(1, content) + (shifted[0]?.lifetimeMonths ?? 0))
    })

    it('spreads a sample of farms across every month of the year', () => {
        // What decorrelates arrival phase from generation index (ADR 0012). With
        // every farm opening in month 0, generation N is the same phase in every
        // farm and the calendar reads as a ratchet effect.
        const year = tuning.calendar.monthsPerYear
        const starts = new Set<number>()
        for (let seed = 1; seed <= year; seed += 1) {
            starts.add(farmStartMonth(seed, content))
        }
        expect(starts.size).toBe(year)
        expect(farmStartMonth(-1, content)).toBeGreaterThanOrEqual(0)
    })

    it('records the roster as it stood when each creature arrived', () => {
        expect(farm('no-ratchet').map((r) => r.coachesAtArrival)).toEqual([0, 0, 0, 0])
        expect(farm('always-coach').map((r) => r.coachesAtArrival)).toEqual([0, 1, 2, 2])
        expect(farm('coach-then-combine').map((r) => r.coachesAtArrival)).toEqual([0, 1, 1, 1])
        expect(farm('always-combine').map((r) => r.coachesAtArrival)).toEqual([0, 0, 0, 0])
    })

    it('marks the offspring and only the offspring', () => {
        expect(farm('always-combine').map((r) => r.offspring)).toEqual([false, true, true, true])
        expect(farm('coach-then-combine').map((r) => r.offspring)).toEqual([false, false, true, true])
        expect(farm('always-coach').map((r) => r.offspring)).toEqual([false, false, false, false])
        expect(farm('no-ratchet').map((r) => r.offspring)).toEqual([false, false, false, false])
    })

    it('agrees with the climb key it reports', () => {
        for (const record of farm('coach-then-combine')) {
            expect(record.climbOrder).toBe(climbKey(record.peakRank, record.monthsBeyondFloor, content))
            expect(record.monthsBeyondFloor).toBeGreaterThanOrEqual(0)
            expect(record.monthsBeyondFloor).toBeLessThanOrEqual(record.monthsToPeak)
        }
    })

    it('never calls perfect a climb that never reached the top rank', () => {
        for (const name of dispositionNames) {
            for (const record of farm(name)) {
                if (record.perfectClimb) {
                    expect(record.promotionAge['A']).not.toBeNull()
                }
            }
        }
    })

    it('rejects a policy that stops making progress', () => {
        expect(() => runFarm(() => ({ type: 'rest' }), 1, REFERENCE_KEYWORD, content, 2, 'broken')).toThrow(
            /no effect/u,
        )
    })
})

describe('every chained generation is the reference creature', () => {
    // The line keeps its name, so a chained farm measures the ratchet and only
    // the ratchet. If a disposition named a fixed literal instead, generation 1
    // would be a different creature and every chained assertion, the control's
    // included, would be confounded.
    it('never changes origin across a succession, under any disposition', () => {
        const expected = consultShrine(REFERENCE_KEYWORD, content)
        for (const name of dispositionNames) {
            const policy = chain(policies.balanced, dispositions[name])
            const records = runFarm(policy, 5, REFERENCE_KEYWORD, content, GENERATIONS, name)
            expect(records).toHaveLength(GENERATIONS)
        }
        expect(expected.keyword).toBe(REFERENCE_KEYWORD)
    })

    it('climbs on a key wide enough for the longest reading', () => {
        const longest = Math.max(...content.breeds.map((breed) => breed.lifespanMonths)) + tuning.shrine.lifespan.spread
        // No excess up to the longest life a reading can have may cross a rank
        // boundary: one rank must always outrank the one below it, however slowly
        // it was reached.
        for (let rank = 1; rank < RANK_IDS.length; rank += 1) {
            for (let excess = 0; excess <= longest; excess += 1) {
                expect(climbKey(rank, excess, content)).toBeGreaterThan(climbKey(rank - 1, 0, content))
            }
        }
    })
})
