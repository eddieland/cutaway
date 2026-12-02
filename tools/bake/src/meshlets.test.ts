import assert from 'node:assert/strict'
import { test } from 'node:test'

import { createRng } from '@cutaway/core'

import { BOUNDS_STRIDE, buildMeshletSet, icosphere, moonMesh } from './meshlets.ts'

// A small moon: the same code as the baked one, four subdivisions (5,120 triangles) instead of seven.
const moon = moonMesh(7, 4, 10)
const triangleCount = moon.indices.length / 3

/** The triangle's three vertex indices in the mesh, sorted, as one key. */
function key(a: number, b: number, c: number): string {
    return [a, b, c].toSorted((x, y) => x - y).join(',')
}

test('an icosphere subdivided n times has 20 * 4^n triangles and every vertex on the unit sphere', () => {
    const sphere = icosphere(3)
    assert.equal(sphere.indices.length / 3, 20 * 4 ** 3)
    // Euler: V - E + F = 2 with E = 3F/2, so V = F/2 + 2. Shared midpoints, not duplicates.
    assert.equal(sphere.positions.length / 3, (20 * 4 ** 3) / 2 + 2)
    for (let v = 0; v < sphere.positions.length; v += 3) {
        const r = Math.hypot(sphere.positions[v] ?? 0, sphere.positions[v + 1] ?? 0, sphere.positions[v + 2] ?? 0)
        assert.ok(Math.abs(r - 1) < 1e-6)
    }
})

test('the same seed makes the same moon, and another seed another', () => {
    assert.deepEqual(moonMesh(7, 3, 10).positions, moonMesh(7, 3, 10).positions)
    assert.notDeepEqual(moonMesh(8, 3, 10).positions, moonMesh(7, 3, 10).positions)
})

for (const maxTriangles of [32, 64, 124]) {
    test(`clusters of ${maxTriangles}: every triangle in exactly one cluster, none over the size`, async () => {
        const set = await buildMeshletSet(moon, maxTriangles)
        const wanted = new Map<string, number>()
        for (let t = 0; t < triangleCount; t++) {
            const k = key(moon.indices[t * 3] ?? 0, moon.indices[t * 3 + 1] ?? 0, moon.indices[t * 3 + 2] ?? 0)
            wanted.set(k, (wanted.get(k) ?? 0) + 1)
        }
        let seen = 0
        for (let c = 0; c < set.clusterCount; c++) {
            const [vertexOffset = 0, byteOffset = 0, vertexCount = 0, triangles = 0] = set.clusters.subarray(c * 4)
            assert.ok(triangles >= 1 && triangles <= maxTriangles)
            assert.ok(vertexCount <= 64)
            for (let t = 0; t < triangles; t++) {
                const corner = (i: number): number => {
                    const local = set.triangles[byteOffset + t * 3 + i] ?? 255
                    assert.ok(local < vertexCount)
                    return set.vertices[vertexOffset + local] ?? -1
                }
                const k = key(corner(0), corner(1), corner(2))
                const left = wanted.get(k) ?? 0
                assert.ok(left > 0, `triangle ${k} of cluster ${c} is in the mesh, once`)
                wanted.set(k, left - 1)
                seen += 1
            }
        }
        assert.equal(seen, triangleCount)
    })
}

test('the cone never culls a cluster that has a triangle facing the camera', async () => {
    const set = await buildMeshletSet(moon, 64)
    const p = moon.positions
    const rng = createRng(3)
    let culled = 0
    for (let trial = 0; trial < 60; trial++) {
        // Cameras all round the moon, from just above its surface to far away.
        const z = rng.next() * 2 - 1
        const angle = rng.next() * Math.PI * 2
        const distance = 12 + rng.next() ** 2 * 80
        const ring = Math.sqrt(1 - z * z)
        const eye = [ring * Math.cos(angle) * distance, ring * Math.sin(angle) * distance, z * distance]
        for (let c = 0; c < set.clusterCount; c++) {
            const b = set.bounds.subarray(c * BOUNDS_STRIDE, c * BOUNDS_STRIDE + BOUNDS_STRIDE)
            const dx = (b[0] ?? 0) - (eye[0] ?? 0)
            const dy = (b[1] ?? 0) - (eye[1] ?? 0)
            const dz = (b[2] ?? 0) - (eye[2] ?? 0)
            const away =
                dx * (b[4] ?? 0) + dy * (b[5] ?? 0) + dz * (b[6] ?? 0) >=
                (b[7] ?? 1) * Math.hypot(dx, dy, dz) + (b[3] ?? 0)
            if (!away) {
                continue
            }
            culled += 1
            const [vertexOffset = 0, byteOffset = 0, , triangles = 0] = set.clusters.subarray(c * 4)
            for (let t = 0; t < triangles; t++) {
                const v = [0, 1, 2].map(
                    (i) => (set.vertices[vertexOffset + (set.triangles[byteOffset + t * 3 + i] ?? 0)] ?? 0) * 3,
                )
                const [a = 0, bb = 0, cc = 0] = v
                const ux = (p[bb] ?? 0) - (p[a] ?? 0)
                const uy = (p[bb + 1] ?? 0) - (p[a + 1] ?? 0)
                const uz = (p[bb + 2] ?? 0) - (p[a + 2] ?? 0)
                const vx = (p[cc] ?? 0) - (p[a] ?? 0)
                const vy = (p[cc + 1] ?? 0) - (p[a + 1] ?? 0)
                const vz = (p[cc + 2] ?? 0) - (p[a + 2] ?? 0)
                const nx = uy * vz - uz * vy
                const ny = uz * vx - ux * vz
                const nz = ux * vy - uy * vx
                const toEye =
                    nx * ((eye[0] ?? 0) - (p[a] ?? 0)) +
                    ny * ((eye[1] ?? 0) - (p[a + 1] ?? 0)) +
                    nz * ((eye[2] ?? 0) - (p[a + 2] ?? 0))
                assert.ok(toEye <= 1e-6, `cluster ${c} was culled with a triangle facing the camera`)
            }
        }
    }
    // And the test does its job: a share of the moon is culled as facing away. On this small moon each cluster spans
    // a wide patch, so its cone is wide; about a sixth. The baked moon, finer, gives more.
    assert.ok(culled > set.clusterCount * 60 * 0.1, `${culled} culls in 60 views of ${set.clusterCount} clusters`)
})
