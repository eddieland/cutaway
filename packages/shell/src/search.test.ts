import assert from 'node:assert/strict'
import { test } from 'node:test'

import { matchesSearch, normalizeForSearch, prepareSearchText, queryWords } from './search.ts'

const farEnough = prepareSearchText(
    'E06',
    'Far Enough',
    'Culling',
    'Level of detail: choose a mesh by its error in screen pixels, not by distance.',
)
const hello = prepareSearchText('E00', 'Hello, X-ray', 'Foundations', 'How to read every other exhibit.')

test('normalizing drops case, accents and punctuation', () => {
    assert.equal(normalizeForSearch('  Hello,   X-ray  '), 'hello xray')
    assert.equal(normalizeForSearch('Café “Neighbours”'), 'cafe neighbours')
    assert.equal(normalizeForSearch('E02 · `basic`'), 'e02 basic')
})

test('an empty query matches everything', () => {
    assert.deepEqual(queryWords('  , - '), [])
    assert.ok(matchesSearch(farEnough, queryWords('')))
})

test('every word must appear, in any order', () => {
    assert.ok(matchesSearch(farEnough, queryWords('screen error')))
    assert.ok(matchesSearch(farEnough, queryWords('FAR')))
    assert.ok(matchesSearch(farEnough, queryWords('e06')))
    assert.ok(!matchesSearch(farEnough, queryWords('screen frustum')))
})

test('punctuation in the card or the query does not get in the way', () => {
    assert.ok(matchesSearch(hello, queryWords('xray')))
    assert.ok(matchesSearch(hello, queryWords('X-Ray')))
    assert.ok(matchesSearch(hello, queryWords('hello,')))
})

test('a word of three letters or more matches initials', () => {
    assert.ok(matchesSearch(farEnough, queryWords('lod')))
    assert.ok(matchesSearch(farEnough, queryWords('LOD culling')))
    // Two letters would match by chance far too often.
    assert.ok(!matchesSearch(farEnough, queryWords('lo')))
    assert.ok(!matchesSearch(hello, queryWords('lod')))
})
