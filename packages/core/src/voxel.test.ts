import assert from 'node:assert/strict'
import { test } from 'node:test'

import { AIR, CHUNK, PADDED, blockAt, fillChunk, paddedIndex, surfaceHeight } from './voxel.ts'

test('a chunk and its border are the world function, block for block', () => {
    const blocks = new Uint8Array(PADDED ** 3)
    const solid = fillChunk(3, -2, 1, 4, blocks)
    let counted = 0
    for (let y = -1; y <= CHUNK; y++) {
        for (let z = -1; z <= CHUNK; z++) {
            for (let x = -1; x <= CHUNK; x++) {
                const block = blockAt(3, -2 * CHUNK + x, CHUNK + y, 4 * CHUNK + z)
                assert.equal(blocks[paddedIndex(x, y, z)], block)
                const own = x >= 0 && y >= 0 && z >= 0 && x < CHUNK && y < CHUNK && z < CHUNK
                counted += own && block !== AIR ? 1 : 0
            }
        }
    }
    assert.equal(solid, counted)
})

test('the same seed and place give the same chunk, in any order, and another seed does not', () => {
    const a = new Uint8Array(PADDED ** 3)
    const b = new Uint8Array(PADDED ** 3)
    fillChunk(5, 100, 1, -250, a)
    fillChunk(5, 0, 0, 0, b)
    fillChunk(5, 100, 1, -250, b)
    assert.deepEqual(a, b)
    fillChunk(6, 100, 1, -250, b)
    assert.notDeepEqual(a, b)
})

/** How much the ground goes up and down along a line of 400 blocks. */
function roughness(gain: number): number {
    let sum = 0
    for (let x = 0; x < 400; x++) {
        sum += Math.abs(surfaceHeight(1, x + 1, 7, gain) - surfaceHeight(1, x, 7, gain))
    }
    return sum
}

test('a higher gain makes rougher ground', () => {
    assert.ok(roughness(0.75) > roughness(0.5) * 1.5)
    assert.ok(roughness(0.5) > roughness(0.25))
})
