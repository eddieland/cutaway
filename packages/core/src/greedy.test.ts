import assert from 'node:assert/strict'
import { test } from 'node:test'

import { QUAD_STRIDE, QuadList, countTJunctions, greedyQuads, writeQuadCorners } from './greedy.ts'
import { AIR, CHUNK, GRASS, PADDED, ROCK, VOXEL_FACES, fillChunk, paddedIndex } from './voxel.ts'

function empty(): Uint8Array {
    return new Uint8Array(PADDED ** 3)
}

function mesh(blocks: Uint8Array, greedy: boolean, mergeColours = false): { quads: QuadList; faces: number } {
    const quads = new QuadList()
    const faces = greedyQuads(blocks, greedy, mergeColours, quads)
    return { quads, faces }
}

/** Faces a mesher must build, counted the slow way: solid blocks of the chunk with an air neighbour. */
function exposedFaces(blocks: Uint8Array): number {
    let count = 0
    for (let y = 0; y < CHUNK; y++) {
        for (let z = 0; z < CHUNK; z++) {
            for (let x = 0; x < CHUNK; x++) {
                if (blocks[paddedIndex(x, y, z)] === AIR) {
                    continue
                }
                for (const { n } of VOXEL_FACES) {
                    count += blocks[paddedIndex(x + n[0], y + n[1], z + n[2])] === AIR ? 1 : 0
                }
            }
        }
    }
    return count
}

/**
 * Paint every quad back onto the unit faces it covers, and return how many times each face of each block was
 * covered: one byte per (block, direction).
 */
function coverage(quads: QuadList): Uint8Array {
    const covered = new Uint8Array(CHUNK ** 3 * 6)
    const corners = new Float32Array(12)
    for (let q = 0; q < quads.count; q++) {
        const face = quads.data[q * QUAD_STRIDE] ?? 0
        const n = VOXEL_FACES[face]?.n ?? [0, 0, 0]
        writeQuadCorners(quads.data, q, 0, 0, 0, corners, 0)
        const lo = [Infinity, Infinity, Infinity]
        const hi = [-Infinity, -Infinity, -Infinity]
        for (let c = 0; c < 12; c++) {
            lo[c % 3] = Math.min(lo[c % 3] ?? 0, corners[c] ?? 0)
            hi[c % 3] = Math.max(hi[c % 3] ?? 0, corners[c] ?? 0)
        }
        // The quad is flat along its normal: the block it belongs to is on the inner side of it.
        const d = face >> 1
        const inner = (lo[d] ?? 0) - (n[d] === 1 ? 1 : 0)
        lo[d] = inner
        hi[d] = inner + 1
        for (let y = lo[1] ?? 0; y < (hi[1] ?? 0); y++) {
            for (let z = lo[2] ?? 0; z < (hi[2] ?? 0); z++) {
                for (let x = lo[0] ?? 0; x < (hi[0] ?? 0); x++) {
                    covered[((y * CHUNK + z) * CHUNK + x) * 6 + face] =
                        1 + (covered[((y * CHUNK + z) * CHUNK + x) * 6 + face] ?? 0)
                }
            }
        }
    }
    return covered
}

test('a flat floor is 2,176 faces one at a time and 6 quads merged', () => {
    const blocks = empty()
    for (let z = 0; z < CHUNK; z++) {
        for (let x = 0; x < CHUNK; x++) {
            blocks[paddedIndex(x, 4, z)] = ROCK
        }
    }
    const plain = mesh(blocks, false)
    assert.equal(plain.faces, 2 * CHUNK * CHUNK + 4 * CHUNK)
    assert.equal(plain.quads.count, plain.faces, 'greedy off: one quad per face')
    const merged = mesh(blocks, true)
    assert.equal(merged.faces, plain.faces, 'the same surface')
    assert.equal(merged.quads.count, 6, 'top, bottom and four sides')
})

test('every visible face is covered exactly once, and nothing else is', () => {
    for (const [cx, cy, cz] of [
        [0, 0, 0],
        [0, 1, 0],
        [-3, 0, 2],
        [5, 1, -4],
    ] as const) {
        const blocks = empty()
        fillChunk(77, cx, cy, cz, blocks)
        for (const greedy of [false, true]) {
            const { quads, faces } = mesh(blocks, greedy)
            assert.equal(faces, exposedFaces(blocks), 'the face count is the brute-force count')
            const covered = coverage(quads)
            let total = 0
            for (let i = 0; i < CHUNK ** 3 * 6; i++) {
                const face = i % 6
                const x = Math.floor(i / 6) % CHUNK
                const z = Math.floor(i / (6 * CHUNK)) % CHUNK
                const y = Math.floor(i / (6 * CHUNK * CHUNK))
                const n = VOXEL_FACES[face]?.n ?? [0, 0, 0]
                const visible =
                    blocks[paddedIndex(x, y, z)] !== AIR && blocks[paddedIndex(x + n[0], y + n[1], z + n[2])] === AIR
                assert.equal(covered[i], visible ? 1 : 0, `block ${x},${y},${z} face ${face}`)
                total += covered[i] ?? 0
            }
            assert.equal(total, faces)
        }
    }
})

test('merging shrinks real terrain by most of itself', () => {
    const blocks = empty()
    let faces = 0
    let quads = 0
    for (let cz = -2; cz < 2; cz++) {
        for (let cx = -2; cx < 2; cx++) {
            fillChunk(1, cx, 0, cz, blocks)
            const merged = mesh(blocks, true)
            faces += merged.faces
            quads += merged.quads.count
        }
    }
    assert.ok(faces > 10_000, `${faces} faces`)
    assert.ok(quads < faces * 0.5, `${quads} quads for ${faces} faces`)
})

/** The block kind of every quad that faces up. */
function topOf(quads: QuadList): number[] {
    const kinds: number[] = []
    for (let q = 0; q < quads.count; q++) {
        if (quads.data[q * QUAD_STRIDE] === 2) {
            kinds.push(quads.data[q * QUAD_STRIDE + 6] ?? 0)
        }
    }
    return kinds
}

test('faces of different blocks stay apart unless told to merge across colours', () => {
    const blocks = empty()
    for (let x = 0; x < 8; x++) {
        blocks[paddedIndex(x, 0, 0)] = x < 4 ? ROCK : GRASS
    }
    assert.deepEqual(topOf(mesh(blocks, true).quads), [ROCK, GRASS], 'two quads on top, one per colour')
    assert.deepEqual(topOf(mesh(blocks, true, true).quads), [ROCK], 'one quad, and the grass is painted as rock')
})

test('the same blocks give the same quads', () => {
    const blocks = empty()
    fillChunk(9, 1, 0, 1, blocks)
    const a = mesh(blocks, true).quads
    const b = mesh(blocks, true).quads
    assert.equal(a.count, b.count)
    assert.deepEqual(a.data.subarray(0, a.count * QUAD_STRIDE), b.data.subarray(0, b.count * QUAD_STRIDE))
})

test('one face per quad has no T-junctions; a long quad beside two short ones has', () => {
    const blocks = empty()
    // A step: a 4 x 1 strip of floor, with the far half one block higher along one side.
    for (let x = 0; x < 4; x++) {
        blocks[paddedIndex(x, 0, 0)] = ROCK
    }
    blocks[paddedIndex(0, 0, 1)] = ROCK
    blocks[paddedIndex(1, 0, 1)] = ROCK
    const plain = mesh(blocks, false).quads
    assert.equal(countTJunctions(plain.data, plain.count), 0)
    const merged = mesh(blocks, true).quads
    assert.ok(countTJunctions(merged.data, merged.count) > 0)
})
