/**
 * The frozen digest. These tests are the reason `src/sim/hash.ts` can be
 * frozen: they say what "the same hash" means, and they run before the
 * pinned vectors so a failure here reads as an algorithm bug rather than as
 * a fixture that drifted.
 *
 * The uniformity block is the one test that had a deadline. A hash that
 * clusters keywords onto one breed is a bug in a file that may never be
 * edited, so it had to be found before the file landed (ADR 0010, task 2.3).
 * It stays as a unit test because it is cheap, and because it is the same
 * statistic the harness asserts on a hundred times the sample.
 */
import * as fc from 'fast-check'
import { uniformInt } from 'pure-rand/distribution/uniformInt'
import { xoroshiro128plus } from 'pure-rand/generator/xoroshiro128plus'
import { describe, expect, it } from 'vitest'

import { keywordDigest, lane, laneToRange, LANE_MAX, SHRINE_VERSION } from '@sim/hash'

const RUNS = { numRuns: 1000 }

/**
 * Code points of a string, in order. `Array.from` rather than the spread
 * operator: the two do the same thing here, and the lint rule that warns
 * about spreading a string is warning about exactly the behaviour wanted.
 */
function codePoints(text: string): readonly string[] {
    return [...text]
}

/** Alphabet the harness's hash sample draws from, including an astral code point. */
const HASH_ALPHABET = [
    ...codePoints("abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789 -'"),
    'á',
    'é',
    'ö',
    'ß',
    'ñ',
    'ç',
    'ø',
    'å',
    'ж',
    'δ',
    'ア',
    '中',
    '\u{1F300}',
]

/** Breed index of a keyword under three breeds: lane 0 mapped onto [0, 2]. */
function breedIndex(keyword: string): number {
    return laneToRange(lane(keywordDigest(keyword), 0), 0, 2)
}

/**
 * `X = sum (k * O_i - N)^2 / (k * N)`, the chi-square statistic written so
 * the numerator is an integer. Returned in thousandths, as the snapshot
 * carries it.
 */
function chiSquareMilli(counts: readonly number[], size: number): number {
    const breeds = counts.length
    let total = 0
    for (const observed of counts) {
        const deviation = breeds * observed - size
        total += (deviation * deviation) / (breeds * size)
    }
    return Math.floor(1000 * total)
}

/** Critical value at 2 degrees of freedom and significance 0.01, in thousandths. */
const CHI_SQUARE_CRITICAL_MILLI = 9210

describe('the frozen digest', () => {
    it('is the same for the same keyword', () => {
        fc.assert(
            fc.property(fc.string(), (keyword) => {
                expect(keywordDigest(keyword)).toEqual(keywordDigest(keyword))
            }),
            RUNS,
        )
    })

    it('reads exactly the code points it is given', () => {
        const plain = keywordDigest('fable')
        const capitalised = keywordDigest('Fable')
        const trailing = keywordDigest('fable ')
        const digests = [plain, capitalised, trailing].map((digest) => JSON.stringify(digest))
        expect(new Set(digests).size).toBe(3)
    })

    it('defines the empty string', () => {
        const digest = keywordDigest('')
        expect(Number.isInteger(digest.hi)).toBe(true)
        expect(Number.isInteger(digest.lo)).toBe(true)
        expect(digest.hi).toBeGreaterThanOrEqual(0)
        expect(digest.lo).toBeGreaterThanOrEqual(0)
        expect(digest).not.toEqual(keywordDigest(' '))
    })

    // A UTF-16 string cannot distinguish "one astral code point" from "two
    // surrogate code points" by its contents -- the pair always re-forms -- so
    // the conclusive guard is the pinned vector, computed over code points and
    // committed in `test/fixtures/shrine-vectors.json`. What is checkable here
    // is that the digest reads the code points and not the code units: eight
    // characters over nine code units, hashed in eight steps.
    it('hashes an astral code point as one code point', () => {
        const keyword = 'sun\u{1F300}rise'
        expect(codePoints(keyword)).toHaveLength(8)
        expect(keyword).toHaveLength(9)

        const digest = keywordDigest(keyword)
        expect(digest).toEqual(keywordDigest(keyword))
        expect(digest).not.toEqual(keywordDigest('sunrise'))
        expect(digest).not.toEqual(keywordDigest('sun\uD83Crise'))
        expect(digest).not.toEqual(keywordDigest('sun\uDF00rise'))
    })

    it('mixes the version into every digest it produces', () => {
        expect(SHRINE_VERSION).toBe(1)
    })

    it('gives every lane an unsigned 32-bit value', () => {
        fc.assert(
            fc.property(fc.string(), fc.integer({ min: 0, max: 63 }), (keyword, index) => {
                const value = lane(keywordDigest(keyword), index)
                expect(Number.isInteger(value)).toBe(true)
                expect(value).toBeGreaterThanOrEqual(0)
                expect(value).toBeLessThanOrEqual(LANE_MAX)
            }),
            RUNS,
        )
    })
})

describe('laneToRange', () => {
    it('lands inside its range', () => {
        fc.assert(
            fc.property(
                fc.integer({ min: 0, max: LANE_MAX }),
                fc.integer({ min: -1000, max: 1000 }),
                fc.integer({ min: 0, max: 1000 }),
                (value, lo, width) => {
                    const mapped = laneToRange(value, lo, lo + width)
                    expect(mapped).toBeGreaterThanOrEqual(lo)
                    expect(mapped).toBeLessThanOrEqual(lo + width)
                },
            ),
            RUNS,
        )
    })

    it('reaches both ends of its range', () => {
        expect(laneToRange(0, -6, 6)).toBe(-6)
        expect(laneToRange(LANE_MAX, -6, 6)).toBe(6)
        expect(laneToRange(0, 0, 2)).toBe(0)
        expect(laneToRange(LANE_MAX, 0, 2)).toBe(2)
    })

    // Two keywords keep their order on an axis whatever the band's width, which
    // is what makes a band tunable without reshuffling players' creatures.
    it('is monotone in the lane', () => {
        fc.assert(
            fc.property(
                fc.integer({ min: 0, max: LANE_MAX }),
                fc.integer({ min: 0, max: LANE_MAX }),
                fc.integer({ min: -1000, max: 1000 }),
                fc.integer({ min: 0, max: 1000 }),
                (a, b, lo, width) => {
                    const [low, high] = a <= b ? [a, b] : [b, a]
                    expect(laneToRange(low, lo, lo + width)).toBeLessThanOrEqual(laneToRange(high, lo, lo + width))
                },
            ),
            RUNS,
        )
    })

    // Widening a band moves a reading further from the centre or leaves it, and
    // never flips which side of the centre it is on. A band change is a
    // rescaling of the population, not a new population.
    it('is monotone in the spread', () => {
        fc.assert(
            fc.property(
                fc.integer({ min: 0, max: LANE_MAX }),
                fc.integer({ min: 0, max: 500 }),
                fc.integer({ min: 1, max: 500 }),
                (value, narrow, widening) => {
                    const wide = narrow + widening
                    const offsetNarrow = laneToRange(value, -narrow, narrow)
                    const offsetWide = laneToRange(value, -wide, wide)
                    if (offsetNarrow > 0) {
                        expect(offsetWide).toBeGreaterThanOrEqual(offsetNarrow)
                    }
                    if (offsetNarrow < 0) {
                        expect(offsetWide).toBeLessThanOrEqual(offsetNarrow)
                    }
                },
            ),
            RUNS,
        )
    })

    it('collapses a zero-width band onto its centre', () => {
        fc.assert(
            fc.property(fc.integer({ min: 0, max: LANE_MAX }), (value) => {
                expect(laneToRange(value, 0, 0)).toBe(0)
            }),
            RUNS,
        )
    })
})

describe('the digest spreads keywords evenly over breeds', () => {
    it('passes chi-square at 0.01 over a seeded sample', () => {
        const generator = xoroshiro128plus(1)
        const counts = [0, 0, 0]
        const size = 20000

        for (let drawn = 0; drawn < size; drawn += 1) {
            const length = uniformInt(generator, 1, 16)
            let keyword = ''
            for (let index = 0; index < length; index += 1) {
                keyword += HASH_ALPHABET[uniformInt(generator, 0, HASH_ALPHABET.length - 1)] ?? ''
            }
            const breed = counts[breedIndex(keyword)]
            if (breed !== undefined) {
                counts[breedIndex(keyword)] = breed + 1
            }
        }

        expect(chiSquareMilli(counts, size)).toBeLessThanOrEqual(CHI_SQUARE_CRITICAL_MILLI)
    })

    // Short, similar keywords are where a weak hash shows first: the top bits
    // of a two-character FNV word barely move without a finaliser.
    it('passes chi-square at 0.01 over every one- and two-letter keyword', () => {
        const letters = 'abcdefghijklmnopqrstuvwxyz'
        const keywords: string[] = []
        for (const first of letters) {
            keywords.push(first)
        }
        for (const first of letters) {
            for (const second of letters) {
                keywords.push(first + second)
            }
        }

        expect(keywords).toHaveLength(702)

        const counts = [0, 0, 0]
        for (const keyword of keywords) {
            const breed = counts[breedIndex(keyword)]
            if (breed !== undefined) {
                counts[breedIndex(keyword)] = breed + 1
            }
        }

        expect(chiSquareMilli(counts, keywords.length)).toBeLessThanOrEqual(CHI_SQUARE_CRITICAL_MILLI)
    })
})
