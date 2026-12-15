import assert from 'node:assert/strict'
import { test } from 'node:test'

import { MeshoptSimplifier } from 'three/examples/jsm/libs/meshopt_simplifier.module.js'

import { createRng } from '@cutaway/core'

import { pointTriangleDistance } from './distance.ts'
import { createHeightfieldRuler } from './heightfield-error.ts'
import { islandMesh } from './island.ts'

/** A square grid of `side` by `side` vertices a meter apart: vertex `j * side + i` is at (i, height, j). */
function grid(side: number, height: (i: number, j: number) => number): Float32Array {
    const positions = new Float32Array(side * side * 3)
    for (let j = 0; j < side; j++) {
        for (let i = 0; i < side; i++) {
            positions.set([i, height(i, j), j], (j * side + i) * 3)
        }
    }
    return positions
}

/** The slow way, with no grid and no bound: every vertex against every triangle. */
function everyVertexAgainstEveryTriangle(p: Float32Array, indices: Uint32Array, weights?: Float32Array): number {
    const at = (index: number): number => p[index] ?? 0
    let largest = 0
    for (let v = 0; v < p.length; v += 3) {
        let nearest = Infinity
        for (let t = 0; t < indices.length; t += 3) {
            const a = (indices[t] ?? 0) * 3
            const b = (indices[t + 1] ?? 0) * 3
            const c = (indices[t + 2] ?? 0) * 3
            const d = pointTriangleDistance(
                at(v),
                at(v + 1),
                at(v + 2),
                at(a),
                at(a + 1),
                at(a + 2),
                at(b),
                at(b + 1),
                at(b + 2),
                at(c),
                at(c + 1),
                at(c + 2),
            )
            nearest = Math.min(nearest, d)
        }
        largest = Math.max(largest, nearest * (weights?.[v / 3] ?? 1))
    }
    return largest
}

// Two triangles over the corners of a 3 by 3 grid: its vertices are 0 1 2 / 3 4 5 / 6 7 8, and 4 is the middle.
const TWO_TRIANGLES = new Uint32Array([0, 6, 8, 0, 8, 2])

test('a surface that uses every vertex is at no distance from any', () => {
    const mesh = islandMesh(24)
    assert.equal(createHeightfieldRuler(mesh.positions)(mesh.indices), 0)
})

test('on flat ground a dropped vertex is as far off as it stood above the ground', () => {
    const measure = createHeightfieldRuler(grid(3, (i, j) => (i === 1 && j === 1 ? 0.5 : 0)))
    assert.equal(measure(TWO_TRIANGLES), 0.5)
    // Seen from below it is the same surface.
    assert.equal(measure(new Uint32Array([0, 8, 6, 0, 2, 8])), 0.5)
    // And the ruler can be used again: with the vertex back, nothing is off.
    assert.equal(measure(new Uint32Array([0, 6, 4, 6, 8, 4, 8, 2, 4, 2, 0, 4])), 0)
})

test('on a slope the distance is to the nearest point, which is nearer than the point straight below', () => {
    // Ground that climbs a meter in a meter, and the middle vertex a meter above it.
    const measure = createHeightfieldRuler(grid(3, (i, j) => i + (i === 1 && j === 1 ? 1 : 0)))
    assert.ok(Math.abs(measure(TWO_TRIANGLES) - Math.SQRT1_2) < 1e-12)
})

test('the vertex with the largest gap is not always the one furthest off', () => {
    // A grid of 5 by 5, flat to the left of column 2 and a 45 degree slope to its right, as four triangles. Vertex
    // 13 is over the slope and vertex 11 over the flat, in the middle row.
    const flatThenSlope = new Uint32Array([0, 20, 22, 0, 22, 2, 2, 22, 24, 2, 24, 4])
    // A meter over the slope is 0.71 m from it, not its gap of a meter.
    const oneBump = createHeightfieldRuler(grid(5, (i, j) => Math.max(0, i - 2) + (j * 5 + i === 13 ? 1 : 0)))
    assert.ok(Math.abs(oneBump(flatThenSlope) - Math.SQRT1_2) < 1e-12)
    // So 0.875 m over the flat, with the smaller gap of the two, is the further off.
    const heights = new Map([
        [13, 1],
        [11, 0.875],
    ])
    const twoBumps = createHeightfieldRuler(grid(5, (i, j) => Math.max(0, i - 2) + (heights.get(j * 5 + i) ?? 0)))
    assert.equal(twoBumps(flatThenSlope), 0.875)
})

test('a vertex the surface has pulled back from is measured to its nearest edge, not left out', () => {
    // One triangle over half of a flat square, 2 m a side: the far corner is half the square's diagonal away from
    // the triangle's long edge.
    const measure = createHeightfieldRuler(grid(3, () => 0))
    assert.ok(Math.abs(measure(new Uint32Array([0, 6, 2])) - Math.SQRT2) < 1e-12)
    assert.equal(measure(new Uint32Array(0)), Infinity, 'no surface at all is infinitely far')
})

test('with weights it is the largest of distance times weight, and a weight of 0 leaves a vertex out', () => {
    // Two dropped vertices on flat ground: 12, a meter up, and 6, a quarter of a meter up.
    const measure = createHeightfieldRuler(grid(5, (i, j) => (i === 2 && j === 2 ? 1 : i === 1 && j === 1 ? 0.25 : 0)))
    const twoTriangles = new Uint32Array([0, 20, 24, 0, 24, 4])
    const weights = new Float32Array(25).fill(1)
    assert.equal(measure(twoTriangles), 1)
    assert.equal(measure(twoTriangles, weights), 1)
    weights[6] = 8
    assert.equal(measure(twoTriangles, weights), 2)
    weights[6] = 1
    weights[12] = 0
    assert.equal(measure(twoTriangles, weights), 0.25)
    // A vertex with no surface over it and no weight does not turn the answer into "not a number".
    const half = new Uint32Array([0, 20, 4])
    weights.fill(0)
    assert.equal(measure(half, weights), 0)
    weights[12] = 1
    assert.equal(measure(half, weights), 1)
})

test('on a simplified island it finds what trying every vertex against every triangle finds', async () => {
    await MeshoptSimplifier.ready
    const mesh = islandMesh(24)
    const measure = createHeightfieldRuler(mesh.positions)
    const rng = createRng(5)
    const weights = Float32Array.from({ length: mesh.positions.length / 3 }, () => rng.next() * 4)
    for (const share of [2, 8, 32]) {
        const target = Math.floor(mesh.indices.length / share / 3) * 3
        const [level] = MeshoptSimplifier.simplify(mesh.indices, mesh.positions, 3, target, 1e9)
        const found = measure(level)
        assert.ok(found > 0.005, `a level of ${level.length / 3} triangles is off by ${found} m`)
        assert.equal(found, everyVertexAgainstEveryTriangle(mesh.positions, level))
        assert.equal(measure(level, weights), everyVertexAgainstEveryTriangle(mesh.positions, level, weights))
    }
})

test('a ruler needs a square grid', () => {
    assert.throws(() => createHeightfieldRuler(new Float32Array(3 * 12)), /not a square grid/u)
})
