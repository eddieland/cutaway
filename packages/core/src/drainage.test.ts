import assert from 'node:assert/strict'
import { test } from 'node:test'

import {
    ISLAND_CELLS,
    NO_RECEIVER,
    ISLAND_SIDE,
    catchmentOf,
    countRiverCells,
    createDrainage,
    drain,
    fillIslandHeights,
    pathFrom,
} from './drainage.ts'

const SEA_M = -1

function island(seed: number): Float32Array {
    const heights = new Float32Array(ISLAND_CELLS)
    fillIslandHeights(seed, heights)
    return heights
}

const isEdge = (cell: number): boolean =>
    cell % ISLAND_SIDE === 0 ||
    cell % ISLAND_SIDE === ISLAND_SIDE - 1 ||
    cell < ISLAND_SIDE ||
    cell >= ISLAND_CELLS - ISLAND_SIDE

test('after the flood every land cell drains to the sea, on every seed tried', () => {
    const drainage = createDrainage()
    for (let seed = 1; seed <= 40; seed++) {
        const heights = island(seed)
        drain(heights, SEA_M, true, drainage)
        assert.ok(drainage.land > 3000, `seed ${seed}: ${drainage.land} land cells`)
        assert.equal(drainage.draining, drainage.land, `seed ${seed}`)
    }
})

test('without the flood, a quarter to three quarters of the land is stranded in hollows', () => {
    const drainage = createDrainage()
    for (let seed = 1; seed <= 6; seed++) {
        drain(island(seed), SEA_M, false, drainage)
        const share = drainage.draining / drainage.land
        assert.ok(share > 0.15 && share < 0.85, `seed ${seed}: ${share}`)
        assert.equal(drainage.raised, 0)
    }
})

test('the counts arriving at the coast add up to the land', () => {
    const drainage = createDrainage()
    for (let seed = 1; seed <= 6; seed++) {
        const heights = island(seed)
        drain(heights, SEA_M, true, drainage)
        let arriving = 0
        for (let cell = 0; cell < ISLAND_CELLS; cell++) {
            const land = (heights[cell] ?? 0) >= SEA_M
            const to = drainage.receiver[cell] ?? NO_RECEIVER
            // Water leaves the land where a land cell hands on to the sea, or stands on the grid's edge.
            const leaves = land && (to === NO_RECEIVER ? isEdge(cell) : (heights[to] ?? 0) < SEA_M)
            arriving += leaves ? (drainage.count[cell] ?? 0) : 0
        }
        assert.equal(arriving, drainage.land, `seed ${seed}`)
    }
})

test('no path loops, and every step is to ground no higher', () => {
    const drainage = createDrainage()
    const heights = island(3)
    drain(heights, SEA_M, true, drainage)
    const path = new Int32Array(ISLAND_CELLS)
    let longest = 0
    for (let cell = 0; cell < ISLAND_CELLS; cell += 7) {
        const length = pathFrom(drainage, cell, path)
        assert.ok(length < ISLAND_CELLS, 'a path as long as the grid is a loop')
        assert.equal(new Set(path.subarray(0, length)).size, length)
        for (let n = 1; n < length; n++) {
            assert.ok((drainage.filled[path[n] ?? 0] ?? 0) <= (drainage.filled[path[n - 1] ?? 0] ?? 0))
        }
        longest = Math.max(longest, length)
    }
    assert.ok(longest > 40, `the longest path is ${longest} cells`)
})

test('the flood only ever raises ground, and only to the level of a brim', () => {
    const drainage = createDrainage()
    const heights = island(2)
    drain(heights, SEA_M, true, drainage)
    let raised = 0
    for (let cell = 0; cell < ISLAND_CELLS; cell++) {
        assert.ok((drainage.filled[cell] ?? 0) >= (heights[cell] ?? 0))
        raised += drainage.filled[cell] === heights[cell] ? 0 : 1
    }
    assert.equal(raised, drainage.raised)
    assert.ok(raised > 50 && raised < 3000, `${raised} cells raised into lakes`)
})

test('a hand-made bowl fills to its rim and drains through its notch', () => {
    // A plateau at 10, a bowl dug into it down to 2, and one notch in the rim at height 6.
    const heights = new Float32Array(ISLAND_CELLS).fill(10)
    for (let z = 60; z <= 68; z++) {
        for (let x = 60; x <= 68; x++) {
            heights[z * ISLAND_SIDE + x] = 2
        }
    }
    for (let x = 69; x < ISLAND_SIDE; x++) {
        heights[64 * ISLAND_SIDE + x] = 6 - (x - 69) * 0.01
    }
    const drainage = drain(heights, -100, true, createDrainage())
    assert.equal(drainage.filled[64 * ISLAND_SIDE + 64], 6)
    assert.equal(drainage.raised, 81)
    const path = new Int32Array(ISLAND_CELLS)
    const length = pathFrom(drainage, 64 * ISLAND_SIDE + 61, path)
    assert.equal(
        (path[length - 1] ?? 0) % ISLAND_SIDE,
        ISLAND_SIDE - 1,
        'the bowl drains out along the notch to the edge',
    )
    // The notch carries the whole bowl.
    assert.ok((drainage.count[64 * ISLAND_SIDE + 80] ?? 0) >= 81)
    const stranded = drain(heights, -100, false, createDrainage())
    assert.equal(stranded.reaches[64 * ISLAND_SIDE + 64], 0)
})

test('there are more river cells after the flood than before it', () => {
    const drainage = createDrainage()
    for (let seed = 1; seed <= 6; seed++) {
        const heights = island(seed)
        const before = countRiverCells(drain(heights, SEA_M, false, drainage), 100)
        const after = countRiverCells(drain(heights, SEA_M, true, drainage), 100)
        assert.ok(after > before, `seed ${seed}: ${before} before, ${after} after`)
        assert.ok(after > 100 && after < 1500, `seed ${seed}: ${after} river cells`)
    }
})

test('a catchment is everything whose path passes through the cell', () => {
    const drainage = createDrainage()
    drain(island(1), SEA_M, true, drainage)
    let busiest = 0
    for (let cell = 0; cell < ISLAND_CELLS; cell++) {
        busiest = (drainage.count[cell] ?? 0) > (drainage.count[busiest] ?? 0) ? cell : busiest
    }
    const marks = new Uint8Array(ISLAND_CELLS)
    const size = catchmentOf(drainage, busiest, marks)
    assert.equal(size, drainage.count[busiest])
    const path = new Int32Array(ISLAND_CELLS)
    for (let cell = 0; cell < ISLAND_CELLS; cell += 11) {
        const through = path.subarray(0, pathFrom(drainage, cell, path)).includes(busiest)
        assert.equal(marks[cell] === 1, through)
    }
})
