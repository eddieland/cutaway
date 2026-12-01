import assert from 'node:assert/strict'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

import { FLOATS_PER_VERTEX } from '@cutaway/core'
import type { MeshSource } from '@cutaway/core'

import { Palette, averageUv } from './colour.ts'
import { oneSidedDistance, pointTriangleDistance } from './distance.ts'
import { loadFlatMesh } from './gltf.ts'
import { bakeLodChain, boxOf } from './lod.ts'
import { decodePng, readPng } from './png.ts'
import { dominantUv, simplifierReady, unweld, weld } from './simplify.ts'

const kitDir = fileURLToPath(new URL('../../../assets/kaykit-city-builder-bits/', import.meta.url))
const palette = new Palette(await readPng(`${kitDir}citybits_texture.png`))

/** Every triangle's winding against the normals stored at its corners: how many disagree. */
function flippedTriangles(mesh: MeshSource): number {
    const at = (index: number, offset: number): number => mesh.vertices[index * FLOATS_PER_VERTEX + offset] ?? 0
    let flipped = 0
    for (let t = 0; t < mesh.indices.length; t += 3) {
        const [a = 0, b = 0, c = 0] = mesh.indices.subarray(t, t + 3)
        const ux = at(b, 0) - at(a, 0)
        const uy = at(b, 1) - at(a, 1)
        const uz = at(b, 2) - at(a, 2)
        const vx = at(c, 0) - at(a, 0)
        const vy = at(c, 1) - at(a, 1)
        const vz = at(c, 2) - at(a, 2)
        const dot = (uy * vz - uz * vy) * at(a, 3) + (uz * vx - ux * vz) * at(a, 4) + (ux * vy - uy * vx) * at(a, 5)
        flipped += dot <= 0 ? 1 : 0
    }
    return flipped
}

/** Distance from a point to the triangle (0,0,0), (1,0,0), (0,1,0). */
function d(x: number, y: number, z: number): number {
    return pointTriangleDistance(x, y, z, 0, 0, 0, 1, 0, 0, 0, 1, 0)
}

test('the distance from a point to a triangle, in each kind of region', () => {
    assert.equal(d(0.25, 0.25, 2), 2, 'above the face')
    assert.equal(d(-3, -4, 0), 5, 'beyond a corner')
    assert.equal(d(0.5, -2, 0), 2, 'beyond an edge')
    assert.ok(Math.abs(d(1, 1, 0) - Math.SQRT1_2) < 1e-9, 'beyond the long edge')
})

test('welding and splitting again changes no triangle', async () => {
    const mesh = await loadFlatMesh(`${kitDir}building_A_withoutBase.gltf`)
    const welded = weld(mesh)
    assert.ok(welded.positions.length / 3 < mesh.vertices.length / FLOATS_PER_VERTEX, 'welding joins vertices')
    const back = unweld(welded, welded.indices, mesh)
    assert.equal(back.indices.length, mesh.indices.length)
    assert.equal(oneSidedDistance(back, mesh), 0)
    assert.equal(flippedTriangles(back), 0)
})

test('a box has ten triangles that face outwards and enclose the model', async () => {
    const mesh = await loadFlatMesh(`${kitDir}building_C_withoutBase.gltf`)
    const box = boxOf(mesh, palette)
    assert.equal(box.indices.length / 3, 10)
    assert.equal(flippedTriangles(box), 0)
})

test('a chain gets simpler and worse at every level, and its errors hold up when measured', async () => {
    await simplifierReady()
    for (const name of ['building_H_withoutBase', 'car_taxi', 'watertower']) {
        // oxlint-disable-next-line no-await-in-loop -- three small files, in order
        const mesh = await loadFlatMesh(`${kitDir}${name}.gltf`)
        const chain = bakeLodChain(mesh, palette)
        assert.ok(chain.length >= 3, `${name}: at least two levels below the original`)
        assert.equal(chain[0]?.errorM, 0)
        for (let level = 1; level < chain.length; level++) {
            const fine = chain[level - 1]
            const coarse = chain[level]
            assert.ok(fine !== undefined && coarse !== undefined)
            assert.ok(coarse.triangles <= fine.triangles * 0.7, `${name} level ${level}: fewer triangles`)
            assert.ok(coarse.errorM > fine.errorM, `${name} level ${level}: more error`)
            assert.equal(flippedTriangles(coarse.mesh), 0, `${name} level ${level}: normals agree with winding`)
            // Every corner of the level lies within its recorded error of the original's surface. The
            // simplifier's figure is an estimate, so allow it a quarter more.
            const measured = oneSidedDistance(coarse.mesh, mesh)
            assert.ok(measured <= coarse.errorM * 1.25 + 1e-4, `${name} level ${level}: ${measured} > ${coarse.errorM}`)
        }
        assert.equal(chain.at(-1)?.kind, 'box', `${name}: ends in its box`)
    }
})

/** Which palette swatch a UV is in. */
function swatchOf(uv: readonly number[]): number {
    return Math.floor((uv[0] ?? 0) * 8) + Math.floor((uv[1] ?? 0) * 4) * 8
}

test('a building keeps its roof and its walls their own colours at every simplified level', async () => {
    await simplifierReady()
    for (const name of ['building_C_withoutBase', 'building_H_withoutBase']) {
        // oxlint-disable-next-line no-await-in-loop -- two small files, in order
        const mesh = await loadFlatMesh(`${kitDir}${name}.gltf`)
        const roof = swatchOf(dominantUv(mesh, 0, 1, 0))
        const wall = swatchOf(dominantUv(mesh, 0, 0, 1))
        assert.notEqual(roof, wall, `${name}: the roof and the front are different colours to begin with`)
        for (const [k, level] of bakeLodChain(mesh, palette).entries()) {
            // The box is coloured by average, not by the commonest swatch: the next test is about that.
            if (level.kind === 'box') {
                continue
            }
            assert.equal(swatchOf(dominantUv(level.mesh, 0, 1, 0)), roof, `${name} level ${k}: the roof`)
            assert.equal(swatchOf(dominantUv(level.mesh, 0, 0, 1)), wall, `${name} level ${k}: the front`)
        }
    }
})

/** How far apart two colours are, in linear light: 0 is the same, 1.7 is black against white. */
function colourGap(a: Float32Array, b: Float32Array): number {
    return Math.hypot((a[0] ?? 0) - (b[0] ?? 0), (a[1] ?? 0) - (b[1] ?? 0), (a[2] ?? 0) - (b[2] ?? 0))
}

/** Whether a triangle with this normal faces the front, +z. */
function front(_fx: number, _fy: number, fz: number): boolean {
    return fz >= 0.5
}

test('a box face is the average colour of the side it replaces, not the commonest', async () => {
    const mesh = await loadFlatMesh(`${kitDir}building_H_withoutBase.gltf`)
    // The true average of the front, straight from the triangles.
    const sum = new Float32Array(3)
    const colour = new Float32Array(3)
    let total = 0
    for (let t = 0; t < mesh.indices.length; t += 3) {
        const corners = [mesh.indices[t] ?? 0, mesh.indices[t + 1] ?? 0, mesh.indices[t + 2] ?? 0]
        const at = (corner: number, k: number): number => mesh.vertices[(corners[corner] ?? 0) * 8 + k] ?? 0
        const ux = at(1, 0) - at(0, 0)
        const uy = at(1, 1) - at(0, 1)
        const vx = at(2, 0) - at(0, 0)
        const vy = at(2, 1) - at(0, 1)
        // A triangle that faces +z has all its area in its x-y projection.
        const area = ux * vy - uy * vx
        if (area <= 0 || at(0, 5) < 0.5) {
            continue
        }
        palette.linearAt((at(0, 6) + at(1, 6) + at(2, 6)) / 3, (at(0, 7) + at(1, 7) + at(2, 7)) / 3, colour, 0)
        sum[0] = (sum[0] ?? 0) + (colour[0] ?? 0) * area
        sum[1] = (sum[1] ?? 0) + (colour[1] ?? 0) * area
        sum[2] = (sum[2] ?? 0) + (colour[2] ?? 0) * area
        total += area
    }
    const average = sum.map((channel) => channel / total)
    const chosen = new Float32Array(3)
    const commonest = new Float32Array(3)
    const [u, v] = averageUv(mesh, palette, front)
    palette.linearAt(u, v, chosen, 0)
    const [du, dv] = dominantUv(mesh, 0, 0, 1)
    palette.linearAt(du, dv, commonest, 0)
    assert.ok(colourGap(chosen, average) < 0.06, `the palette has a colour within ${colourGap(chosen, average)}`)
    assert.ok(colourGap(chosen, average) < colourGap(commonest, average) / 2, 'and it is far nearer than the commonest')
})

test('the PNG reader undoes every scanline filter', async () => {
    const picture = await readPng(`${kitDir}citybits_texture.png`)
    assert.equal(picture.width, 1024)
    assert.equal(picture.height, 1024)
    assert.equal(picture.rgba.length, 1024 * 1024 * 4)
    // The palette is opaque swatches: every alpha is full, and a swatch's middle is one colour across.
    assert.ok(picture.rgba.every((byte, i) => i % 4 !== 3 || byte === 255))
    const at = (x: number, y: number): number[] => [
        ...picture.rgba.subarray((y * 1024 + x) * 4, (y * 1024 + x) * 4 + 3),
    ]
    assert.deepEqual(at(300, 60), at(330, 60))
    assert.notDeepEqual(at(300, 60), at(560, 60), 'two swatches differ')
    assert.throws(() => decodePng(new Uint8Array(64)), /not a PNG/u)
})
