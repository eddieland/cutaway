import assert from 'node:assert/strict'
import { test } from 'node:test'

import { createRng } from '@cutaway/core'

import { emptyCell, fillCell, fillCellFromStream, fingerprint } from './technique.ts'

const DENSITY = 0.8

test('a cell is identical whatever order the cells are visited in', () => {
    const side = 64
    const forward = new Uint32Array(side * side)
    const shuffled = new Uint32Array(side * side)
    const cell = emptyCell()
    for (let i = 0; i < side * side; i++) {
        forward[i] = fingerprint(fillCell(5, i % side, Math.floor(i / side), DENSITY, cell))
    }
    const order = Array.from({ length: side * side }, (_, i) => i)
    const rng = createRng(3)
    for (let i = order.length - 1; i > 0; i--) {
        const j = rng.int(i + 1)
        const swap = order[i]!
        order[i] = order[j]!
        order[j] = swap
    }
    for (const i of order) {
        shuffled[i] = fingerprint(fillCell(5, i % side, Math.floor(i / side), DENSITY, cell))
    }
    assert.deepEqual(shuffled, forward)
})

test('the shared stream fails that: the same cells in another order come out different', () => {
    const cells = 4096
    const cell = emptyCell()
    const first = new Uint32Array(cells)
    const second = new Uint32Array(cells)
    const a = createRng(5)
    for (let i = 0; i < cells; i++) {
        first[i] = fingerprint(fillCellFromStream(a.next, DENSITY, cell))
    }
    const b = createRng(5)
    for (let i = cells - 1; i >= 0; i--) {
        second[i] = fingerprint(fillCellFromStream(b.next, DENSITY, cell))
    }
    let same = 0
    for (let i = 0; i < cells; i++) {
        same += first[i] === second[i] ? 1 : 0
    }
    assert.ok(same < cells * 0.01, `${same} of ${cells} cells survived a change of order`)
    // Still deterministic as a whole run (D9): the same order gives the same world.
    const c = createRng(5)
    for (let i = 0; i < cells; i++) {
        assert.equal(fingerprint(fillCellFromStream(c.next, DENSITY, cell)), first[i])
    }
})

test('two seeds one apart share almost nothing', () => {
    const cell = emptyCell()
    let same = 0
    const n = 10_000
    for (let i = 0; i < n; i++) {
        const a = fingerprint(fillCell(41, i % 100, Math.floor(i / 100), DENSITY, cell))
        const b = fingerprint(fillCell(42, i % 100, Math.floor(i / 100), DENSITY, cell))
        same += a === b ? 1 : 0
    }
    assert.equal(same, 0)
})

test('the object count follows the density threshold, and raising it only adds objects', () => {
    const cell = emptyCell()
    const n = 40_000
    let previous = new Uint8Array(n)
    for (const density of [0.1, 0.5, 0.8, 1]) {
        const now = new Uint8Array(n)
        let count = 0
        for (let i = 0; i < n; i++) {
            now[i] = fillCell(7, i % 200, Math.floor(i / 200), density, cell).filled ? 1 : 0
            count += now[i]!
            assert.ok(now[i]! >= previous[i]!, 'a filled cell stays filled as density rises')
        }
        assert.ok(Math.abs(count - n * density) <= 5 * Math.sqrt(n * density * (1 - density)), `${density}: ${count}`)
        previous = now
    }
})

test('offsets, yaw and scale stay inside their ranges', () => {
    const cell = emptyCell()
    for (let i = 0; i < 20_000; i++) {
        fillCell(i, i * 3 - 9000, 77 - i, 1, cell)
        assert.ok(cell.offsetX >= -0.5 && cell.offsetX < 0.5 && cell.offsetZ >= -0.5 && cell.offsetZ < 0.5)
        assert.ok(cell.yawRad >= 0 && cell.yawRad < Math.PI * 2 && cell.scale >= 0.8 && cell.scale < 1.2)
        assert.ok(cell.pick >= 0 && cell.pick < 1)
    }
})
