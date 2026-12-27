import * as fc from 'fast-check'
/**
 * The pinned mappings. These are the contract the frozen hash is frozen
 * against (ADR 0010): a keyword names one creature, forever, and if that ever
 * stops being true this file says so before anything else does.
 *
 * The `digest` half is never updated. An `origin` may be updated only by a
 * commit that changes content or tuning and says in its message that it moves
 * pinned readings.
 */
import { describe, expect, it } from 'vitest'

import { keywordDigest, SHRINE_VERSION } from '@sim/hash'
import { consultShrine, laneCount, lanes, readOrigin } from '@sim/index'

import { keywordArbitrary } from './arbitraries.ts'
import vectors from './fixtures/shrine-vectors.json'
import { content, zeroBandContent } from './helpers.ts'

/**
 * Code points of a string, in order. `Array.from` rather than the spread
 * operator, which the lint rule warns about for doing exactly this.
 */
function codePoints(text: string): readonly string[] {
    return [...text]
}

/** Anything outside printable ASCII. The cheapest reading of "non-ASCII letters". */
const NON_ASCII = /[^ -~]/u

describe('the pinned vectors', () => {
    it('cover the cases the shrine spec names', () => {
        const keywords = vectors.entries.map((entry) => entry.keyword)
        expect(vectors.shrineVersion).toBe(SHRINE_VERSION)
        expect(keywords.length).toBeGreaterThanOrEqual(12)
        expect(new Set(keywords).size).toBe(keywords.length)

        expect(keywords).toContain('')
        expect(keywords.some((keyword) => codePoints(keyword).length === 1)).toBe(true)
        expect(keywords.some((keyword) => keyword.includes(' '))).toBe(true)
        // A case pair and a trailing-space pair: the same letters, three creatures.
        expect(keywords).toContain('fable')
        expect(keywords).toContain('Fable')
        expect(keywords).toContain('fable ')
        expect(keywords.some((keyword) => NON_ASCII.test(keyword))).toBe(true)
        expect(keywords.some((keyword) => codePoints(keyword).some((c) => (c.codePointAt(0) ?? 0) > 0xffff))).toBe(true)
        expect(keywords.some((keyword) => codePoints(keyword).length > 32)).toBe(true)
    })

    it('hold against the committed hash', () => {
        for (const entry of vectors.entries) {
            expect(keywordDigest(entry.keyword)).toEqual(entry.digest)
        }
    })

    it('hold against the committed content and tuning', () => {
        for (const entry of vectors.entries) {
            expect(consultShrine(entry.keyword, content)).toEqual(entry.origin)
        }
    })

    // Moving a band moves the fixture, so a remap is a deliberate act and never
    // a side effect: the digests stand and at least one origin fails.
    it('moves when a band moves', () => {
        const widened = {
            ...content,
            tuning: {
                ...content.tuning,
                shrine: { ...content.tuning.shrine, base: { spread: content.tuning.shrine.base.spread + 1 } },
            },
        }
        const moved = vectors.entries.filter(
            (entry) => JSON.stringify(consultShrine(entry.keyword, widened)) !== JSON.stringify(entry.origin),
        )
        expect(moved.length).toBeGreaterThan(0)
        for (const entry of vectors.entries) {
            expect(keywordDigest(entry.keyword)).toEqual(entry.digest)
        }
    })
})

describe('the reading', () => {
    it('is deterministic', () => {
        fc.assert(
            fc.property(keywordArbitrary, (keyword) => {
                expect(consultShrine(keyword, content)).toEqual(consultShrine(keyword, content))
            }),
            { numRuns: 500 },
        )
    })

    // The reading is a function of the digest and content alone: `consultShrine`
    // is exactly the composition, with nothing of its own in between.
    it('is the composition of the digest, the lanes, and the bands', () => {
        fc.assert(
            fc.property(keywordArbitrary, (keyword) => {
                expect(consultShrine(keyword, content)).toEqual(
                    readOrigin(keyword, lanes(keywordDigest(keyword), laneCount(content)), content),
                )
            }),
            { numRuns: 500 },
        )
    })

    it('consumes one lane for the breed, two per stat, one for lifespan, and six for character', () => {
        expect(laneCount(content)).toBe(2 + 2 * 6 + 4 + 2)
        expect(lanes(keywordDigest('reference'), 4)).toHaveLength(4)
    })

    // At zero bands the shrine is the breed and only the breed varies with the
    // keyword. This is what makes the bands a rescaling of the game rather than
    // a replacement of it.
    it("reads the breed's centre when every band is 0", () => {
        fc.assert(
            fc.property(keywordArbitrary, (keyword) => {
                const origin = consultShrine(keyword, zeroBandContent)
                const breed = zeroBandContent.breeds.find((candidate) => candidate.id === origin.breed)
                if (breed === undefined) {
                    throw new Error('the shrine named a breed content does not have')
                }

                expect(origin.base).toEqual({ ...breed.baseStats })
                expect(origin.affinity).toEqual({ ...breed.affinity })
                expect(origin.lifespanMonths).toBe(breed.lifespanMonths)
                expect(origin.temper).toEqual({ bold: 0, warm: 0, lively: 0, stubborn: 0 })
            }),
            { numRuns: 500 },
        )
    })
})
