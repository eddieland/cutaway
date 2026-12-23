import assert from 'node:assert/strict'
import { test } from 'node:test'

import { LAND_H_M, LAND_W_M } from '@cutaway/sim'

import { layOutBoard } from './board.ts'
import type { Board, Tile } from './board.ts'

const ROADS = 12

function overlap(a: Tile, b: Tile): boolean {
    const near = (a.scale + b.scale) / 2
    return Math.abs(a.x - b.x) < near * LAND_W_M - 0.01 && Math.abs(a.z - b.z) < near * LAND_H_M - 0.01
}

function check(board: Board, practice: readonly Tile[], name: string): void {
    const tiles = [...practice, ...board.exam]
    for (const [i, tile] of tiles.entries()) {
        const outX = Math.abs(tile.x - board.centerX) + (tile.scale * LAND_W_M) / 2 - board.widthM / 2
        const outZ = Math.abs(tile.z - board.centerZ) + (tile.scale * LAND_H_M) / 2 - board.heightM / 2
        // The four are a hair higher than the one they replace.
        assert.ok(outX < 0.01 && outZ < 1.5, `${name}, tile ${i}: ${outX}, ${outZ}`)
        for (const other of tiles.slice(i + 1)) {
            assert.ok(!overlap(tile, other), `${name}: tile ${i} lies on another`)
        }
    }
}

test('whatever the shape of the screen, every road is on the board and none lies on another', () => {
    for (const aspect of [0.6, 1, 1.3, 1.8, 2.4, 3.2]) {
        for (const cornerTaken of [false, true]) {
            const board = layOutBoard(aspect, ROADS, cornerTaken)
            assert.equal(board.exam.length, ROADS)
            check(board, [board.alone], `one road, ${aspect}`)
            check(board, board.quarters, `four roads, ${aspect}`)
        }
    }
})

test('a wide space puts the exam beside the practice road, and a square one below it', () => {
    assert.equal(layOutBoard(2.4, ROADS, false).centerZ, 0)
    assert.equal(layOutBoard(1, ROADS, false).centerX, 0)
    // With the corner taken it goes below, however wide.
    assert.ok(layOutBoard(2.4, ROADS, true).centerZ > 0)
})
