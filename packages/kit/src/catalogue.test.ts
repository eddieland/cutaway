import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'

import { CATALOGUE, WINGS } from './catalogue.ts'

const doc = readFileSync(new URL('../../../docs/EXHIBITS.md', import.meta.url), 'utf8')

/** The document as one line, since its prose is wrapped at 120 columns and a quoted sentence may span a break. */
const prose = doc.replaceAll(/\s+/gu, ' ')

/** Headings look like "#### E02 The Frozen Frustum · `basic` · signature exhibit". */
const headings = [...doc.matchAll(/^#### (E\d\d) (.+?) · `(basic|full)`(?: preferred)?(?: · (.+))?$/gmu)]

test('every exhibit in the document has a catalogue entry, in order', () => {
    assert.deepEqual(
        CATALOGUE.map((item) => item.number),
        headings.map((match) => match[1]),
    )
})

test('titles, tiers and notes match the document', () => {
    for (const [, number, title, needs, note] of headings) {
        const item = CATALOGUE.find((candidate) => candidate.number === number)
        assert.equal(item?.title, title, number)
        assert.equal(item?.needs, needs, number)
        assert.equal(item?.note, note ?? '', number)
    }
})

test('each Teaches line is quoted from the document', () => {
    for (const item of CATALOGUE) {
        assert.ok(prose.includes(item.teaches), `${item.number}: "${item.teaches.slice(0, 40)}..."`)
    }
})

test('ids are unique and every wing is used', () => {
    assert.equal(new Set(CATALOGUE.map((item) => item.id)).size, CATALOGUE.length)
    for (const wing of WINGS) {
        assert.ok(
            CATALOGUE.some((item) => item.wing === wing.id),
            wing.id,
        )
    }
})
