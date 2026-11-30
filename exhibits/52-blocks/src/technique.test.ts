import assert from 'node:assert/strict'
import { test } from 'node:test'

import {
    AIR,
    CHUNK,
    EARTH,
    GRASS,
    PADDED,
    ROCK,
    applyEdits,
    blockAt,
    fillChunk,
    meshChunk,
    paddedIndex,
    surfaceHeight,
} from './technique.ts'

function empty(): Uint8Array {
    return new Uint8Array(PADDED ** 3)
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
                for (const [dx, dy, dz] of [
                    [1, 0, 0],
                    [-1, 0, 0],
                    [0, 1, 0],
                    [0, -1, 0],
                    [0, 0, 1],
                    [0, 0, -1],
                ] as const) {
                    count += blocks[paddedIndex(x + dx, y + dy, z + dz)] === AIR ? 1 : 0
                }
            }
        }
    }
    return count
}

test('a lone block has six faces; two touching blocks have ten, not twelve', () => {
    const blocks = empty()
    blocks[paddedIndex(5, 5, 5)] = ROCK
    const one = meshChunk(blocks, 0, 0, 0, false)
    assert.equal(one.faces, 6)
    assert.equal(one.positions.length, 6 * 4 * 3)
    assert.equal(one.indices.length, 6 * 6)
    blocks[paddedIndex(6, 5, 5)] = ROCK
    assert.equal(meshChunk(blocks, 0, 0, 0, false).faces, 10)
    assert.equal(meshChunk(blocks, 0, 0, 0, true).faces, 12, 'the break-it switch builds the two that touch')
})

test('a solid chunk in a solid world has no faces at all; as cubes it has 196,608', () => {
    const blocks = empty().fill(ROCK)
    assert.equal(meshChunk(blocks, 0, 0, 0, false).faces, 0)
    assert.equal(meshChunk(blocks, 0, 0, 0, true).faces, CHUNK ** 3 * 6)
})

test('every face is a unit square facing away from its block', () => {
    const blocks = empty()
    blocks[paddedIndex(3, 4, 5)] = GRASS
    const mesh = meshChunk(blocks, 100, 200, 300, false)
    for (let face = 0; face < mesh.faces; face++) {
        const p = (corner: number, axis: number): number => mesh.positions[(face * 4 + corner) * 3 + axis]!
        const n = [0, 1, 2].map((axis) => mesh.normals[face * 4 * 3 + axis]!)
        // The triangle's own normal, from its winding, must agree with the stored one.
        const u = [0, 1, 2].map((axis) => p(1, axis) - p(0, axis))
        const v = [0, 1, 2].map((axis) => p(2, axis) - p(0, axis))
        // Adding 0 turns the -0 a cross product can produce into 0, which strict equality tells apart.
        const cross = [u[1]! * v[2]! - u[2]! * v[1]!, u[2]! * v[0]! - u[0]! * v[2]!, u[0]! * v[1]! - u[1]! * v[0]!].map(
            (value) => value + 0,
        )
        assert.deepEqual(cross, n)
        // And the face sits on the side of the block its normal points to.
        const centre = [0, 1, 2].map((axis) => (p(0, axis) + p(2, axis)) / 2)
        assert.deepEqual(centre, [103.5 + n[0]! / 2, 204.5 + n[1]! / 2, 305.5 + n[2]! / 2])
    }
})

test('in generated terrain, the faces built are exactly the solid-to-air pairs', () => {
    const blocks = empty()
    let withSurface = 0
    for (const [cx, cy, cz] of [
        [0, 0, 0],
        [0, 1, 0],
        [-3, 1, 2],
        [2, 0, -4],
        [1, 1, 1],
    ] as const) {
        const solid = fillChunk(7, cx, cy, cz, blocks)
        const mesh = meshChunk(blocks, cx * CHUNK, cy * CHUNK, cz * CHUNK, false)
        assert.equal(mesh.faces, exposedFaces(blocks))
        assert.equal(meshChunk(blocks, 0, 0, 0, true).faces, solid * 6)
        withSurface += mesh.faces > 0 ? 1 : 0
        assert.ok(mesh.faces < solid * 6 * 0.2 || solid === 0, `${mesh.faces} faces for ${solid} blocks`)
    }
    assert.ok(withSurface >= 3)
})

test('the border is the neighbour: a face on a chunk edge is built by one side or by neither, never both', () => {
    const here = empty()
    const there = empty()
    fillChunk(7, 0, 1, 0, here)
    fillChunk(7, 1, 1, 0, there)
    let checked = 0
    for (let y = 0; y < CHUNK; y++) {
        for (let z = 0; z < CHUNK; z++) {
            // The last column of one chunk and the first of the next, as each chunk sees them.
            assert.equal(here[paddedIndex(CHUNK, y, z)], there[paddedIndex(0, y, z)])
            assert.equal(here[paddedIndex(CHUNK - 1, y, z)], there[paddedIndex(-1, y, z)])
            checked += 1
        }
    }
    assert.equal(checked, CHUNK * CHUNK)
})

test('the terrain is the same every time, and is layered grass over earth over rock', () => {
    assert.equal(surfaceHeight(3, 10, -20), surfaceHeight(3, 10, -20))
    const top = surfaceHeight(7, 100, 40)
    assert.ok(top > 12 && top < 52, `surface at ${top}`)
    assert.equal(blockAt(7, 100, top, 40), AIR)
    assert.notEqual(blockAt(7, 100, top - 1, 40), AIR)
    assert.equal(blockAt(7, 100, top - 3, 40), EARTH)
    assert.equal(blockAt(7, 100, top - 9, 40), ROCK)
    assert.equal(blockAt(7, 100, -5, 40), ROCK, 'solid below the world, so there is no underside to draw')
})

test('digging one block adds the faces of the hole; placing one on flat ground adds four', () => {
    const blocks = empty()
    const solid = fillChunk(7, 0, 0, 0, blocks)
    const before = meshChunk(blocks, 0, 0, 0, false).faces
    // A block deep inside rock: all six of its neighbours are solid, so digging it opens six faces.
    const dug = Int32Array.from([16, 4, 16, AIR])
    assert.equal(applyEdits(blocks, 0, 0, 0, dug), -1)
    assert.equal(meshChunk(blocks, 0, 0, 0, false).faces, before + 6)

    const flat = empty()
    for (let z = -1; z <= CHUNK; z++) {
        for (let x = -1; x <= CHUNK; x++) {
            flat[paddedIndex(x, -1, z)] = ROCK
            flat[paddedIndex(x, 0, z)] = ROCK
        }
    }
    const ground = meshChunk(flat, 0, 0, 0, false).faces
    assert.equal(ground, CHUNK * CHUNK)
    assert.equal(applyEdits(flat, 0, 0, 0, Int32Array.from([8, 1, 8, GRASS])), 1)
    // The new block shows five faces and hides the one it stands on.
    assert.equal(meshChunk(flat, 0, 0, 0, false).faces, ground + 4)
    assert.ok(solid > 0)
})

test('an edit in the border changes the faces of this chunk without changing its block count', () => {
    const blocks = empty().fill(ROCK)
    // The block just beyond the chunk's +x side is dug: one face of this chunk is now exposed.
    assert.equal(applyEdits(blocks, 0, 0, 0, Int32Array.from([CHUNK, 5, 5, AIR])), 0)
    assert.equal(meshChunk(blocks, 0, 0, 0, false).faces, 1)
    // An edit far away touches nothing.
    assert.equal(applyEdits(blocks, 0, 0, 0, Int32Array.from([500, 5, 5, AIR])), 0)
    assert.equal(meshChunk(blocks, 0, 0, 0, false).faces, 1)
})
