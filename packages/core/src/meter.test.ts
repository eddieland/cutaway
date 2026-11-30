import assert from 'node:assert/strict'
import { test } from 'node:test'

import { FrameMeter } from './meter.ts'
import { RingBuffer } from './ring.ts'

test('ring keeps the newest values in order', () => {
    const ring = new RingBuffer(3)
    for (const v of [1, 2, 3, 4, 5]) {
        ring.push(v)
    }
    assert.equal(ring.length, 3)
    assert.deepEqual([ring.recent(0), ring.recent(1), ring.recent(2), ring.recent(3)], [5, 4, 3, 0])
})

test('meter counts frames over budget', () => {
    const meter = new FrameMeter(16, 4)
    for (const ms of [10, 20, 12, 30, 8]) {
        meter.push(ms)
    }
    assert.equal(meter.overBudgetFrames, 2)
    assert.equal(meter.totalFrames, 5)
    assert.equal(meter.maxMs(), 30)
    assert.equal(meter.averageMs(), (20 + 12 + 30 + 8) / 4)
})

test('smoothed value converges on a steady input', () => {
    const meter = new FrameMeter()
    for (let i = 0; i < 200; i++) {
        meter.push(12)
    }
    assert.ok(Math.abs(meter.smoothedMs - 12) < 1e-3)
})
