import assert from 'node:assert/strict'
import { test } from 'node:test'

import { AIR, CHUNK, PADDED, paddedIndex } from '@cutaway/core'

import {
    WORLD_X,
    WORLD_Y,
    WORLD_Z,
    copyChunk,
    countOverhangs,
    countSealedAir,
    fillBlocks,
    fillDensity,
    worldIndex,
} from './technique.ts'

const BLOCKS = WORLD_X * WORLD_Y * WORLD_Z

function world(volumetric: boolean, threshold = 0, seed = 3): Uint8Array {
    const density = new Float32Array(BLOCKS)
    fillDensity({ seed, volumetric, scale: 12 }, density)
    const blocks = new Uint8Array(BLOCKS)
    fillBlocks(density, threshold, blocks)
    return blocks
}

test('3D density makes overhangs and sealed caves; a height field makes neither', () => {
    const scratch = new Uint8Array(BLOCKS)
    const stack = new Int32Array(BLOCKS)
    const caves = world(true)
    const height = world(false)
    assert.ok(countOverhangs(caves) > 500, `${countOverhangs(caves)} overhanging blocks`)
    assert.ok(countSealedAir(caves, scratch, stack) > 0)
    assert.equal(countOverhangs(height), 0)
    assert.equal(countSealedAir(height, scratch, stack), 0)
})

test('a height field is solid up to a point in every column and air above it', () => {
    const blocks = world(false)
    for (let z = 0; z < WORLD_Z; z += 7) {
        for (let x = 0; x < WORLD_X; x += 7) {
            let seenAir = false
            for (let y = 0; y < WORLD_Y; y++) {
                const air = blocks[worldIndex(x, y, z)] === AIR
                assert.ok(!(seenAir && !air), `solid above air at ${x}, ${y}, ${z}`)
                seenAir ||= air
            }
        }
    }
})

test('a higher threshold means less rock', () => {
    const density = new Float32Array(BLOCKS)
    fillDensity({ seed: 3, volumetric: true, scale: 12 }, density)
    const more = fillBlocks(density, -0.2, new Uint8Array(BLOCKS))
    const less = fillBlocks(density, 0.2, new Uint8Array(BLOCKS))
    assert.ok(more > less)
})

test('the same seed gives the same caves', () => {
    assert.deepEqual(world(true, 0, 5), world(true, 0, 5))
    assert.notDeepEqual(world(true, 0, 5), world(true, 0, 6))
})

test('a copied chunk matches the world inside, and is air beyond its edge', () => {
    const blocks = world(true)
    const chunk = new Uint8Array(PADDED ** 3)
    copyChunk(blocks, 1, 0, 1, chunk)
    assert.equal(chunk[paddedIndex(3, 4, 5)], blocks[worldIndex(CHUNK + 3, 4, CHUNK + 5)])
    // x = CHUNK in chunk 1 is x = 64 in the world: past the diorama's edge.
    assert.equal(chunk[paddedIndex(CHUNK, 4, 5)], AIR)
})
