import assert from 'node:assert/strict'
import test from 'node:test'

import {
    answerLead,
    at,
    audible,
    calibration,
    Drums,
    endBeat,
    position,
} from '../../../apps/lab/src/boombloom/clock.ts'

test('every note through five minutes lands on the nearest sample of the rational score', () => {
    for (const rate of [44_100, 48_000]) {
        let worst = 0
        for (let beat = -4; beat <= endBeat + 8; beat++) {
            // Exact lengths in 1/72 s: 45, 40, 36. Count from the pickup on an independent integer grid.
            const ticks =
                45 * (Math.min(beat, 176) + 4) +
                40 * Math.max(0, Math.min(176, beat - 176)) +
                36 * Math.max(0, beat - 352)
            const sample = Math.round(rate * (at(beat) - at(-4)))
            worst = Math.max(worst, Math.abs(sample - Math.round((rate * ticks) / 72)))
            assert.equal(Math.round(position(sample / rate + at(-4))), beat)
        }
        assert.equal(worst, 0)
    }
})

test('output timestamp and median calibration remove dispatch delay and a steady speaker offset', () => {
    const drums = new Drums()
    const correction = calibration([0.071, 0.183, 0.07, 0.069, 0.067, 0.074])
    for (const first of [0, 176, 520]) {
        for (let i = 0; i < 4; i++) {
            const contextTime = at(first + i) + 0.12
            const played = audible({ contextTime, performanceTime: 5000 }, 4950, contextTime)
            drums.hit(Math.floor(i / 2), played - correction / 1000)
        }
        assert.equal(drums.call(first).order, 'March')
        assert.ok(drums.call(first).quality > 0.99)
    }
})

test('one hit per call beat, early pickups count and echo hits do not leak into the call', () => {
    const drums = new Drums()
    for (let i = 0; i < 12; i++) {
        drums.hit(i % 8 < 2 ? 0 : 1, at(i) - 0.12)
    }
    assert.equal(drums.call(0).order, 'March')
    assert.equal(drums.call(8).order, 'March')
    drums.hit(1, at(10))
    assert.equal(drums.call(8).order, 'Miss')
})

test('even a calibrated last strike arrives before the answer is committed at top speed', () => {
    const drums = new Drums()
    const lead = answerLead(524, 0.24)
    const decision = at(524) - lead
    for (let i = 0; i < 4; i++) {
        const press = at(520 + i) + 0.24 + 0.154
        assert.ok(press < decision)
        drums.hit(i === 2 ? 3 : 2, press - 0.24)
    }
    assert.equal(drums.call(520).order, 'Strike')
    assert.ok(lead > 0)
})

test('a second finger lights its own pad and can play the next beat while the first is down', () => {
    const drums = new Drums()
    drums.hit(0, at(0))
    drums.hit(3, at(0), true)
    assert.equal(drums.lastHit[0], at(0))
    assert.equal(drums.lastHit[3], at(0))
    assert.equal(drums.feedback, 'Perfect')
    drums.hit(0, at(1))
    drums.hit(1, at(2), true)
    drums.hit(1, at(3))
    assert.deepEqual(drums.call(0), { order: 'March', quality: 1 })
})
