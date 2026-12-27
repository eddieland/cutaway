import assert from 'node:assert/strict'
import { test } from 'node:test'
import { canExplore } from './explore.ts'

test('shore controls require a clear view on land', () => {
    const shore = { overview: false, sailing: 0 }
    assert.equal(canExplore(false, shore), true)
    assert.equal(canExplore(true, shore), false)
    assert.equal(canExplore(false, { ...shore, overview: true }), false)
    assert.equal(canExplore(false, { ...shore, sailing: 0.01 }), false)
})
