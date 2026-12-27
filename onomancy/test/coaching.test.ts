import { describe, expect, it } from 'vitest'

import { STAT_IDS } from '@content/schema/index'
import type { Action, Coach } from '@sim/index'
import { coachBonus, contribution, contributionTotal, learnTechniques, reduce } from '@sim/index'
import { idiv } from '@sim/math'
import { nextInt } from '@sim/rng'
import { withCoach } from '@sim/systems/coaching'

import {
    content,
    defaultBreed,
    evenState,
    firstDrill,
    flatCoach,
    flatStats,
    freshState,
    technique,
    tuning,
    withCreature,
    withFarm,
} from './helpers.ts'

const train: Action = { type: 'train', drill: firstDrill.id, intensity: 'normal' }

/** The stat value at which one coach's contribution is exactly at its cap. */
const AT_PER_STAT_CAP = idiv(tuning.coach.perStatCap * tuning.scale, tuning.coach.perPoint)

describe('a coach is worth its stats', () => {
    it('contributes perPoint per point, in scale units', () => {
        const small = flatCoach(1)
        for (const stat of STAT_IDS) {
            expect(contribution(small, tuning)[stat]).toBe(idiv(tuning.coach.perPoint, tuning.scale))
        }
    })

    it('caps one coach at perStatCap', () => {
        const huge = flatCoach(tuning.stats.cap)
        for (const stat of STAT_IDS) {
            expect(contribution(huge, tuning)[stat]).toBe(tuning.coach.perStatCap)
        }
    })

    it('has a profile: a might-heavy retiree is a might coach', () => {
        const lopsided: Coach = {
            breed: defaultBreed.id,
            stats: { ...flatStats(1), might: AT_PER_STAT_CAP },
        }
        const per = contribution(lopsided, tuning)
        expect(per.might).toBeGreaterThan(per.guard)
        expect(contributionTotal(lopsided, tuning)).toBe(STAT_IDS.reduce((total, stat) => total + per[stat], 0))
    })
})

describe('the roster bonus', () => {
    it('is all zeros for an empty roster', () => {
        for (const stat of STAT_IDS) {
            expect(coachBonus([], tuning)[stat]).toBe(0)
        }
    })

    it('sums the seated coaches', () => {
        const one = flatCoach(1)
        const bonus = coachBonus([one, one], tuning)
        for (const stat of STAT_IDS) {
            expect(bonus[stat]).toBe(2 * contribution(one, tuning)[stat])
        }
    })

    it('caps the whole roster at totalCap', () => {
        const huge = flatCoach(tuning.stats.cap)
        const bonus = coachBonus([huge, huge], tuning)
        for (const stat of STAT_IDS) {
            expect(bonus[stat]).toBe(tuning.coach.totalCap)
        }
    })
})

describe('seating a coach', () => {
    const first = flatCoach(10)
    const second = flatCoach(20)
    const third = flatCoach(30)

    it('appends while a slot is free', () => {
        expect(withCoach([], first, undefined, tuning)).toEqual([first])
        expect(withCoach([first], second, undefined, tuning)).toEqual([first, second])
    })

    it('refuses to append past the slot count', () => {
        const full = withCoach([first], second, undefined, tuning)
        expect(full).toHaveLength(tuning.coach.slots)
        expect(withCoach(full, third, undefined, tuning)).toBe(full)
    })

    it('overwrites the named index and leaves the rest alone', () => {
        const full = [first, second]
        expect(withCoach(full, third, 0, tuning)).toEqual([third, second])
        expect(withCoach(full, third, 1, tuning)).toEqual([first, third])
    })

    it('returns the roster untouched for an index it does not have', () => {
        const full = [first, second]
        expect(withCoach(full, third, 2, tuning)).toBe(full)
        expect(withCoach(full, third, -1, tuning)).toBe(full)
    })
})

/**
 * The highest starting stat at which an uncoached month of `drill` still
 * lands under `threshold`. Derived rather than pinned so a training or a
 * coach tuning change moves the fixture rather than breaking the claim it
 * exists to make.
 */
/** Of the breed that can learn `ram`, whatever the reference keyword reads to. */
const origin = { ...freshState(7).creature.origin, breed: technique('ram').breeds[0] ?? '' }

function startShortOf(threshold: number, drill: string): number {
    const haul: Action = { type: 'train', drill, intensity: 'normal' }
    for (let start = threshold - 1; start > 0; start -= 1) {
        const trained = reduce(withCreature(freshState(7), { origin, stats: flatStats(start) }), haul, content)
        if (trained.creature.stats.might < threshold) {
            return start
        }
    }
    throw new Error(`test fixture: no start under ${String(threshold)} leaves a bare month short`)
}

describe('coaches raise training gains', () => {
    it('leaves the formula bit-identical on every drill and intensity with an empty roster', () => {
        const denominator = tuning.scale * tuning.scale * tuning.scale * tuning.scale

        for (const drill of content.drills) {
            for (const intensity of ['light', 'normal', 'hard'] as const) {
                const before = evenState(7)
                const [jitter] = nextInt(
                    before.rng,
                    tuning.scale - tuning.training.jitter,
                    tuning.scale + tuning.training.jitter,
                )
                const after = reduce(before, { type: 'train', drill: drill.id, intensity }, content)

                for (const stat of STAT_IDS) {
                    const numerator =
                        drill.gains[stat] *
                        tuning.intensity[intensity].gain *
                        before.creature.origin.affinity[stat] *
                        tuning.scale *
                        jitter
                    const expected =
                        before.creature.stats[stat] + (drill.gains[stat] === 0 ? 0 : idiv(numerator, denominator))
                    expect(after.creature.stats[stat]).toBe(expected)
                }
            }
        }
    })

    it('raises the gain on the drilled stats and nothing else', () => {
        const bare = freshState(7)
        const coached = withFarm(freshState(7), { coaches: [flatCoach(AT_PER_STAT_CAP)] })

        const bareAfter = reduce(bare, train, content)
        const coachedAfter = reduce(coached, train, content)

        for (const stat of STAT_IDS) {
            const bareGain = bareAfter.creature.stats[stat] - bare.creature.stats[stat]
            const coachedGain = coachedAfter.creature.stats[stat] - coached.creature.stats[stat]
            expect(coachedGain).toBeGreaterThanOrEqual(bareGain)
            if (firstDrill.gains[stat] === 0) {
                expect(coachedGain).toBe(0)
            }
        }
        expect(coachedAfter.creature.stats.might).toBeGreaterThan(bareAfter.creature.stats.might)
        expect(coachedAfter.rng).toEqual(bareAfter.rng)
    })

    it('is the specified double floor on the numerator', () => {
        const coaches = [flatCoach(AT_PER_STAT_CAP)]
        const before = withFarm(freshState(7), { coaches })
        const [jitter] = nextInt(
            before.rng,
            tuning.scale - tuning.training.jitter,
            tuning.scale + tuning.training.jitter,
        )
        const after = reduce(before, train, content)
        const denominator = tuning.scale * tuning.scale * tuning.scale * tuning.scale
        const bonus = coachBonus(coaches, tuning)

        for (const stat of STAT_IDS) {
            if (firstDrill.gains[stat] === 0) {
                continue
            }
            const numerator =
                firstDrill.gains[stat] *
                tuning.intensity.normal.gain *
                before.creature.origin.affinity[stat] *
                tuning.scale *
                jitter
            const coached = numerator + idiv(numerator, tuning.scale) * bonus[stat]
            expect(after.creature.stats[stat]).toBe(before.creature.stats[stat] + idiv(coached, denominator))
        }
    })

    it('is additive: two coaches beat one until the total cap binds', () => {
        const small = flatCoach(1)
        const one = reduce(withFarm(freshState(7), { coaches: [small] }), train, content)
        const two = reduce(withFarm(freshState(7), { coaches: [small, small] }), train, content)
        for (const stat of STAT_IDS) {
            expect(two.creature.stats[stat]).toBeGreaterThanOrEqual(one.creature.stats[stat])
        }
    })

    it('still holds the stat cap', () => {
        const nearCap = withFarm(withCreature(freshState(7), { stats: flatStats(tuning.stats.cap - 1) }), {
            coaches: [flatCoach(tuning.stats.cap), flatCoach(tuning.stats.cap)],
        })
        const after = reduce(nearCap, train, content)
        for (const stat of STAT_IDS) {
            expect(after.creature.stats[stat]).toBeLessThanOrEqual(tuning.stats.cap)
        }
    })

    it('stays out of the ring', () => {
        const meet = content.tournaments.find((tournament) => tournament.rank === 'E')
        if (meet === undefined) {
            throw new Error('content has no E meet')
        }

        const atMeet = { ...freshState(7), month: meet.monthOfYear }
        const coached = withFarm(atMeet, { coaches: [flatCoach(tuning.stats.cap), flatCoach(tuning.stats.cap)] })
        const enter: Action = { type: 'enter_tournament', tournament: meet.id, stance: 'strike' }

        const bare = reduce(atMeet, enter, content)
        const withRoster = reduce(coached, enter, content)

        expect(withRoster.ledger.tournament).toEqual(bare.ledger.tournament)
        expect(withRoster.rng).toEqual(bare.rng)
        expect(withRoster.money).toBe(bare.money)
        expect(withRoster.creature).toEqual(bare.creature)
    })

    it('teaches nothing: a roster is stats, and never a technique', () => {
        // Two farms whose creatures differ only in what the roster does to the
        // gain. Learning is judged on the post-gain stats and on nothing else, so
        // a coached creature learns exactly what an uncoached one at those stats
        // would -- and no coach's own moves ever appear in the list.
        const drill = 'stone-haul'
        const haul: Action = { type: 'train', drill, intensity: 'normal' }
        // Start one point short of what the bare gain needs to reach `ram`'s
        // threshold: the bare gain lands under it and the coached gain clears it,
        // so the crossing is the coach's doing.
        const start = startShortOf(technique('ram').requires.might, drill)
        const bare = withCreature(freshState(7), { origin, stats: flatStats(start) })
        const coached = withFarm(bare, { coaches: [flatCoach(tuning.stats.cap), flatCoach(tuning.stats.cap)] })

        const trainedBare = reduce(bare, haul, content)
        const trainedCoached = reduce(coached, haul, content)

        // The coach bought a bigger gain, and the bigger gain crossed a threshold
        // the bare one did not reach.
        expect(trainedBare.creature.stats.might).toBeLessThan(technique('ram').requires.might)
        expect(trainedCoached.creature.stats.might).toBeGreaterThanOrEqual(technique('ram').requires.might)
        expect(trainedBare.creature.techniques).not.toContain('ram')
        expect(trainedCoached.creature.techniques).toContain('ram')

        // But it learned it by having the stats, not by having the coach: the
        // list is exactly what learning says at its own post-gain stats.
        expect(trainedCoached.creature.techniques).toEqual(learnTechniques(trainedCoached.creature, drill, content))
        expect(trainedBare.creature.techniques).toEqual(learnTechniques(trainedBare.creature, drill, content))

        // And nothing arrived from the roster: every id it knows is either innate
        // or taught by the drill it actually trained.
        for (const id of trainedCoached.creature.techniques) {
            const known = content.techniques.find((candidate) => candidate.id === id)
            expect(known?.drill ?? drill).toBe(drill)
        }
    })
})
