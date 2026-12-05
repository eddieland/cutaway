import assert from 'node:assert/strict'
import { test } from 'node:test'

import {
    AIR,
    BlockLight,
    HILL_X,
    HILL_Y,
    HILL_Z,
    MAX_LIGHT,
    countWrongLevels,
    fillHillBlocks,
    fillHillDensity,
    hillIndex,
} from '@cutaway/core'

import {
    CELLS,
    LANTERN_LEVEL,
    SOLID_TEXEL,
    lanternPath,
    markRoofed,
    moveLight,
    packTexels,
    rideIndex,
    startingTorches,
    stepsBetween,
} from './technique.ts'

function hill(seed: number): { blocks: Uint8Array; roofed: Uint8Array } {
    const density = new Float32Array(CELLS)
    const blocks = new Uint8Array(CELLS)
    fillHillDensity({ seed, volumetric: true, scale: 12 }, density)
    fillHillBlocks(density, 0, blocks)
    const roofed = new Uint8Array(CELLS)
    markRoofed(blocks, roofed)
    return { blocks, roofed }
}

test('a roofed cell is air with rock over it; open sky is not roofed', () => {
    const { blocks, roofed } = hill(1)
    let count = 0
    for (let cell = 0; cell < CELLS; cell++) {
        if (roofed[cell] === 1) {
            assert.equal(blocks[cell], AIR)
            count += 1
        }
    }
    assert.ok(count > 2000, `${count} roofed cells`)
    // The top layer has nothing over it.
    assert.equal(roofed[hillIndex(10, HILL_Y - 1, 10)], 0)
})

test('the opening torches stand in cave mouths, apart, the same for the same seed', () => {
    for (let seed = 1; seed <= 12; seed++) {
        const { blocks, roofed } = hill(seed)
        const torches = new Int32Array(8)
        const count = startingTorches(blocks, roofed, seed, 34, 3, torches)
        assert.equal(count, 3, `seed ${seed}`)
        for (let n = 0; n < count; n++) {
            const cell = torches[n] ?? 0
            assert.equal(blocks[cell], AIR)
            assert.notEqual(blocks[cell - HILL_X * HILL_Z], AIR)
            for (let m = 0; m < n; m++) {
                assert.ok(stepsBetween(cell, torches[m] ?? 0) >= 14)
            }
        }
        const again = new Int32Array(8)
        startingTorches(blocks, roofed, seed, 34, 3, again)
        assert.deepEqual(again, torches)
    }
})

test("the lantern's ride is a chain of neighboring air cells", () => {
    const parent = new Int32Array(CELLS)
    const queue = new Int32Array(CELLS)
    const path = new Int32Array(CELLS)
    for (let seed = 1; seed <= 12; seed++) {
        const { blocks, roofed } = hill(seed)
        const length = lanternPath(blocks, roofed, seed, parent, queue, path)
        assert.ok(length >= 30, `seed ${seed}: a ride of ${length} cells`)
        for (let n = 0; n < length; n++) {
            const cell = path[n] ?? 0
            assert.equal(blocks[cell], AIR)
            if (n > 0) {
                assert.equal(stepsBetween(cell, path[n - 1] ?? 0), 1)
            }
        }
    }
})

test('the ride goes out and back without a jump', () => {
    const visits = Array.from({ length: 13 }, (_, n) => rideIndex(n, 5))
    assert.deepEqual(visits, [0, 1, 2, 3, 4, 3, 2, 1, 0, 1, 2, 3, 4])
    assert.equal(rideIndex(7, 1), 0)
})

test('moving the lantern along its whole ride leaves exactly one pool of light', () => {
    const { blocks, roofed } = hill(1)
    const parent = new Int32Array(CELLS)
    const queue = new Int32Array(CELLS)
    const path = new Int32Array(CELLS)
    const length = lanternPath(blocks, roofed, 1, parent, queue, path)
    const light = new BlockLight(HILL_X, HILL_Y, HILL_Z, blocks)
    const scratch = new BlockLight(HILL_X, HILL_Y, HILL_Z, blocks)
    const wave = light.createWave()
    const spare = scratch.createWave()
    let at = -1
    let most = 0
    for (let n = 0; n < 2 * length; n++) {
        const next = path[rideIndex(n, length)] ?? 0
        light.written = 0
        moveLight(light, wave, at, next, LANTERN_LEVEL, true)
        most = Math.max(most, light.written)
        at = next
    }
    assert.equal(countWrongLevels(light, scratch, spare), 0)
    assert.equal(
        light.sources.reduce((sum, level) => sum + (level > 0 ? 1 : 0), 0),
        1,
    )
    // A step of the lantern redoes a few thousand cells at most, never the hill.
    assert.ok(most < 12_000, `${most} cells in the costliest step`)
})

test('with the bug, the lantern leaves its glow behind all along the ride', () => {
    const { blocks, roofed } = hill(1)
    const parent = new Int32Array(CELLS)
    const queue = new Int32Array(CELLS)
    const path = new Int32Array(CELLS)
    const length = lanternPath(blocks, roofed, 1, parent, queue, path)
    const light = new BlockLight(HILL_X, HILL_Y, HILL_Z, blocks)
    const scratch = new BlockLight(HILL_X, HILL_Y, HILL_Z, blocks)
    const wave = light.createWave()
    let at = -1
    for (let n = 0; n < length; n++) {
        const next = path[n] ?? 0
        moveLight(light, wave, at, next, LANTERN_LEVEL, false)
        at = next
    }
    const wrong = countWrongLevels(light, scratch, scratch.createWave())
    assert.ok(wrong > 500, `${wrong} cells lit by nothing`)
})

test('texels hold the level in air and a mark in rock', () => {
    const { blocks } = hill(1)
    const light = new BlockLight(HILL_X, HILL_Y, HILL_Z, blocks)
    const wave = light.createWave()
    const cell = blocks.indexOf(AIR, hillIndex(20, 20, 20))
    light.place(cell, MAX_LIGHT, wave)
    light.settle(wave)
    const texels = new Uint8Array(CELLS)
    const lit = packTexels(blocks, light.levels, texels)
    assert.equal(texels[cell], 15)
    assert.equal(texels[0], SOLID_TEXEL)
    assert.equal(lit, light.written)
    for (let n = 0; n < CELLS; n++) {
        assert.ok(texels[n] === SOLID_TEXEL || (texels[n] ?? 0) <= 15)
    }
})
