import assert from 'node:assert/strict'
import { test } from 'node:test'

import { beat, capacity, Flask, stemTime } from './cut.ts'

test('The quiet stem needs one start. Ten drops also open a longer catch on the other bank', () => {
    const f = new Flask()
    const first = f.ripe
    for (let i = 0; i < capacity; i++) {
        assert.equal(f.full, false)
        f.pour(false)
    }
    assert.equal(f.full, true)
    assert.equal(f.drawn, 10)
    assert.equal(stemTime * capacity, 54)
    assert.equal(f.eyes, 0)
    assert.ok(Math.abs(first - f.ripe - beat) < 1e-6)
})

test('Every missed bead banks one. An early soft catch closes an eye. No double taps', () => {
    const f = new Flask()
    f.high = !f.soft
    f.strike()
    assert.equal(f.eyes, 1)
    assert.equal(f.pour(true), 1)
    f.high = f.soft
    f.strike()
    f.catchDrop(false)
    f.catchDrop(true)
    assert.equal(f.eyes, 0)
    assert.equal(f.pour(true), 1)
    assert.equal(f.sap, 2)
})

test('Take six ripe beads. Two flights only take the bonus, never touch the base drop', () => {
    const f = new Flask()
    const totals = []
    for (let i = 0; i < 6; i++) {
        f.high = f.soft
        f.strike()
        f.catchDrop(true)
        f.pour(true)
        totals.push(f.sap)
        if (f.eyes === 3) {
            f.eyes = 0
        }
    }
    assert.deepEqual(totals, [2, 4, 5, 7, 9, 10])
    assert.equal(f.taken, 2)
    assert.equal(f.drawn, 12)
})
