import assert from 'node:assert/strict'
import { test } from 'node:test'

import {
    FLOATS_PER_VERTEX,
    TILE_QUAD_TOP,
    TILE_QUAD_WALLS,
    concatMeshTables,
    expandedSize,
    parseChunkRecipe,
    parseMeshTable,
    parseTileMesh,
    tileMeshLiveBytes,
    writeChunkRecipe,
    writeMeshTable,
    writeTileMesh,
} from './baked.ts'
import type { MeshTable } from './baked.ts'

function triangle(offset: number) {
    const vertices = new Float32Array(24)
    for (let i = 0; i < 24; i++) {
        vertices[i] = offset + i / 10
    }
    return {
        vertices,
        indices: new Uint16Array([0, 1, 2]),
        min: [offset, 0, -1],
        max: [offset + 1, 2, 1],
    }
}

test('a mesh table round-trips, and is read in place', () => {
    const quad = { ...triangle(5), indices: new Uint16Array([0, 1, 2, 2, 1, 0]) }
    const bytes = writeMeshTable([triangle(0), quad])
    const table = parseMeshTable(bytes.buffer)
    assert.equal(table.modelCount, 2)
    assert.deepEqual([...table.vertexStart], [0, 3])
    assert.deepEqual([...table.vertexCount], [3, 3])
    assert.deepEqual([...table.indexStart], [0, 3])
    assert.deepEqual([...table.indexCount], [3, 6])
    assert.deepEqual([...table.min.subarray(3, 6)], [5, 0, -1])
    assert.deepEqual([...table.max.subarray(3, 6)], [6, 2, 1])
    assert.equal(table.vertices.length, 48)
    assert.ok(Math.abs((table.vertices[24 + 7] ?? 0) - 5.7) < 1e-6)
    assert.deepEqual([...table.indices], [0, 1, 2, 0, 1, 2, 2, 1, 0])
    assert.equal(table.vertices.buffer, bytes.buffer, 'views, not copies')
})

test('anything else is rejected as a mesh table or a recipe', () => {
    assert.throws(() => parseMeshTable(new ArrayBuffer(64)))
    assert.throws(() => parseChunkRecipe(new ArrayBuffer(64), 24))
    assert.throws(() => parseChunkRecipe(new ArrayBuffer(3), 24))
})

test('a chunk recipe round-trips within its quantisation', () => {
    const source = {
        cx: 31,
        cz: 2,
        district: 3,
        count: 3,
        x: [0.5, 12, 23.5],
        z: [23.9, 0.1, 12],
        yaw: [0, Math.PI, -Math.PI / 2],
        scale: [1, 0.55, 3.2],
        model: [4, 12, 20],
    }
    const bytes = writeChunkRecipe(source, 24)
    assert.equal(bytes.byteLength, 12 + 3 * 8)
    const recipe = parseChunkRecipe(bytes.buffer, 24)
    assert.equal(recipe.cx, 31)
    assert.equal(recipe.cz, 2)
    assert.equal(recipe.district, 3)
    assert.equal(recipe.count, 3)
    for (let i = 0; i < 3; i++) {
        assert.ok(Math.abs((recipe.x[i] ?? 0) - (source.x[i] ?? 0)) < 0.001, 'x within a millimetre')
        assert.ok(Math.abs((recipe.z[i] ?? 0) - (source.z[i] ?? 0)) < 0.001)
        assert.ok(Math.abs((recipe.scale[i] ?? 0) - (source.scale[i] ?? 0)) <= 1 / 128)
        assert.equal(recipe.model[i], source.model[i])
    }
    assert.ok(Math.abs((recipe.yawRad[2] ?? 0) - Math.PI * 1.5) < 0.001, 'yaw wraps into a turn')
})

test('the expanded size is what the instances add up to', () => {
    const table = parseMeshTable(writeMeshTable([triangle(0), triangle(1)]).buffer)
    const size = expandedSize({ count: 3, model: [0, 1, 1] }, table)
    assert.deepEqual(size, { vertices: 9, indices: 9, bytes: 9 * 32 + 9 * 2 })
})

/** A mesh table of `count` one-triangle models; model m starts at x = `tag + m`. */
function tinyTable(count: number, tag: number): MeshTable {
    return parseMeshTable(writeMeshTable(Array.from({ length: count }, (_, m) => triangle(tag + m))).buffer)
}

test('two mesh tables join into one that numbers the second after the first', () => {
    const joined = concatMeshTables(tinyTable(2, 10), tinyTable(3, 50))
    assert.equal(joined.modelCount, 5)
    for (const [m, x] of [10, 11, 50, 51, 52].entries()) {
        const firstVertex = joined.vertexStart[m] ?? 0
        assert.equal(joined.vertices[firstVertex * FLOATS_PER_VERTEX], x, `model ${m}`)
        assert.equal(joined.min[m * 3], x)
        assert.equal(joined.indexCount[m], 3)
        // Indices stay relative to the model's own first vertex.
        assert.deepEqual(
            [...joined.indices.subarray(joined.indexStart[m] ?? 0, (joined.indexStart[m] ?? 0) + 3)],
            [0, 1, 2],
        )
    }
})

/** A top over cells i..i + w by j..j + d, `high` steps up, in the first colour. */
function topOver(i: number, j: number, w: number, d: number, high: number): number[] {
    return [TILE_QUAD_TOP, 0, i, j, w, d, high, 0]
}

test('a tile mesh expands each rectangle into a quad that faces the way its kind says', () => {
    const quads = [
        // A top over cells 2..5 by 1..3, three steps up.
        ...topOver(2, 1, 3, 2, 3),
        // One wall of each kind along line 4, cells 1..3, from one step up to three.
        ...TILE_QUAD_WALLS.flatMap((kind) => [kind, 1, 4, 1, 2, 0, 3, 1]),
    ]
    const bytes = writeTileMesh({ span: 8, cellM: 2, stepM: 0.5, colours: [0.1, 0.2, 0.3, 0.4], quads })
    assert.equal(bytes.byteLength, 24 + 16 + 5 * 8)
    const mesh = parseTileMesh(bytes.buffer)
    assert.equal(mesh.triangleCount, 10)
    assert.equal(mesh.vertexCount, 20)
    assert.equal(mesh.bytes, tileMeshLiveBytes(5))
    assert.equal(mesh.heightM, 1.5)
    const part = mesh.parts[0]
    if (part === undefined) {
        throw new Error('the mesh has no part')
    }
    const at = (v: number, k: number): number => part.vertices[v * FLOATS_PER_VERTEX + k] ?? 0
    // The top: x 4..10, z 2..6, at y 1.5, in the first colour.
    assert.deepEqual([at(0, 0), at(0, 1), at(0, 2), at(2, 0), at(2, 2)], [4, 1.5, 2, 10, 6])
    assert.ok(Math.abs(at(0, 6) - 0.1) < 1e-6 && Math.abs(at(0, 7) - 0.2) < 1e-6)
    const expectNormal = [
        [0, 1, 0],
        [1, 0, 0],
        [-1, 0, 0],
        [0, 0, 1],
        [0, 0, -1],
    ]
    for (let q = 0; q < 5; q++) {
        const a: number = part.indices[q * 6] ?? 0
        const b: number = part.indices[q * 6 + 1] ?? 0
        const c: number = part.indices[q * 6 + 2] ?? 0
        const ux: number = at(b, 0) - at(a, 0)
        const uy: number = at(b, 1) - at(a, 1)
        const uz: number = at(b, 2) - at(a, 2)
        const vx: number = at(c, 0) - at(a, 0)
        const vy: number = at(c, 1) - at(a, 1)
        const vz: number = at(c, 2) - at(a, 2)
        const [nx = 0, ny = 0, nz = 0] = expectNormal[q] ?? []
        // The winding and the stored normal both point the way the kind says.
        const facing: number = (uy * vz - uz * vy) * nx + (uz * vx - ux * vz) * ny + (ux * vy - uy * vx) * nz
        assert.ok(facing > 0, `quad ${q} winding`)
        assert.ok(at(a, 3) * nx + at(a, 4) * ny + at(a, 5) * nz > 0.8, `quad ${q} normal`)
    }
    // Walls stand on the edge their kind faces: +x on the far side of line 4, -x on the near side.
    assert.equal(at(4, 0), 10)
    assert.equal(at(8, 0), 8)
    assert.deepEqual([at(4, 1), at(5, 1)], [0.5, 1.5], 'from the lower step to the higher')
})

test('a tile mesh that will not fit in bytes is refused', () => {
    assert.throws(() => writeTileMesh({ span: 300, cellM: 1, stepM: 1, colours: [], quads: [] }))
    assert.throws(() => writeTileMesh({ span: 8, cellM: 1, stepM: 1, colours: [], quads: [0, 0, 0, 0, 0, 0, 256, 0] }))
})
