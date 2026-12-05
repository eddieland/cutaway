import assert from 'node:assert/strict'
import { test } from 'node:test'

import {
    CELLS,
    DEFAULT_RIVER,
    DEFAULT_SEA_M,
    countRiverCells,
    createDrainage,
    drain,
    fillHeights,
} from './technique.ts'

// The technique's own tests are beside it in core (drainage.test.ts). These are the numbers the exhibit shows.
test("E6.2's default island drains completely: 7,692 of 7,692, with 99 cells raised and 171 of river", () => {
    const heights = new Float32Array(CELLS)
    fillHeights(1, heights)
    const drainage = drain(heights, DEFAULT_SEA_M, true, createDrainage())
    assert.deepEqual([drainage.land, drainage.draining, drainage.raised], [7692, 7692, 99])
    assert.equal(countRiverCells(drainage, DEFAULT_RIVER), 171)
})

test('with the flood skipped a quarter of it never arrives: 5,750 of 7,692', () => {
    const heights = new Float32Array(CELLS)
    fillHeights(1, heights)
    const drainage = drain(heights, DEFAULT_SEA_M, false, createDrainage())
    assert.equal(drainage.draining, 5750)
    assert.equal(countRiverCells(drainage, DEFAULT_RIVER), 45)
})
