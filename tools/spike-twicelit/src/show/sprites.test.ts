import assert from 'node:assert/strict'
import { test } from 'node:test'

import { SHAPES } from './shapes.ts'
import { BEING, SPRITES } from './sprites.ts'

test('every name of the list has a plain shape, and no shape is without a name', () => {
    assert.deepEqual(Object.keys(SHAPES).toSorted(), Object.keys(SPRITES).toSorted())
})

test('people and creatures are all of one size', () => {
    for (const name of ['hero', 'cobble', 'flitch', 'spoutling'] as const) {
        assert.deepEqual(SPRITES[name].size, BEING)
    }
})
