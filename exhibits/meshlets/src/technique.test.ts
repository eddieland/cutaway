import assert from 'node:assert/strict'
import { test } from 'node:test'

import { sphereInFrustum } from '@cutaway/core'

import {
    BOUNDS_STRIDE,
    CLUSTER_STRIDE,
    DRAWN,
    FACING_AWAY,
    OUTSIDE,
    clusterVerdict,
    cullClusters,
    facesAway,
    paddedTriangles,
} from './technique.ts'

/** A cluster's bounds: center, radius, cone axis, and a cone of normals `spreadDeg` wide either side of the axis. */
function cluster(center: readonly number[], radius: number, axis: readonly number[], spreadDeg: number): number[] {
    // As meshoptimizer writes it: the sine of the half-angle, and 1 (never) once the normals spread past about 84°.
    const cutoff = Math.cos((spreadDeg * Math.PI) / 180) <= 0.1 ? 1 : Math.sin((spreadDeg * Math.PI) / 180)
    return [...center, radius, ...axis, cutoff]
}

/** n clusters spread evenly over a sphere of radius 1, each facing outwards. */
function shell(n: number, spreadDeg: number): Float32Array {
    const out = new Float32Array(n * BOUNDS_STRIDE)
    const golden = Math.PI * (3 - Math.sqrt(5))
    for (let i = 0; i < n; i++) {
        const y = 1 - ((i + 0.5) / n) * 2
        const ring = Math.sqrt(1 - y * y)
        const x = Math.cos(golden * i) * ring
        const z = Math.sin(golden * i) * ring
        out.set(cluster([x, y, z], 0.08, [x, y, z], spreadDeg), i * BOUNDS_STRIDE)
    }
    return out
}

/** A box of a frustum, |x|, |y|, |z| <= 5, as six inward planes (n·p + d >= 0 inside). */
const BOX = new Float32Array([1, 0, 0, 5, -1, 0, 0, 5, 0, 1, 0, 5, 0, -1, 0, 5, 0, 0, 1, 5, 0, 0, -1, 5])
const BOTH = { frustum: true, cone: true }

test('flat ground faces away only from below', () => {
    const ground = new Float32Array(cluster([0, 0, 0], 1, [0, 1, 0], 0))
    assert.equal(facesAway(ground, 0, 0, 5, 0), false)
    assert.equal(facesAway(ground, 0, 3, 0.5, 0), false)
    assert.equal(facesAway(ground, 0, 0, -5, 0), true)
    // Just under the plane but inside the sphere: the sphere's radius keeps the test conservative.
    assert.equal(facesAway(ground, 0, 0, -0.5, 0), false)
})

test('a cone of normals spread too wide never faces away', () => {
    const wide = new Float32Array(cluster([0, 0, 0], 1, [0, 1, 0], 90))
    for (const eye of [
        [0, -10, 0],
        [10, 0, 0],
        [0, 10, 0],
    ]) {
        assert.equal(facesAway(wide, 0, eye[0] ?? 0, eye[1] ?? 0, eye[2] ?? 0), false)
    }
})

test('from outside a ball, about the far half faces away, and nothing facing the eye does', () => {
    const n = 2000
    const bounds = shell(n, 20)
    const eye = [0, 0, 10]
    let away = 0
    for (let c = 0; c < n; c++) {
        if (facesAway(bounds, c, eye[0] ?? 0, eye[1] ?? 0, eye[2] ?? 0)) {
            away += 1
            assert.ok((bounds[c * BOUNDS_STRIDE + 6] ?? 0) < 0, 'only clusters turned from the eye are culled')
        }
    }
    // Normals spread 20 degrees keep the rim; a cone of 0 degrees would give nearly half.
    assert.ok(away > n * 0.25 && away < n * 0.5, `${away} of ${n} face away`)
})

test('the frustum half agrees with the plane test it borrows, and comes first', () => {
    const bounds = new Float32Array([
        ...cluster([0, 0, 0], 1, [0, 0, 1], 10),
        ...cluster([9, 0, 0], 1, [0, 0, 1], 10),
        // Outside the box and facing away from the eye: outside wins.
        ...cluster([0, 0, -9], 1, [0, 0, -1], 10),
        ...cluster([0, 0, -2], 0.5, [0, 0, -1], 10),
    ])
    const eye = [0, 0, 4]
    const verdicts = [0, 1, 2, 3].map((c) => clusterVerdict(bounds, c, BOX, eye, BOTH))
    assert.deepEqual(verdicts, [DRAWN, OUTSIDE, OUTSIDE, FACING_AWAY])
    for (let c = 0; c < 4; c++) {
        const at = c * BOUNDS_STRIDE
        const inside = sphereInFrustum(
            BOX,
            bounds[at] ?? 0,
            bounds[at + 1] ?? 0,
            bounds[at + 2] ?? 0,
            bounds[at + 3] ?? 0,
        )
        assert.equal(verdicts[c] === OUTSIDE, !inside)
    }
})

test('counts add up, triangles are the drawn clusters own, and switches off draws everything', () => {
    const n = 500
    const bounds = shell(n, 15)
    const clusters = new Uint32Array(n * CLUSTER_STRIDE)
    for (let c = 0; c < n; c++) {
        clusters[c * CLUSTER_STRIDE + 3] = 60 + (c % 5)
    }
    const counts = { drawn: 0, outside: 0, facingAway: 0, triangles: 0 }
    cullClusters(bounds, clusters, n, BOX, [0, 0, 3], BOTH, counts)
    assert.equal(counts.drawn + counts.outside + counts.facingAway, n)
    assert.ok(counts.facingAway > 0 && counts.drawn > 0)
    let expected = 0
    for (let c = 0; c < n; c++) {
        if (clusterVerdict(bounds, c, BOX, [0, 0, 3], BOTH) === DRAWN) {
            expected += clusters[c * CLUSTER_STRIDE + 3] ?? 0
        }
    }
    assert.equal(counts.triangles, expected)
    cullClusters(bounds, clusters, n, BOX, [0, 0, 3], { frustum: false, cone: false }, counts)
    assert.equal(counts.drawn, n)
    // Drawn as clusters of 64, the 60 to 64 real triangles leave 2 a cluster on average as padding.
    assert.equal(paddedTriangles(clusters, n, 64), n * 64 - counts.triangles)
    assert.equal(paddedTriangles(clusters, n, 64), n * 2)
})

test('the verdict is the same as the GPU will see it: a cluster on the far side of the eye is never in view', () => {
    const bounds = shell(200, 10)
    // The eye inside the ball: every cluster's outside faces away from it.
    for (let c = 0; c < 200; c++) {
        assert.equal(clusterVerdict(bounds, c, BOX, [0, 0, 0], BOTH), FACING_AWAY)
    }
})
