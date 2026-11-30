import assert from 'node:assert/strict'
import { test } from 'node:test'

import { CHUNK, PADDED, QuadList, ROCK, fillChunk, paddedIndex } from '@cutaway/core'

import { meshChunkQuads } from './technique.ts'
import type { QuadMesh } from './technique.ts'

const GREEDY = { greedy: true, mergeColours: false }
const PLAIN = { greedy: false, mergeColours: false }

function terrain(cx: number, cy: number, cz: number, gain = 0.5): Uint8Array {
    const blocks = new Uint8Array(PADDED ** 3)
    fillChunk(1, cx, cy, cz, blocks, gain)
    return blocks
}

/** The area of every triangle in a mesh, added up. */
function area(mesh: QuadMesh): number {
    let sum = 0
    const p = mesh.positions
    for (let i = 0; i < mesh.indices.length; i += 3) {
        const a = mesh.indices[i]! * 3
        const b = mesh.indices[i + 1]! * 3
        const c = mesh.indices[i + 2]! * 3
        const ux = p[b]! - p[a]!
        const uy = p[b + 1]! - p[a + 1]!
        const uz = p[b + 2]! - p[a + 2]!
        const vx = p[c]! - p[a]!
        const vy = p[c + 1]! - p[a + 1]!
        const vz = p[c + 2]! - p[a + 2]!
        sum += Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2
    }
    return sum
}

test('a quad is four vertices and two triangles, whatever its size', () => {
    const blocks = new Uint8Array(PADDED ** 3)
    for (let z = 0; z < CHUNK; z++) {
        for (let x = 0; x < CHUNK; x++) {
            blocks[paddedIndex(x, 0, z)] = ROCK
        }
    }
    const mesh = meshChunkQuads(blocks, 0, 0, 0, GREEDY, new QuadList())
    assert.equal(mesh.quads, 6)
    assert.equal(mesh.positions.length, 6 * 4 * 3)
    assert.equal(mesh.indices.length, 6 * 2 * 3)
    assert.equal(mesh.faces, 2 * CHUNK * CHUNK + 4 * CHUNK)
})

test('greedy on and off cover the same surface: equal area, equal faces, fewer triangles', () => {
    const scratch = new QuadList()
    for (const [cx, cy, cz] of [
        [0, 0, 0],
        [-1, 1, 2],
        [3, 0, -2],
    ] as const) {
        const blocks = terrain(cx, cy, cz)
        const plain = meshChunkQuads(blocks, 0, 0, 0, PLAIN, scratch)
        const greedy = meshChunkQuads(blocks, 0, 0, 0, GREEDY, scratch)
        assert.equal(plain.quads, plain.faces, 'greedy off is one quad per face')
        assert.equal(greedy.faces, plain.faces)
        assert.equal(area(plain), plain.faces, 'every plain quad is one square metre')
        assert.equal(area(greedy), area(plain))
        assert.ok(greedy.quads <= plain.quads)
    }
})

test('every triangle faces the way its normal says', () => {
    const mesh = meshChunkQuads(terrain(0, 0, 0), 0, 0, 0, GREEDY, new QuadList())
    const p = mesh.positions
    for (let i = 0; i < mesh.indices.length; i += 3) {
        const a = mesh.indices[i]! * 3
        const b = mesh.indices[i + 1]! * 3
        const c = mesh.indices[i + 2]! * 3
        const ux = p[b]! - p[a]!
        const uy = p[b + 1]! - p[a + 1]!
        const uz = p[b + 2]! - p[a + 2]!
        const vx = p[c]! - p[a]!
        const vy = p[c + 1]! - p[a + 1]!
        const vz = p[c + 2]! - p[a + 2]!
        const dot =
            (uy * vz - uz * vy) * mesh.normals[a]! +
            (uz * vx - ux * vz) * mesh.normals[a + 1]! +
            (ux * vy - uy * vx) * mesh.normals[a + 2]!
        assert.ok(dot > 0, `triangle ${i / 3}`)
    }
})

test('the Lens data: each corner knows where it is in its quad and how big the quad is', () => {
    const mesh = meshChunkQuads(terrain(0, 0, 0), 0, 0, 0, GREEDY, new QuadList())
    for (let q = 0; q < mesh.quads; q++) {
        const w = mesh.rects[q * 16 + 2]!
        const h = mesh.rects[q * 16 + 3]!
        const seen = new Set<string>()
        for (let c = 0; c < 4; c++) {
            const v = q * 4 + c
            assert.equal(mesh.rects[v * 4 + 2], w)
            assert.equal(mesh.rects[v * 4 + 3], h)
            seen.add(`${mesh.rects[v * 4]},${mesh.rects[v * 4 + 1]}`)
        }
        assert.deepEqual([...seen].toSorted(), [`0,0`, `0,${h}`, `${w},0`, `${w},${h}`].toSorted())
        // The corner the data calls (w, h) really is w and h blocks from the one it calls (0, 0).
        const span =
            Math.abs(mesh.positions[q * 12 + 6]! - mesh.positions[q * 12]!) +
            Math.abs(mesh.positions[q * 12 + 7]! - mesh.positions[q * 12 + 1]!) +
            Math.abs(mesh.positions[q * 12 + 8]! - mesh.positions[q * 12 + 2]!)
        assert.equal(span, w + h)
    }
})

test('rough ground merges badly, and merging across colours merges more', () => {
    const scratch = new QuadList()
    const quadsAt = (gain: number, mergeColours: boolean): number => {
        let quads = 0
        for (let cz = -1; cz <= 1; cz++) {
            for (let cx = -1; cx <= 1; cx++) {
                const mesh = meshChunkQuads(terrain(cx, 0, cz, gain), 0, 0, 0, { greedy: true, mergeColours }, scratch)
                quads += mesh.quads
            }
        }
        return quads
    }
    assert.ok(quadsAt(0.75, false) > quadsAt(0.5, false) * 1.5, 'rougher ground, more quads')
    assert.ok(quadsAt(0.5, true) < quadsAt(0.5, false), 'ignoring colour, fewer quads')
})

test('only the merged mesh has T-junctions', () => {
    const scratch = new QuadList()
    const blocks = terrain(0, 0, 0)
    assert.equal(meshChunkQuads(blocks, 0, 0, 0, PLAIN, scratch).tJunctions, 0)
    assert.ok(meshChunkQuads(blocks, 0, 0, 0, GREEDY, scratch).tJunctions > 0)
})
