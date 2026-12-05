import assert from 'node:assert/strict'
import { test } from 'node:test'

import { lessonProblems, lookAt, mat4, multiply, perspective } from '@cutaway/core'

import { ERAS, drawEra, drawSprites } from './eras.ts'
import type { EraInputs } from './eras.ts'
import { createHallLesson, erasLesson, hardwareLesson, pixelsLesson, shadersLesson, trianglesLesson } from './lesson.ts'
import { assembleModel, createProjected, smoothNormals } from './mesh.ts'
import { createPicture, createTally } from './technique.ts'

function no(): boolean {
    return false
}

/** A pyramid on the floor tile: four slanted faces, each with its own three vertices. */
function pyramid(): EraInputs {
    const tip = [0, 1, 0]
    const base = [
        [-0.5, 0, -0.5],
        [-0.5, 0, 0.5],
        [0.5, 0, 0.5],
        [0.5, 0, -0.5],
    ]
    const positions: number[] = []
    const normals: number[] = []
    const colors: number[] = []
    const indices: number[] = []
    for (let side = 0; side < 4; side++) {
        const a = base[side] ?? tip
        const b = base[(side + 1) % 4] ?? tip
        positions.push(...a, ...b, ...tip)
        // Outwards and up: near enough for a test that counts.
        const out = [(a[0] ?? 0) + (b[0] ?? 0), 0.5, (a[2] ?? 0) + (b[2] ?? 0)]
        normals.push(...out, ...out, ...out)
        colors.push(0.8, 0.3, 0.2, 0.8, 0.3, 0.2, 0.8, 0.3, 0.2)
        indices.push(side * 3, side * 3 + 1, side * 3 + 2)
    }
    const model = assembleModel([{ positions, normals, colors, indices, x: 0, z: 0, yawRad: 0, scale: 1 }])
    smoothNormals(model, 0.5)
    const camera = multiply(
        mat4(),
        perspective(mat4(), 0.6, 4 / 3, 0.5, 12, true),
        lookAt(mat4(), 0, 1.5, 4.3, 0, 0.6, 0),
    )
    return {
        model,
        projected: createProjected(model),
        camera,
        turnRad: 0.3,
        light: { dir: [0.4, 0.8, 0.45], key: [1, 0.95, 0.9], sky: [0.3, 0.35, 0.45], ground: [0.1, 0.1, 0.1] },
        toEye: [0, 0.2, 0.98],
        perspective: true,
    }
}

function drawn(id: string): { vertices: number; triangles: number; colored: number; lit: number; vertexCount: number } {
    const inputs = pyramid()
    const era = ERAS.findIndex((each) => each.id === id)
    const info = ERAS[era]
    assert.ok(info)
    const sprites = id === 'sprites' ? drawSprites(inputs, info.widthPx, info.heightPx) : []
    const tally = createTally()
    const count = { lit: 0 }
    drawEra(era, createPicture(info.widthPx, info.heightPx), inputs, sprites, tally, count)
    return { ...tally, lit: count.lit, vertexCount: inputs.model.vertexCount }
}

test('1979 lands every vertex and fills no triangle', () => {
    const lines = drawn('lines')
    assert.equal(lines.vertices, lines.vertexCount)
    assert.equal(lines.triangles, 0)
    assert.equal(lines.lit, 0)
    assert.ok(lines.colored > 0)
})

test('1985 copies a picture: no vertex is landed and no light worked out while it runs', () => {
    const sprites = drawn('sprites')
    assert.equal(sprites.vertices, 0)
    assert.equal(sprites.triangles, 0)
    assert.equal(sprites.lit, 0)
    assert.ok(sprites.colored > 0)
})

test('the light is worked out once a triangle in 1992, once a vertex in 1996, once a pixel in 2001', () => {
    const flat = drawn('flat')
    // The pyramid's back faces are lit before the fill finds them facing away: the sum is per triangle sent.
    assert.equal(flat.lit, 12)
    assert.ok(flat.triangles > 0 && flat.triangles <= 12)
    const vertex = drawn('vertex')
    assert.equal(vertex.lit, vertex.vertexCount)
    const pixel = drawn('pixel')
    assert.equal(pixel.lit, pixel.colored)
    assert.ok(pixel.lit > vertex.lit)
})

test('every room lesson fits the caption rules', () => {
    assert.deepEqual(lessonProblems(createHallLesson({ inRoom: no })), [])
    assert.deepEqual(lessonProblems(pixelsLesson({ lensOn: no, resized: no, apart: no, broken: no })), [])
    assert.deepEqual(lessonProblems(trianglesLesson({ stepped: no, lensOn: no, broken: no })), [])
    assert.deepEqual(lessonProblems(hardwareLesson({ moreWorkers: no, broken: no })), [])
    assert.deepEqual(lessonProblems(shadersLesson({ swapped: no, swaying: no, tapped: no, broken: no })), [])
    assert.deepEqual(lessonProblems(erasLesson({ reached: no })), [])
})
