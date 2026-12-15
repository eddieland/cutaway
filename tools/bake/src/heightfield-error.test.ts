import assert from 'node:assert/strict'
import { test } from 'node:test'

import { MeshoptSimplifier } from 'three/examples/jsm/libs/meshopt_simplifier.module.js'

import { createRng } from '@cutaway/core'

import { pointTriangleDistance } from './distance.ts'
import { createHeightfieldRuler, createPatchRuler } from './heightfield-error.ts'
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
    // Weights in 64 bits are taken as they are: a third is not rounded to the nearest 32-bit float.
    const precise = new Float64Array(25)
    precise[12] = 1 / 3
    assert.equal(measure(half, precise), 1 / 3)
    assert.equal(measure(half, new Float32Array(precise)), Math.fround(1 / 3))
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

test('neither ruler sees between the vertices: a cell with its diagonal turned measures nothing', () => {
    // One cell, 0 1 / 2 3, shaped like a saddle: corners 0 and 3 are up, 1 and 2 are down. Split along 0-3 it has
    // a ridge across it, and split along 1-2 a valley. The two surfaces have all four vertices in common.
    const saddle = grid(2, (i, j) => (i === j ? 1 : 0))
    const valley = new Uint32Array([0, 2, 1, 1, 2, 3])
    assert.equal(createHeightfieldRuler(saddle)(valley), 0)
    assert.equal(createPatchRuler(saddle)(valley, 0, 0, 0, 0).errorM, 0)
    // And the middle of the ridge, a point of the first surface, is a meter above the valley and this far from it.
    const withRidge = Float32Array.of(...saddle, 0.5, 1, 0.5)
    assert.ok(Math.abs(everyVertexAgainstEveryTriangle(withRidge, valley) - Math.sqrt(1 / 3)) < 1e-12)
})

test('a ruler needs a square grid', () => {
    assert.throws(() => createHeightfieldRuler(new Float32Array(3 * 12)), /not a square grid/u)
})

// ---------------------------------------------------------------------------------------------------------------
// The patch ruler: only the vertices a patch passes over, each against the patch's own triangles
// ---------------------------------------------------------------------------------------------------------------

/** A patch's error alone, by a ruler made for the occasion. */
function patchErrorM(positions: Float32Array, indices: Uint32Array, atLeastM = 0): number {
    return createPatchRuler(positions)(indices, atLeastM, 0, 0, 0).errorM
}

/** How far the vertices under a patch reach from a point. */
function patchReachM(positions: Float32Array, indices: Uint32Array, x: number, y: number, z: number): number {
    return createPatchRuler(positions)(indices, 0, x, y, z).reachM
}

// One triangle over a corner of a 5 by 5 grid: it passes over vertices 0 1 2 / 5 6 / 10, with 6 on its long edge.
const CORNER = new Uint32Array([0, 10, 2])

test('a patch is measured at the vertices it passes over, its border included, and at no others', () => {
    // Vertex 6, on the triangle's long edge, stands a quarter of a meter up. Vertex 18, which the triangle does not
    // reach, stands three meters up.
    const positions = grid(5, (i, j) => (i === 1 && j === 1 ? 0.25 : i === 3 && j === 3 ? 3 : 0))
    assert.equal(patchErrorM(positions, CORNER), 0.25)
    // Seen from below it is the same patch.
    assert.equal(patchErrorM(positions, new Uint32Array([0, 2, 10])), 0.25)
    // The ruler for a whole surface counts every vertex, and finds the far corner of the grid: 3 m along and 3 m
    // across from the middle of the long edge.
    assert.ok(Math.abs(createHeightfieldRuler(positions)(CORNER) - Math.sqrt(18)) < 1e-12)
    // With the vertex on the edge back on the ground, nothing under the patch is off it.
    assert.equal(
        patchErrorM(
            grid(5, (i, j) => (i === 3 && j === 3 ? 3 : 0)),
            CORNER,
        ),
        0,
    )
})

test('a vertex on the border of two patches is measured by both, each against its own triangles', () => {
    // Flat to the left of column 2 and a 45 degree slope to its right, a patch each; vertex 12 is on the crease
    // between them, a meter up. Straight down to the flat is a meter. The slope is nearer, 0.71 m, but the slope
    // is the other patch, and when the flat is drawn the slope may not be.
    const positions = grid(5, (i, j) => Math.max(0, i - 2) + (j * 5 + i === 12 ? 1 : 0))
    const flat = new Uint32Array([0, 20, 22, 0, 22, 2])
    const slope = new Uint32Array([2, 22, 24, 2, 24, 4])
    assert.equal(patchErrorM(positions, flat), 1)
    assert.ok(Math.abs(patchErrorM(positions, slope) - Math.SQRT1_2) < 1e-12)
    // As one surface the two are as far off as the nearer says.
    const both = new Uint32Array([...flat, ...slope])
    assert.ok(Math.abs(createHeightfieldRuler(positions)(both) - Math.SQRT1_2) < 1e-12)
    assert.ok(Math.abs(patchErrorM(positions, both) - Math.SQRT1_2) < 1e-12)
})

test('a triangle standing on edge has nothing under it', () => {
    // Vertices 0, 2 and 4 are in one row: seen from above the triangle is a line, through vertices 1 and 3.
    const positions = grid(5, (i, j) => (j === 0 ? [0, 5, 1, 5, 0][i] : 0) ?? 0)
    const onEdge = new Uint32Array([0, 2, 4])
    assert.equal(patchErrorM(positions, onEdge), 0)
    assert.equal(patchReachM(positions, onEdge, 100, 100, 100), 0)
    // The triangle beside it has that row as an edge, and is the one that answers for the vertices along it: flat
    // on the ground, 5 m under vertices 1 and 3.
    const beside = new Uint32Array([0, 20, 4])
    assert.equal(patchErrorM(positions, beside), 5)
    // In one patch the two are drawn together, and the standing triangle's top, vertex 2, is the nearer: 1 m along
    // and 4 m down.
    const together = new Uint32Array([...onEdge, ...beside])
    assert.ok(Math.abs(patchErrorM(positions, together) - Math.sqrt(17)) < 1e-12)
})

test('asked with an error already known, a patch answers with it unless a vertex is further off', () => {
    const positions = grid(3, (i, j) => (i === 1 && j === 1 ? 0.5 : 0))
    assert.equal(patchErrorM(positions, TWO_TRIANGLES), 0.5)
    assert.equal(patchErrorM(positions, TWO_TRIANGLES, 0.25), 0.5)
    assert.equal(patchErrorM(positions, TWO_TRIANGLES, 0.5), 0.5)
    assert.equal(patchErrorM(positions, TWO_TRIANGLES, 0.75), 0.75)
    // A ruler is used for patch after patch, and keeps nothing from one to the next.
    const measure = createPatchRuler(positions)
    assert.equal(measure(TWO_TRIANGLES, 0, 0, 0, 0).errorM, 0.5)
    assert.equal(measure(new Uint32Array([0, 3, 1]), 0, 0, 0, 0).errorM, 0)
    assert.equal(measure(TWO_TRIANGLES, 0, 0, 0, 0).errorM, 0.5)
})

test('the reach is to the furthest vertex under the patch, which need not be one of its corners', () => {
    // From the middle of the square at ground level the corners are 1.41 m away, and the vertex in the middle,
    // which the two triangles do not use, stands 2 m up.
    const bump = grid(3, (i, j) => (i === 1 && j === 1 ? 2 : 0))
    assert.equal(patchReachM(bump, TWO_TRIANGLES, 1, 0, 1), 2)
    assert.ok(
        Math.abs(
            patchReachM(
                grid(3, () => 0),
                TWO_TRIANGLES,
                1,
                0,
                1,
            ) - Math.SQRT2,
        ) < 1e-12,
    )
    // A vertex the patch does not pass over is not reached for, however far away it is.
    const far = grid(5, (i, j) => (i === 3 && j === 3 ? 50 : 0))
    assert.equal(patchReachM(far, CORNER, 0, 0, 0), 2)
})

/**
 * Is vertex v under triangle abc, edges and corners included? Written apart from the ruler's own test: which way
 * the path from v turns at each of the triangle's three edges, in whole numbers. Under it, v never turns both ways.
 */
function isUnder(side: number, a: number, b: number, c: number, v: number): boolean {
    const column = (vertex: number): number => vertex % side
    const row = (vertex: number): number => Math.floor(vertex / side)
    const turn = (from: number, to: number, at: number): number =>
        (column(to) - column(from)) * (row(at) - row(from)) - (column(at) - column(from)) * (row(to) - row(from))
    // Three vertices in a row: a triangle standing on edge, with nothing under it.
    if (turn(a, b, c) === 0) {
        return false
    }
    const turns = [turn(a, b, v), turn(b, c, v), turn(c, a, v)]
    return turns.every((t) => t >= 0) || turns.every((t) => t <= 0)
}

test('on patches of a simplified island it finds what trying every vertex against every triangle finds', async () => {
    await MeshoptSimplifier.ready
    const mesh = islandMesh(24)
    const side = 25
    const p = mesh.positions
    const measure = createPatchRuler(p)
    const at = (index: number): number => p[index] ?? 0
    let patches = 0
    let furthestM = 0
    for (const share of [2, 8, 32]) {
        const target = Math.floor(mesh.indices.length / share / 3) * 3
        const [level] = MeshoptSimplifier.simplify(mesh.indices, p, 3, target, 1e9)
        // Any 24 triangles in a row of the list are a patch for this purpose, in one piece or not.
        for (let first = 0; first < level.length; first += 72) {
            const patch = level.subarray(first, first + 72)
            let errorM = 0
            let reachSquared = 0
            for (let v = 0; v < side * side; v++) {
                let under = false
                let nearestM = Infinity
                for (let t = 0; t < patch.length; t += 3) {
                    const [a = 0, b = 0, c = 0] = patch.subarray(t, t + 3)
                    under ||= isUnder(side, a, b, c, v)
                    const d = pointTriangleDistance(
                        at(v * 3),
                        at(v * 3 + 1),
                        at(v * 3 + 2),
                        at(a * 3),
                        at(a * 3 + 1),
                        at(a * 3 + 2),
                        at(b * 3),
                        at(b * 3 + 1),
                        at(b * 3 + 2),
                        at(c * 3),
                        at(c * 3 + 1),
                        at(c * 3 + 2),
                    )
                    nearestM = Math.min(nearestM, d)
                }
                if (under) {
                    errorM = Math.max(errorM, nearestM)
                    const squared = (at(v * 3) - 1) ** 2 + (at(v * 3 + 1) - 2) ** 2 + at(v * 3 + 2) ** 2
                    reachSquared = Math.max(reachSquared, squared)
                }
            }
            const found = measure(patch, 0, 1, 2, 0)
            assert.equal(found.errorM, errorM)
            assert.ok(Math.abs(found.reachM - Math.sqrt(reachSquared)) < 1e-12)
            // Known beforehand or not, an error is the same error; and a larger one known beforehand stands.
            assert.equal(measure(patch, errorM / 2, 1, 2, 0).errorM, errorM)
            assert.equal(measure(patch, errorM + 1, 1, 2, 0).errorM, errorM + 1)
            patches += 1
            furthestM = Math.max(furthestM, errorM)
        }
    }
    assert.ok(patches > 20 && furthestM > 0.05, `${patches} patches, off by ${furthestM} m at most`)
})

test('a patch ruler needs a square grid too', () => {
    assert.throws(() => createPatchRuler(new Float32Array(3 * 12)), /not a square grid/u)
})
