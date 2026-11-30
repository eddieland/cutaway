import assert from 'node:assert/strict'
import { test } from 'node:test'

import { ByteLru } from './lru.ts'

function order(lru: ByteLru): number[] {
    const out: number[] = []
    for (let slot = lru.oldest(); slot !== -1; slot = lru.newerThan(slot)) {
        out.push(slot)
    }
    return out
}

test('entries come out oldest first, and touching moves one to the new end', () => {
    const lru = new ByteLru(8)
    lru.add(3, 100)
    lru.add(5, 200)
    lru.add(1, 50)
    assert.deepEqual(order(lru), [3, 5, 1])
    lru.touch(3)
    assert.deepEqual(order(lru), [5, 1, 3])
    lru.touch(3)
    assert.deepEqual(order(lru), [5, 1, 3], 'touching the newest changes nothing')
})

test('bytes are accounted on add and remove', () => {
    const lru = new ByteLru(8)
    lru.add(0, 100)
    lru.add(1, 200)
    lru.add(2, 300)
    assert.equal(lru.totalBytes, 600)
    lru.remove(1)
    assert.equal(lru.totalBytes, 400)
    assert.equal(lru.count, 2)
    assert.deepEqual(order(lru), [0, 2])
    lru.remove(1)
    assert.equal(lru.totalBytes, 400, 'removing twice is harmless')
    lru.add(0, 10)
    assert.equal(lru.totalBytes, 310, 'adding again replaces the old size')
    assert.deepEqual(order(lru), [2, 0])
})

test('removing the ends leaves a consistent list', () => {
    const lru = new ByteLru(4)
    for (let i = 0; i < 4; i++) {
        lru.add(i, 1)
    }
    lru.remove(0)
    lru.remove(3)
    assert.deepEqual(order(lru), [1, 2])
    lru.remove(1)
    lru.remove(2)
    assert.equal(lru.oldest(), -1)
    assert.equal(lru.totalBytes, 0)
    lru.add(2, 7)
    assert.deepEqual(order(lru), [2])
})
