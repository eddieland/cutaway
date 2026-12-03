import assert from 'node:assert/strict'
import { test } from 'node:test'

import { createRng } from '@cutaway/core'

import { LiveCells } from './live.ts'
import type { FillCell } from './live.ts'
import { fillCell, fillCellFromStream } from './technique.ts'

const hashFill: FillCell = (x, z, out) => {
    fillCell(4, x, z, 0.8, out)
}

function streamFill(): FillCell {
    const rng = createRng(4)
    return (_x, _z, out) => {
        fillCellFromStream(rng.next, 0.8, out)
    }
}

/** Walk the disk away along +x and back again, one cell at a time. */
function thereAndBack(live: LiveCells, fill: FillCell, distance: number): void {
    for (let x = 0; x <= distance; x++) {
        live.visit(x, 0, Infinity, fill)
    }
    for (let x = distance; x >= 0; x--) {
        live.visit(x, 0, Infinity, fill)
    }
}

test('the disk grows nearest first, a budget at a time, until it is whole', () => {
    const live = new LiveCells(20, 256)
    let visits = 0
    let previous = -1
    while (live.liveCells < live.diskCells) {
        assert.ok(live.visit(0, 0, 100, hashFill))
        assert.ok(live.frontierCells >= previous, 'the frontier only moves outward')
        previous = live.frontierCells
        visits += 1
    }
    assert.equal(visits, Math.ceil(live.diskCells / 100))
    assert.equal(live.frontierCells, 20)
    assert.equal(live.made, live.diskCells)
    assert.ok(!live.visit(0, 0, 100, hashFill), 'a whole disk that has not moved has nothing to do')
})

test('only the disk is ever live, however far it travels', () => {
    const live = new LiveCells(12, 256)
    for (let step = 0; step < 300; step++) {
        live.visit(step * 3, -step * 2, Infinity, hashFill)
        assert.equal(live.liveCells, live.diskCells)
    }
    assert.equal(live.slotOf(0, 0), -1, 'the starting cell was forgotten')
    assert.notEqual(live.slotOf(897, -598), -1)
})

test('with the position hash, every cell that returns matches its first making', () => {
    const live = new LiveCells(16, 256)
    thereAndBack(live, hashFill, 40)
    assert.ok(live.seenAgain > live.diskCells * 0.9, `${live.seenAgain} cells came back`)
    assert.equal(live.matching, live.seenAgain)
})

test('with one shared stream, the cells that return are different cells', () => {
    const live = new LiveCells(16, 256)
    thereAndBack(live, streamFill(), 40)
    assert.ok(live.seenAgain > live.diskCells * 0.9)
    assert.ok(live.matching < live.seenAgain * 0.01, `${live.matching} of ${live.seenAgain} matched`)
    let flagged = 0
    for (let i = 0; i < live.diskCells; i++) {
        const slot = live.slotOf(live.offsets[i * 2] ?? 0, live.offsets[i * 2 + 1] ?? 0)
        flagged += live.changed(slot) ? 1 : 0
    }
    assert.equal(flagged, live.seenAgain - live.matching)
})

test('a reset forgets the ledger too', () => {
    const live = new LiveCells(8, 64)
    thereAndBack(live, streamFill(), 20)
    live.reset()
    live.visit(0, 0, Infinity, hashFill)
    assert.equal(live.seenAgain, 0)
    assert.equal(live.liveCells, live.diskCells)
})
