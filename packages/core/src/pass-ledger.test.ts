import assert from 'node:assert/strict'
import { test } from 'node:test'

import { MAX_PASS_LABELS, OTHER_PASS, PassLedger } from './pass-ledger.ts'

/** A stand-in for three's resolved timestamps: id to milliseconds, -1 when not answered yet. */
function answers(entries: Record<string, number>): (id: string) => number {
    return (id) => entries[id] ?? -1
}

test('a frame settles by label once every pass in it has an answer', () => {
    const ledger = new PassLedger('gpu')
    const shadow = ledger.label('shadow')
    const scene = ledger.label('scene')
    ledger.note('r:1:7:f1', shadow)
    ledger.note('r:2:8:f1', scene)
    ledger.note('r:3:9:f1', scene)
    ledger.endFrame()
    assert.equal(ledger.settle(answers({ 'r:1:7:f1': 0.5 })), 0, 'one pass still unanswered')
    assert.equal(ledger.latestTotalMs, -1)
    assert.equal(ledger.settle(answers({ 'r:1:7:f1': 0.5, 'r:2:8:f1': 2, 'r:3:9:f1': 1 })), 1)
    assert.equal(ledger.latestMs[shadow], 0.5)
    assert.equal(ledger.latestMs[scene], 3)
    assert.equal(ledger.latestTotalMs, 3.5)
    assert.equal(ledger.settledFrames, 1)
})

test('frames answered together settle oldest first, and the newest is what remains', () => {
    const ledger = new PassLedger('gpu')
    const scene = ledger.label('scene')
    const times: Record<string, number> = {}
    for (let f = 1; f <= 3; f++) {
        ledger.note(`r:1:4:f${f}`, scene)
        ledger.endFrame()
        times[`r:1:4:f${f}`] = f
    }
    assert.equal(ledger.settle(answers(times)), 3)
    assert.equal(ledger.latestMs[scene], 3)
    // Smoothed moves a tenth of the way each frame: 1, then 1.1, then 1.29.
    assert.ok(Math.abs((ledger.smoothedMs[scene] ?? 0) - 1.29) < 1e-9)
})

test('a frame whose answers never come is dropped once a newer one settles', () => {
    const ledger = new PassLedger('gpu')
    const scene = ledger.label('scene')
    ledger.note('lost', scene)
    ledger.endFrame()
    ledger.note('r:1:4:f2', scene)
    ledger.endFrame()
    assert.equal(ledger.settle(answers({ 'r:1:4:f2': 2 })), 1)
    assert.equal(ledger.latestMs[scene], 2)
    // The lost frame is gone: nothing is waiting.
    assert.equal(ledger.settle(answers({ lost: 9 })), 0)
})

test('a label that did not draw this frame reads zero, and its smoothed value decays', () => {
    const ledger = new PassLedger('gpu')
    const bloom = ledger.label('bloom')
    const scene = ledger.label('scene')
    ledger.note('a', bloom)
    ledger.note('b', scene)
    ledger.endFrame()
    ledger.settle(answers({ a: 1, b: 2 }))
    ledger.note('c', scene)
    ledger.endFrame()
    ledger.settle(answers({ c: 2 }))
    assert.equal(ledger.latestMs[bloom], 0)
    assert.equal(ledger.latestTotalMs, 2)
    assert.ok((ledger.smoothedMs[bloom] ?? 0) < 1)
    assert.deepEqual(
        ledger.rows().map((row) => row.label),
        ['bloom', 'scene'],
    )
})

test('the CPU source settles each frame at once from the times added to it', () => {
    const ledger = new PassLedger('cpu')
    const scene = ledger.label('scene')
    ledger.addCpuMs(scene, 1.5)
    ledger.addCpuMs(scene, 0.5)
    ledger.addCpuMs(0, 0.25)
    ledger.endFrame()
    assert.equal(ledger.latestMs[scene], 2)
    assert.equal(ledger.ms(OTHER_PASS), 0.25)
    assert.equal(ledger.latestTotalMs, 2.25)
    ledger.endFrame()
    assert.equal(ledger.latestTotalMs, 0, 'the sums start again each frame')
})

test('labels past the limit are counted as other', () => {
    const ledger = new PassLedger('cpu')
    for (let i = 0; i < MAX_PASS_LABELS + 5; i++) {
        ledger.label(`pass ${i}`)
    }
    assert.equal(ledger.labels.length, MAX_PASS_LABELS)
    assert.equal(ledger.label('one too many'), 0)
    assert.equal(ledger.labels[0], OTHER_PASS)
})

test('a measurement keeps percentiles per label for the frames it drew', () => {
    const ledger = new PassLedger('gpu')
    ledger.measure(100)
    const scene = ledger.label('scene')
    const shadow = ledger.label('shadow')
    const times: Record<string, number> = {}
    for (let f = 1; f <= 20; f++) {
        ledger.note(`s${f}`, scene)
        times[`s${f}`] = f
        if (f % 2 === 0) {
            ledger.note(`h${f}`, shadow)
            times[`h${f}`] = 0.5
        }
        ledger.endFrame()
        ledger.settle(answers(times))
    }
    const rows = ledger.summary()
    assert.deepEqual(
        rows.map((row) => [row.label, row.frames, row.p50Ms, row.p95Ms]),
        [
            ['scene', 20, 10, 19],
            ['shadow', 10, 0.5, 0.5],
        ],
    )
    ledger.clearMeasurement()
    assert.deepEqual(ledger.summary(), [])
})

test('frames beyond the ring are forgotten rather than allocated', () => {
    const ledger = new PassLedger('gpu')
    const scene = ledger.label('scene')
    const times: Record<string, number> = {}
    for (let f = 1; f <= 30; f++) {
        ledger.note(`f${f}`, scene)
        times[`f${f}`] = f
        ledger.endFrame()
    }
    // Only the last few frames are still held; they settle, oldest first, ending on the newest.
    const settled = ledger.settle(answers(times))
    assert.ok(settled > 0 && settled < 30, `settled ${settled}`)
    assert.equal(ledger.latestMs[scene], 30)
})
