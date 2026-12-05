import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'

import { CATALOG, WINGS, currentId } from './catalog.ts'

const doc = readFileSync(new URL('../../../docs/EXHIBITS.md', import.meta.url), 'utf8')

/** The document as one line, since its prose is wrapped at 120 columns and a quoted sentence may span a break. */
const prose = doc.replaceAll(/\s+/gu, ' ')

/** Headings look like "#### E2.2 The Frozen Frustum · `basic` · signature exhibit". */
const headings = [...doc.matchAll(/^#### (E\d+\.\d+) (.+?) · `(basic|full)`(?: preferred)?(?: · (.+))?$/gmu)]

test('every exhibit in the document has a catalog entry, in order', () => {
    assert.deepEqual(
        CATALOG.map((item) => item.number),
        headings.map((match) => match[1]),
    )
})

test('titles, tiers and notes match the document', () => {
    for (const [, number, title, needs, note] of headings) {
        const item = CATALOG.find((candidate) => candidate.number === number)
        assert.equal(item?.title, title, number)
        assert.equal(item?.needs, needs, number)
        assert.equal(item?.note, note ?? '', number)
    }
})

test('each Teaches line is quoted from the document', () => {
    for (const item of CATALOG) {
        assert.ok(prose.includes(item.teaches), `${item.number}: "${item.teaches.slice(0, 40)}..."`)
    }
})

test('ids are unique and every wing is used', () => {
    assert.equal(new Set(CATALOG.map((item) => item.id)).size, CATALOG.length)
    for (const wing of WINGS) {
        assert.ok(
            CATALOG.some((item) => item.wing === wing.id),
            wing.id,
        )
    }
})

test('numbers count the wings, and the exhibits in each wing, from 1 with no gaps', () => {
    const expected: string[] = []
    for (const [wingAt, wing] of WINGS.entries()) {
        const count = CATALOG.filter((item) => item.wing === wing.id).length
        for (let place = 1; place <= count; place++) {
            expected.push(`E${wingAt + 1}.${place}`)
        }
    }
    assert.deepEqual(
        CATALOG.map((item) => item.number),
        expected,
    )
})

test('an id is a slug with no number, and an old numbered id still finds it', () => {
    for (const item of CATALOG) {
        assert.match(item.id, /^[a-z]+(?:-[a-z]+)*$/u)
    }
    assert.equal(currentId('02-frozen-frustum'), 'frozen-frustum')
    assert.equal(currentId('frozen-frustum'), 'frozen-frustum')
})
