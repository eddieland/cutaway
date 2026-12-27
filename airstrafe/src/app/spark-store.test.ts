import assert from 'node:assert/strict'
import { test } from 'node:test'

import { beats } from './spark-store.ts'

test('more sparks beat a faster run, and time settles a tie', () => {
    const best = { taken: 40, longest: 20, timeMs: 21_000 }
    assert.ok(beats('guide', { taken: 41, longest: 5, timeMs: 30_000 }, best))
    assert.ok(!beats('guide', { taken: 39, longest: 39, timeMs: 15_000 }, best))
    assert.ok(beats('dare', { taken: 40, longest: 1, timeMs: 20_999 }, best))
    assert.ok(!beats('dare', best, best))
    assert.ok(beats('dare', { taken: 0, longest: 0, timeMs: 90_000 }, null))
})

test('in flow the longer chain wins, however many were taken', () => {
    const best = { taken: 50, longest: 20, timeMs: 21_000 }
    assert.ok(beats('flow', { taken: 30, longest: 21, timeMs: 40_000 }, best))
    assert.ok(!beats('flow', { taken: 51, longest: 19, timeMs: 10_000 }, best))
})
