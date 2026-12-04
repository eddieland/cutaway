import assert from 'node:assert/strict'
import { test } from 'node:test'

import { MinHeap } from './heap.ts'
import { createRng } from './rng.ts'

test('items come out lowest priority first', () => {
    const heap = new MinHeap(1000)
    const rng = createRng(4)
    const priorities = Array.from({ length: 1000 }, () => rng.next())
    priorities.forEach((priority, item) => {
        heap.push(item, priority)
    })
    let last = -Infinity
    for (let n = 0; n < 1000; n++) {
        const lowest = heap.lowest
        const priority = priorities[heap.pop()] ?? 0
        assert.equal(priority, lowest)
        assert.ok(priority >= last)
        last = priority
    }
    assert.equal(heap.size, 0)
})

test('pushes and pops can be mixed, and a full heap says so', () => {
    const heap = new MinHeap(3)
    for (const [item, priority] of [
        [1, 5],
        [2, 3],
    ] as const) {
        heap.push(item, priority)
    }
    assert.equal(heap.pop(), 2)
    for (const [item, priority] of [
        [3, 4],
        [4, 9],
    ] as const) {
        heap.push(item, priority)
    }
    assert.throws(() => {
        heap.push(5, 1)
    })
    assert.deepEqual([heap.pop(), heap.pop(), heap.pop()], [3, 1, 4])
})
