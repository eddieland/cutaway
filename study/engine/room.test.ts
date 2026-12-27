import assert from 'node:assert/strict'
import test from 'node:test'

import { END, Ride, burst, paint, AMBER, PULSE, SHARDS } from './breaker/room.ts'
import { Quality } from './kit/quality.ts'
import { record } from './kit/score.ts'

test('a full line, hits only once per plane and shards expire', () => {
    const ride = new Ride()
    const hits: number[] = []
    const point = { x: 0, y: 0, z: 0 }
    assert.equal(burst(ride, 0, point), false)
    for (let t = 0; t < 1369; t++) {
        const axis = t < 480 ? 1 : t < 520 ? -1 : t < 1250 ? 1 : 0
        if (ride.step(axis) !== -1) {
            hits.push(t + 1)
            assert.ok(burst(ride, 0, point))
            assert.ok(point.x > ride.rider.x)
        }
    }
    assert.ok(ride.done && ride.rider.x >= END)
    assert.deepEqual(hits, [442, 661, 912, 1159])
    assert.equal(ride.score, 4)
    assert.equal(burst(ride, 0, point), false)
})

test('pulse blocks draw a ring instead of a stream of fragments', () => {
    const ride = new Ride()
    ride.flashS = ride.rider.timeS
    const point = { x: 0, y: 0, z: 0 }
    assert.deepEqual(
        [0, 1, 2, 3].map((i) => paint(i)),
        [AMBER, PULSE, AMBER, PULSE],
    )
    ride.color = paint(1)
    for (let i = 0; i < SHARDS; i++) {
        assert.ok(burst(ride, i, point))
        assert.equal(point.x, ride.rider.x + 5)
        const distance = Math.hypot(point.y - ride.rider.y - 1, point.z - ride.rider.z)
        assert.ok(Math.abs(distance - 0.4) < 1e-10)
    }
})

test('drifting misses all four and holding low wipes out', () => {
    for (const axis of [0, -1]) {
        const ride = new Ride()
        for (let t = 0; !ride.done && t < 2000; t++) {
            assert.equal(ride.step(axis), -1)
        }
        assert.ok(ride.done)
        assert.equal(ride.rider.x >= END, axis === 0)
        assert.equal(ride.score, 0)
    }
})

test('score rejects invalid offers and retains a session record without storage', () => {
    const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
    Object.defineProperty(globalThis, 'localStorage', {
        configurable: true,
        get() {
            throw new Error('Storage denied')
        },
    })
    try {
        const key = 'study-test'
        const best = record(key, 4)
        best.offer(2)
        for (const n of [1, 0, -1, 2.5, 5, Number.NaN, Infinity]) {
            best.offer(n)
            assert.equal(best.best, 2)
        }
        best.offer(4)
        assert.equal(best.best, 4)
    } finally {
        if (original) {
            Object.defineProperty(globalThis, 'localStorage', original)
        } else {
            Reflect.deleteProperty(globalThis, 'localStorage')
        }
    }
})

test('a persistent 30 Hz cap gives pixels back after two ineffective cuts', () => {
    const quality = new Quality()
    const levels = [quality.ratio]
    for (let t = 0; t < 700; t++) {
        if (quality.sample(33)) {
            levels.push(quality.ratio)
        }
    }
    assert.deepEqual(levels, [1.5, 1.25, 1, 1.5])
})
