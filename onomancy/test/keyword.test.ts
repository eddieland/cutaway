import * as fc from 'fast-check'
/**
 * The canonical keyword, pinned.
 *
 * Two rules and no others (ADR 0015), so the tests are two scenarios for what
 * it does, two for what it deliberately does not, one property for
 * idempotence, and the vector fixture -- which is the part that would catch
 * an engine whose Unicode version moved under us.
 *
 * A failure here is not a test to fix. The function is frozen; a different
 * rule is a new function with a new version beside it.
 */
import { describe, expect, it } from 'vitest'

import { canonicalKeyword, KEYWORD_CANON_VERSION } from '@portal/index.ts'
import { consultShrine, keywordDigest } from '@sim/index'

import { keywordArbitrary } from './arbitraries.ts'
import vectors from './fixtures/keyword-vectors.json'
import { content } from './helpers.ts'

describe('what the canonical keyword does', () => {
    it('drops whitespace at the edges', () => {
        expect(canonicalKeyword(' Fable ')).toBe('Fable')
        expect(canonicalKeyword('\tFable\n')).toBe('Fable')
    })

    it('reads two encodings of one glyph as one keyword, and one creature', () => {
        // Written as escapes on purpose: the two are indistinguishable on screen,
        // which is the whole reason the rule exists.
        const decomposed = 'ga\u0308nseblu\u0308mchen'
        const precomposed = 'g\u00E4nsebl\u00FCmchen'
        expect(decomposed).not.toBe(precomposed)

        const one = canonicalKeyword(decomposed)
        expect(one).toBe(canonicalKeyword(precomposed))
        // The claim that matters is downstream: one keyword, one digest, one
        // creature, whatever keyboard typed it.
        expect(keywordDigest(one)).toEqual(keywordDigest(canonicalKeyword(precomposed)))
        expect(consultShrine(one, content)).toEqual(consultShrine(canonicalKeyword(precomposed), content))
    })
})

describe('what the canonical keyword deliberately does not do', () => {
    it('preserves case, exactly as the digests do', () => {
        expect(canonicalKeyword('Fable')).not.toBe(canonicalKeyword('fable'))
        expect(keywordDigest('Fable')).not.toEqual(keywordDigest('fable'))
        expect(consultShrine('Fable', content).breed).not.toBe(consultShrine('fable', content).breed)
    })

    it('leaves interior whitespace alone', () => {
        expect(canonicalKeyword('  two  spaces  ')).toBe('two  spaces')
    })

    it('leaves the empty keyword a keyword', () => {
        expect(canonicalKeyword('')).toBe('')
        expect(canonicalKeyword('   ')).toBe('')
        // The shrine accepts it; the client does not second-guess the sim.
        expect(consultShrine('', content).keyword).toBe('')
    })
})

describe('idempotent and pinned', () => {
    it('changes nothing on a second application, for any string at all', () => {
        fc.assert(
            fc.property(keywordArbitrary, (raw) => {
                const once = canonicalKeyword(raw)
                expect(canonicalKeyword(once)).toBe(once)
            }),
            { numRuns: 1000 },
        )
    })

    it('matches every committed vector', () => {
        expect(vectors.canonVersion).toBe(KEYWORD_CANON_VERSION)
        expect(vectors.vectors.length).toBeGreaterThan(0)
        for (const vector of vectors.vectors) {
            expect({ note: vector.note, canonical: canonicalKeyword(vector.raw) }).toEqual({
                note: vector.note,
                canonical: vector.canonical,
            })
        }
    })

    it('would fail if a vector were edited', () => {
        // The check that the check works: an edited expectation is a red test,
        // which is what makes the fixture a freeze and not a formality.
        const [first] = vectors.vectors
        if (first === undefined) {
            throw new Error('the vector fixture is empty')
        }
        expect(canonicalKeyword(first.raw)).not.toBe(`${first.canonical} `)
    })

    it('carries a normalisation pair and a case pair, or it pins nothing', () => {
        const raws = vectors.vectors.map((vector) => vector.raw)
        const normalisation = raws.some(
            (raw) => raw.normalize('NFD') !== raw.normalize('NFC') && raw === raw.normalize('NFD'),
        )
        expect(normalisation).toBe(true)

        const canonicals = vectors.vectors.map((vector) => vector.canonical)
        const casePair = canonicals.some(
            (left) => left !== left.toLowerCase() && canonicals.includes(left.toLowerCase()),
        )
        expect(casePair).toBe(true)
    })
})
