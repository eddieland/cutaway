import assert from 'node:assert/strict'
import { test } from 'node:test'

import { expandedSize, parseChunkRecipe, parseMeshTable, writeChunkRecipe, writeMeshTable } from '@cutaway/core'
import type { MeshSource } from '@cutaway/core'

import { expandChunk } from './expand.ts'

/** A box model standing on the ground: 8 corners, each with an outward-ish normal. */
function box(halfX: number, height: number, halfZ: number): MeshSource {
    const vertices: number[] = []
    for (const y of [0, height]) {
        for (const z of [-halfZ, halfZ]) {
            for (const x of [-halfX, halfX]) {
                const nx = Math.sign(x)
                const nz = Math.sign(z)
                const length = Math.hypot(nx, nz)
                vertices.push(x, y, z, nx / length, 0, nz / length, 0.25, 0.75)
            }
        }
    }
    return {
        vertices: new Float32Array(vertices),
        indices: new Uint16Array([0, 1, 2, 2, 1, 3, 4, 6, 5, 5, 6, 7]),
        min: [-halfX, 0, -halfZ],
        max: [halfX, height, halfZ],
    }
}

const kit = parseMeshTable(writeMeshTable([box(1, 2, 0.5), box(0.1, 0.2, 0.1), box(1, 4, 0.5)]).buffer)

function recipeOf(instances: readonly [model: number, x: number, z: number, yaw: number][]) {
    const bytes = writeChunkRecipe(
        {
            cx: 1,
            cz: 2,
            district: 0,
            count: instances.length,
            x: instances.map((item) => item[1]),
            z: instances.map((item) => item[2]),
            yaw: instances.map((item) => item[3]),
            scale: instances.map(() => 1),
            model: instances.map((item) => item[0]),
        },
        24,
    )
    return parseChunkRecipe(bytes.buffer, 24)
}

test('an instance lands where the recipe says, turned the way the shader turns it', () => {
    const chunk = expandChunk(recipeOf([[0, 10, 6, Math.PI / 2]]), kit, {
        chunkSizeM: 24,
        occlusion: false,
    })
    assert.equal(chunk.parts.length, 1)
    const v = chunk.parts[0]?.vertices ?? new Float32Array(0)
    // Corner (-1, 0, -0.5) turned a quarter turn: x' = z, z' = -x.
    assert.ok(Math.abs((v[0] ?? 0) - (10 - 0.5)) < 1e-3)
    assert.ok(Math.abs(v[1] ?? 0) < 1e-6)
    assert.ok(Math.abs((v[2] ?? 0) - (6 + 1)) < 1e-3)
    // Its normal turns with it and stays unit length when occlusion is off.
    assert.ok(Math.abs(Math.hypot(v[3] ?? 0, v[4] ?? 0, v[5] ?? 0) - 1) < 1e-5)
    assert.equal(v[6], 0.25)
    assert.equal(chunk.heightM, 2)
    assert.equal(chunk.cx, 1)
    assert.equal(chunk.cz, 2)
})

test('the expanded size matches what the manifest promised', () => {
    const recipe = recipeOf([
        [0, 4, 4, 0],
        [1, 8, 8, 1],
        [1, 9, 9, 2],
    ])
    const chunk = expandChunk(recipe, kit, { chunkSizeM: 24 })
    const size = expandedSize(recipe, kit)
    assert.equal(chunk.vertexCount, size.vertices)
    assert.equal(chunk.triangleCount * 3, size.indices)
    assert.equal(chunk.bytes, size.bytes)
})

test('a chunk is cut into parts no larger than asked, with indices local to each part', () => {
    const instances: [number, number, number, number][] = []
    for (let i = 0; i < 10; i++) {
        instances.push([0, 2 + i * 2, 5, 0])
    }
    const chunk = expandChunk(recipeOf(instances), kit, { chunkSizeM: 24, maxPartVertices: 24 })
    assert.equal(chunk.parts.length, 4, 'three boxes of eight vertices per part, then one left over')
    let vertices = 0
    for (const part of chunk.parts) {
        const count = part.vertices.length / 8
        assert.ok(count <= 24)
        for (const index of part.indices) {
            assert.ok(index < count)
        }
        vertices += count
    }
    assert.equal(vertices, 80)
    assert.equal(chunk.vertexCount, 80)
})

test('ambient occlusion darkens the foot of a wall and the gap between neighbours', () => {
    const alone = expandChunk(recipeOf([[0, 12, 12, 0]]), kit, { chunkSizeM: 24 })
    const v = alone.parts[0]?.vertices ?? new Float32Array(0)
    const openAt = (vertex: number, from = v): number =>
        Math.hypot(from[vertex * 8 + 3] ?? 0, from[vertex * 8 + 4] ?? 0, from[vertex * 8 + 5] ?? 0)
    // Vertices 0..3 are at the ground, 4..7 at the top.
    assert.ok(openAt(0) < 0.85, `foot ${openAt(0)}`)
    assert.ok(openAt(4) > 0.95, `top ${openAt(4)}`)

    // A taller box right beside the first shades the side that faces it.
    const pair = expandChunk(
        recipeOf([
            [0, 12, 12, 0],
            [2, 14.4, 12, 0],
        ]),
        kit,
        { chunkSizeM: 24 },
    )
    const p = pair.parts[0]?.vertices ?? new Float32Array(0)
    // Vertex 5 is a top corner on the +x side, facing the neighbour; vertex 4 faces away.
    assert.ok(openAt(5, p) < openAt(5) - 0.03, `${openAt(5, p)} vs ${openAt(5)}`)
    assert.ok(Math.abs(openAt(4, p) - openAt(4)) < 0.02)
})

test('expansion is deterministic', () => {
    const recipe = recipeOf([
        [0, 5, 5, 0.3],
        [1, 6.5, 5, 1.1],
        [0, 7, 7, 2],
    ])
    const a = expandChunk(recipe, kit, { chunkSizeM: 24 })
    const b = expandChunk(recipe, kit, { chunkSizeM: 24 })
    assert.deepEqual(a, b)
})
