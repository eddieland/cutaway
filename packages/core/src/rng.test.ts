import assert from 'node:assert/strict'
import { test } from 'node:test'

import { createRng } from './rng.ts'

test('same seed, same sequence', () => {
    const a = createRng(42)
    const b = createRng(42)
    for (let i = 0; i < 100; i++) {
        assert.equal(a.next(), b.next())
    }
})

test('different seeds diverge', () => {
    assert.notEqual(createRng(1).next(), createRng(2).next())
})

test('values stay in range and are roughly uniform', () => {
    const rng = createRng(7)
    const buckets = new Uint32Array(10)
    for (let i = 0; i < 100_000; i++) {
        const v = rng.next()
        assert.ok(v >= 0 && v < 1)
        const bucket = Math.floor(v * 10)
        buckets[bucket] = (buckets[bucket] ?? 0) + 1
    }
    for (const n of buckets) {
        assert.ok(n > 9_500 && n < 10_500, `bucket ${n}`)
    }
})

test('int covers exactly [0, n)', () => {
    const rng = createRng(3)
    const seen = new Set<number>()
    for (let i = 0; i < 1000; i++) {
        seen.add(rng.int(5))
    }
    assert.deepEqual(
        [...seen].toSorted((a, b) => a - b),
        [0, 1, 2, 3, 4],
    )
})

test('forks are independent of how much the parent was used', () => {
    const a = createRng(9)
    const b = createRng(9)
    a.next()
    assert.equal(a.fork('x').next(), b.fork('x').next())
    assert.notEqual(a.fork('x').next(), a.fork('y').next())
})
