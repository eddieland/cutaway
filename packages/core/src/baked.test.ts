import assert from 'node:assert/strict'
import { test } from 'node:test'

import { expandedSize, parseChunkRecipe, parseMeshTable, writeChunkRecipe, writeMeshTable } from './baked.ts'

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
