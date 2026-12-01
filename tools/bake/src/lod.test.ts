import assert from 'node:assert/strict'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

import { FLOATS_PER_VERTEX } from '@cutaway/core'
import type { MeshSource } from '@cutaway/core'

import { oneSidedDistance, pointTriangleDistance } from './distance.ts'
import { loadFlatMesh } from './gltf.ts'
import { bakeLodChain, boxOf } from './lod.ts'
import { simplifierReady, unweld, weld } from './simplify.ts'

const kitDir = fileURLToPath(new URL('../../../assets/kaykit-city-builder-bits/', import.meta.url))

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
    const box = boxOf(mesh)
    assert.equal(box.indices.length / 3, 10)
    assert.equal(flippedTriangles(box), 0)
})

test('a chain gets simpler and worse at every level, and its errors hold up when measured', async () => {
    await simplifierReady()
    for (const name of ['building_H_withoutBase', 'car_taxi', 'watertower']) {
        // oxlint-disable-next-line no-await-in-loop -- three small files, in order
        const mesh = await loadFlatMesh(`${kitDir}${name}.gltf`)
        const chain = bakeLodChain(mesh)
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
