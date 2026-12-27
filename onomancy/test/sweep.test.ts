/**
 * The sweep's samples and statistics, on synthetic input.
 *
 * The sweep itself is expensive and its answer is a balance finding, not a
 * test result. What is testable here is everything underneath it: that the
 * samples are what they say they are, that each statistic computes what it
 * claims, and that the four assertions fail on exactly the populations they
 * are there to catch -- a biased hash, a clustered short sample, a dead
 * keyword, a dead corner, a population with one ceiling, and one with one
 * best drill.
 */
import { describe, expect, it } from 'vitest'

import { TECHNIQUE_CLASSES } from '@content/schema/index'
import {
    ceilingSpreadAssertions,
    contrarianShareAssertions,
    floorShareAssertions,
    uniformityAssertions,
} from '@harness/assertions'
import type { PolicyRuns } from '@harness/sweep'
import {
    accessState,
    bestOrFirst,
    breedCounts,
    centreOrigin,
    chiSquareMilli,
    classOfStanceName,
    cornerOrigin,
    decidedBest,
    floorShare,
    focusNames,
    hashSample,
    noiseFloor,
    originSummary,
    pairShare,
    playBlock,
    runAccessCells,
    shortSample,
    stanceNames,
    sweepPolicyNames,
    sweepSample,
    neighbours,
} from '@harness/sweep'
import {
    SHRINE_CONTRARIAN_SHARE,
    SHRINE_FLOOR_SHARE,
    SHRINE_SPREAD_SHARE,
    chiSquareCriticalMilli,
    ACCESS_NEIGHBOURS,
} from '@harness/targets'
import { consultShrine, innateTechniques, rankIndex } from '@sim/index'

import { content } from './helpers.ts'

/** A synthetic run set: the same value on every axis, `count` times. */
function flatRuns(
    peakRank: number,
    climbOrder: number,
    statTotal: number,
    count = 40,
    known = 1,
    learned = 0,
    roundWins = climbOrder,
): PolicyRuns {
    return {
        peakRank: Array.from({ length: count }, () => peakRank),
        climbOrder: Array.from({ length: count }, () => climbOrder),
        finalStatTotal: Array.from({ length: count }, () => statTotal),
        techniquesKnown: Array.from({ length: count }, () => known),
        learnedAny: Array.from({ length: count }, () => learned),
        roundWins: Array.from({ length: count }, () => roundWins),
        roundsFought: Array.from({ length: count }, () => 1),
    }
}

describe('the three samples', () => {
    it('draws distinct sweep keywords a player could type', () => {
        const sample = sweepSample(1, 100)
        expect(sample).toHaveLength(100)
        expect(new Set(sample).size).toBe(100)
        for (const keyword of sample) {
            expect(keyword.length).toBeGreaterThanOrEqual(1)
            expect(keyword.length).toBeLessThanOrEqual(12)
            expect(keyword).toMatch(/^[a-z ]+$/u)
        }
    })

    it('is a function of the seed alone', () => {
        expect(sweepSample(1, 20)).toEqual(sweepSample(1, 20))
        expect(sweepSample(1, 20)).not.toEqual(sweepSample(2, 20))
        expect(hashSample(1, 50)).toEqual(hashSample(1, 50))
    })

    // The astral code point is the one that would catch a digest reading UTF-16
    // code units instead of code points, so the sample has to contain one.
    it('exercises the code-point path in the hash sample', () => {
        const sample = hashSample(1, 5000)
        const astral = sample.some((keyword) =>
            [...keyword].some((character) => (character.codePointAt(0) ?? 0) > 0xffff),
        )
        expect(astral).toBe(true)
    })

    it('enumerates every one- and two-letter keyword, and no others', () => {
        const sample = shortSample()
        expect(sample).toHaveLength(702)
        expect(new Set(sample).size).toBe(702)
        expect(sample.filter((keyword) => keyword.length === 1)).toHaveLength(26)
        expect(sample.filter((keyword) => keyword.length === 2)).toHaveLength(676)
    })

    it('runs three cadences, one focus per drill, and one stance per class', () => {
        const names = sweepPolicyNames(content)
        expect(names).toHaveLength(3 + content.drills.length + TECHNIQUE_CLASSES.length)
        expect(names.slice(0, 3)).toEqual(['balanced', 'train-heavy', 'rest-heavy'])
        expect(focusNames(content)).toEqual(content.drills.map((drill) => `focus:${drill.id}`))
        // Report order: cadences, then drills in content order, then classes in
        // canonical order.
        expect(names.slice(3, 3 + content.drills.length)).toEqual([...focusNames(content)])
        expect(names.slice(3 + content.drills.length)).toEqual([...stanceNames()])
    })
})

describe('the corners', () => {
    it("reads the weakest and strongest creature a breed's bands allow", () => {
        const { shrine } = content.tuning
        for (const [index, breed] of content.breeds.entries()) {
            const floor = cornerOrigin(index, breed.id, false, content)
            const ceiling = cornerOrigin(index, breed.id, true, content)

            expect(floor.breed).toBe(breed.id)
            expect(ceiling.breed).toBe(breed.id)
            expect(floor.lifespanMonths).toBe(breed.lifespanMonths - shrine.lifespan.spread)
            expect(ceiling.lifespanMonths).toBe(breed.lifespanMonths + shrine.lifespan.spread)

            for (const stat of ['might', 'guard', 'pace', 'wit', 'grit', 'poise'] as const) {
                expect(floor.base[stat]).toBe(breed.baseStats[stat] - shrine.base.spread)
                expect(ceiling.base[stat]).toBe(breed.baseStats[stat] + shrine.base.spread)
                expect(floor.affinity[stat]).toBe(breed.affinity[stat] - shrine.affinity.spread)
                expect(ceiling.affinity[stat]).toBe(breed.affinity[stat] + shrine.affinity.spread)
            }
        }
    })

    it('summarises an origin as the three totals the snapshot carries', () => {
        const origin = consultShrine('reference', content)
        const summary = originSummary(origin)
        expect(summary.lifespanMonths).toBe(origin.lifespanMonths)
        expect(summary.baseTotal).toBe(Object.values(origin.base).reduce((total, value) => total + value, 0))
        expect(summary.affinityTotal).toBe(Object.values(origin.affinity).reduce((total, value) => total + value, 0))
    })
})

describe('the centre reading', () => {
    // The midpoint lane cancels the offset on every axis for any spread, so a
    // centre reading is the breed itself -- which is what lets the access
    // experiment hold the stats still while it swaps the technique list.
    it('is the breed, whatever the bands are', () => {
        for (const [index, breed] of content.breeds.entries()) {
            const centre = centreOrigin(index, breed.id, content)
            expect(centre.breed).toBe(breed.id)
            expect(centre.base).toEqual({ ...breed.baseStats })
            expect(centre.affinity).toEqual({ ...breed.affinity })
            expect(centre.lifespanMonths).toBe(breed.lifespanMonths)
        }
    })

    it('is the breed under wider bands too', () => {
        const wide = {
            ...content,
            tuning: {
                ...content.tuning,
                shrine: {
                    base: { spread: 5 },
                    affinity: { spread: 150 },
                    lifespan: { spread: 7 },
                    temper: { spread: 40 },
                },
            },
        }
        for (const [index, breed] of content.breeds.entries()) {
            const centre = centreOrigin(index, breed.id, wide)
            expect(centre.base).toEqual({ ...breed.baseStats })
            expect(centre.lifespanMonths).toBe(breed.lifespanMonths)
        }
    })
})

describe('the access experiment', () => {
    it('swaps the technique list and nothing a stat block decides', () => {
        for (const [index, statsBreed] of content.breeds.entries()) {
            const own = accessState(index, statsBreed.id, statsBreed.id, 1, content)
            for (const accessBreed of content.breeds) {
                const swapped = accessState(index, statsBreed.id, accessBreed.id, 1, content)

                // b's numbers.
                expect(swapped.creature.stats).toEqual({ ...statsBreed.baseStats })
                expect(swapped.creature.origin.affinity).toEqual({ ...statsBreed.affinity })
                expect(swapped.creature.lifespan).toBe(statsBreed.lifespanMonths)
                // a's access.
                expect(swapped.creature.origin.breed).toBe(accessBreed.id)
                expect(swapped.creature.techniques).toEqual(innateTechniques(accessBreed.id, content))

                // And nothing else moved: only the breed, the weight it decides, and
                // the list it decides differ between the cell and its control.
                expect({ ...swapped.creature, origin: null, weight: 0, techniques: [] }).toEqual({
                    ...own.creature,
                    origin: null,
                    weight: 0,
                    techniques: [],
                })
            }
        }
    })

    it('covers each breed and its neighbours, on the same seeds, under every stance', () => {
        const cells = runAccessCells(1, 3, content)
        const breeds = content.breeds.map((breed) => breed.id)
        expect(cells.map((cell) => `${cell.stats}|${cell.access}`)).toEqual(
            breeds.flatMap((stats, i) => neighbours(i, content).map((access) => `${stats}|${access.id}`)),
        )

        for (const [i, breed] of content.breeds.entries()) {
            expect(neighbours(i, content)).toContain(breed)
            expect(neighbours(i, content)).toHaveLength(Math.min(breeds.length, ACCESS_NEIGHBOURS + 1))
        }

        for (const cell of cells) {
            expect(Object.keys(cell.byPolicy)).toEqual([...stanceNames()])
            for (const runs of Object.values(cell.byPolicy)) {
                expect(runs.climbOrder).toHaveLength(3)
                expect(runs.techniquesKnown).toHaveLength(3)
            }
        }

        // Paired seeds: the same call twice is the same numbers, so every
        // comparison between two cells isolates the cell and nothing else.
        expect(runAccessCells(1, 3, content)).toEqual(cells)
    }, 60_000)

    it('scores a cell under its decided stance, or the first in the tie-broken order', () => {
        const names = stanceNames()
        const [strike, feint, ward] = names
        if (strike === undefined || feint === undefined || ward === undefined) {
            throw new Error('test fixture: three stance policies')
        }

        const decided = {
            [strike]: flatRuns(4, 900, 600),
            [feint]: flatRuns(2, 300, 400),
            [ward]: flatRuns(2, 300, 400),
        }
        expect(bestOrFirst(decided, names, 'roundWins')).toEqual({ name: strike, decided: true })

        const tied = {
            [strike]: flatRuns(3, 500, 500),
            [feint]: flatRuns(3, 500, 500),
            [ward]: flatRuns(3, 500, 500),
        }
        // Nothing is decided, but the cell still has to be scored under
        // something, and the tie-broken order is canonical class order.
        expect(bestOrFirst(tied, names, 'roundWins')).toEqual({ name: strike, decided: false })
    })

    it('names the class a stance policy belongs to', () => {
        expect(stanceNames()).toEqual(['stance:strike', 'stance:feint', 'stance:ward'])
        expect(classOfStanceName('stance:ward')).toBe('ward')
        expect(classOfStanceName('focus:stone-haul')).toBeNull()
    })
})

describe('the statistics', () => {
    it('counts breeds in content order', () => {
        const first = content.breeds[0]?.id ?? ''
        const second = content.breeds[1]?.id ?? ''
        expect(breedCounts([first, second, first], content)).toEqual([2, 1, ...content.breeds.slice(2).map(() => 0)])
    })

    it('is zero on a perfectly even sample and grows with the bias', () => {
        expect(chiSquareMilli([100, 100, 100], 300)).toBe(0)
        expect(chiSquareMilli([120, 90, 90], 300)).toBeGreaterThan(0)
        expect(chiSquareMilli([200, 50, 50], 300)).toBeGreaterThan(chiSquareMilli([120, 90, 90], 300))
        expect(chiSquareMilli([], 0)).toBe(0)
    })

    it('reads the floor share off the peak ranks', () => {
        const floor = rankIndex('C')
        const half: PolicyRuns = {
            peakRank: [floor, floor, floor - 1, floor - 1],
            climbOrder: [0, 0, 0, 0],
            finalStatTotal: [0, 0, 0, 0],
            techniquesKnown: [1, 1, 1, 1],
            learnedAny: [0, 0, 0, 0],
            roundWins: [0, 0, 0, 0],
            roundsFought: [1, 1, 1, 1],
        }
        expect(floorShare(half)).toBe(500)
        expect(floorShare(flatRuns(floor + 1, 0, 0))).toBe(1000)
        expect(floorShare(flatRuns(0, 0, 0))).toBe(0)
    })

    it('counts the pairs that differ and the ones that do not', () => {
        const low = Array.from({ length: 40 }, (_value, index) => index)
        const high = low.map((value) => value + 1000)
        // Three identical distributions: no pair differs.
        expect(pairShare([low, [...low], [...low]])).toBe(0)
        // Three pairwise-separated distributions: every pair differs.
        expect(pairShare([low, high, high.map((value) => value + 1000)])).toBe(1000)
        // One of three pairs differs.
        expect(pairShare([low, [...low], high])).toBe(666)
        expect(pairShare([low])).toBe(0)
    })

    it("reads the noise floor off each keyword's own halves", () => {
        const steady = Array.from({ length: 40 }, () => 100)
        // Even indices low, odd indices high: this keyword's own halves disagree.
        const split = Array.from({ length: 40 }, (_value, index) => (index % 2 === 0 ? 0 : 1000))
        expect(noiseFloor([steady, [...steady]])).toBe(0)
        expect(noiseFloor([split])).toBe(1000)
        expect(noiseFloor([steady, split])).toBe(500)
    })
})

describe('the decided best', () => {
    const names = ['a', 'b', 'c']

    it('names the winner when it beats the runner-up at the effect size', () => {
        const runs = {
            a: flatRuns(4, 1000, 700),
            b: flatRuns(2, 100, 500),
            c: flatRuns(2, 90, 400),
        }
        expect(decidedBest(runs, names, 'climbOrder')).toBe('a')
    })

    it('decides nothing when the field is tied', () => {
        const runs = { a: flatRuns(3, 500, 600), b: flatRuns(3, 500, 600), c: flatRuns(3, 500, 600) }
        expect(decidedBest(runs, names, 'climbOrder')).toBeNull()
    })

    it('decides nothing when the margin is under the effect size', () => {
        // Half the seeds favour `a`, half favour `b`: Cliff's delta near zero.
        const runs = {
            a: {
                peakRank: [3, 3],
                climbOrder: [500, 400],
                finalStatTotal: [600, 600],
                techniquesKnown: [1, 1],
                learnedAny: [0, 0],
                roundWins: [0, 0],
                roundsFought: [1, 1],
            },
            b: {
                peakRank: [3, 3],
                climbOrder: [400, 500],
                finalStatTotal: [600, 600],
                techniquesKnown: [1, 1],
                learnedAny: [0, 0],
                roundWins: [0, 0],
                roundsFought: [1, 1],
            },
            c: flatRuns(1, 10, 100),
        }
        expect(decidedBest(runs, ['a', 'b'], 'climbOrder')).toBeNull()
    })

    // Ties on the climb order break on the final stat total, then on the order
    // the names were given -- but a tie on the *primary* measure is by
    // definition not decided, so the tie rule fixes which policy is reported as
    // best and the answer stays `null` either way.
    it('does not decide a climb-order tie, however the strengths fall', () => {
        const runs = {
            a: flatRuns(3, 500, 500),
            b: flatRuns(3, 500, 900),
            c: flatRuns(1, 10, 100),
        }
        expect(decidedBest(runs, names, 'climbOrder')).toBeNull()
    })

    it('is a function of the runs, not of the order the names arrive in', () => {
        const runs = {
            a: flatRuns(4, 1000, 700),
            b: flatRuns(2, 100, 500),
            c: flatRuns(2, 100, 500),
        }
        expect(decidedBest(runs, ['a', 'b', 'c'], 'climbOrder')).toBe('a')
        expect(decidedBest(runs, ['c', 'b', 'a'], 'climbOrder')).toBe('a')
        expect(decidedBest(runs, ['b', 'a', 'c'], 'climbOrder')).toBe('a')
    })

    it('has nothing to decide with fewer than two policies', () => {
        expect(decidedBest({ a: flatRuns(3, 500, 500) }, names, 'climbOrder')).toBeNull()
        expect(decidedBest({}, names, 'climbOrder')).toBeNull()
    })
})

describe('the play block', () => {
    const names = ['a', 'b', 'c']

    it('counts the decided bests and names the modal one', () => {
        const block = playBlock(['a', 'a', 'b', null], names)
        expect(block.decidedShare).toBe(750)
        expect(block.histogram).toEqual({ a: 2, b: 1, c: 0 })
        expect(block.modal).toBe('a')
        // One of four keywords disagrees with the crowd. The undecided one counts
        // in the denominator and never in the numerator.
        expect(block.contrarianShare).toBe(250)
    })

    it('reads a monoculture as zero contrarians', () => {
        const block = playBlock(['a', 'a', 'a', 'a'], names)
        expect(block.modal).toBe('a')
        expect(block.contrarianShare).toBe(0)
    })

    it('reads a sample that decided nothing as zero, not as diversity', () => {
        const block = playBlock([null, null, null], names)
        expect(block.decidedShare).toBe(0)
        expect(block.modal).toBeNull()
        expect(block.contrarianShare).toBe(0)
    })

    it('breaks a modal tie on the order the names were given', () => {
        expect(playBlock(['b', 'a'], names).modal).toBe('a')
    })
})

describe('the sweep assertions', () => {
    const critical = chiSquareCriticalMilli(2)

    it('passes a hash within chance of an even split on both samples', () => {
        const results = uniformityAssertions([
            { name: 'hash', size: 300, counts: [101, 100, 99], chiSquareMilli: 20 },
            { name: 'short', size: 702, counts: [235, 234, 233], chiSquareMilli: 10 },
        ])
        expect(results.map((result) => result.passed)).toEqual([true, true])
        expect(results.map((result) => result.id)).toEqual([
            'shrine-breeds-are-uniform-hash',
            'shrine-breeds-are-uniform-short',
        ])
        expect(results[0]?.threshold).toBe(critical)
    })

    it('fails a hash that draws one breed a tenth more often', () => {
        // 110 / 95 / 95 out of 300: X = 1.5, well past the critical value at 0.01
        // once the sample is large. Scaled up to a real hash sample it is huge.
        const biased = chiSquareMilli([36667, 31666, 31667], 100000)
        const results = uniformityAssertions([
            { name: 'hash', size: 100000, counts: [36667, 31666, 31667], chiSquareMilli: biased },
            { name: 'short', size: 702, counts: [234, 234, 234], chiSquareMilli: 0 },
        ])
        expect(results[0]?.passed).toBe(false)
        expect(results[1]?.passed).toBe(true)
    })

    // A hash can be even on random keywords and still cluster short ones, which
    // is why the short sample is asserted on its own.
    it('fails a hash that clusters short keywords onto one breed', () => {
        const clustered = chiSquareMilli([702, 0, 0], 702)
        const results = uniformityAssertions([
            { name: 'hash', size: 100000, counts: [33334, 33333, 33333], chiSquareMilli: 0 },
            { name: 'short', size: 702, counts: [702, 0, 0], chiSquareMilli: clustered },
        ])
        expect(results[0]?.passed).toBe(true)
        expect(results[1]?.passed).toBe(false)
    })

    it('passes when every keyword and every corner is alive', () => {
        const alive = [
            { label: 'a', share: 900 },
            { label: 'b', share: SHRINE_FLOOR_SHARE },
        ]
        const results = floorShareAssertions(alive, alive)
        expect(results.map((result) => result.passed)).toEqual([true, true])
        expect(results[0]?.observed).toBe(SHRINE_FLOOR_SHARE)
    })

    it('fails on a dead keyword, and names its share', () => {
        const results = floorShareAssertions(
            [
                { label: 'alive', share: 900 },
                { label: 'dead', share: 100 },
            ],
            [{ label: 'loam-strider', share: 900 }],
        )
        expect(results[0]?.passed).toBe(false)
        expect(results[0]?.observed).toBe(100)
        expect(results[1]?.passed).toBe(true)
    })

    it('fails on a dead corner whatever the sample says', () => {
        const results = floorShareAssertions(
            [{ label: 'alive', share: 1000 }],
            [
                { label: 'loam-strider', share: 1000 },
                { label: 'cinderstrut', share: 0 },
            ],
        )
        expect(results[0]?.passed).toBe(true)
        expect(results[1]?.passed).toBe(false)
        expect(results[1]?.observed).toBe(0)
    })

    it('passes a spread of ceilings and fails a population with one', () => {
        expect(ceilingSpreadAssertions(SHRINE_SPREAD_SHARE)[0]?.passed).toBe(true)
        const flat = ceilingSpreadAssertions(0)[0]
        expect(flat?.passed).toBe(false)
        expect(flat?.observed).toBe(0)
        expect(flat?.threshold).toBe(SHRINE_SPREAD_SHARE)
    })

    it('passes a spread of best drills and fails one drill for everyone', () => {
        expect(contrarianShareAssertions(SHRINE_CONTRARIAN_SHARE)[0]?.passed).toBe(true)
        const monoculture = contrarianShareAssertions(0)[0]
        expect(monoculture?.passed).toBe(false)
        expect(monoculture?.observed).toBe(0)
    })

    // Noise is not diversity: a sample in which nothing is decided has a
    // contrarian share of 0 and fails, however the undecided argmaxes fall.
    it('fails a sample that decided nothing', () => {
        const undecided = playBlock([null, null, null, null], ['a', 'b'])
        expect(contrarianShareAssertions(undecided.contrarianShare)[0]?.passed).toBe(false)
    })
})
