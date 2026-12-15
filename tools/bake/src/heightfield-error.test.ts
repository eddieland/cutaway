import assert from 'node:assert/strict'
import { test } from 'node:test'

import { MeshoptSimplifier } from 'three/examples/jsm/libs/meshopt_simplifier.module.js'

import { createHeightfieldRuler, createPatchRuler } from './heightfield-error.ts'
import type { Weigh } from './heightfield-error.ts'
import { islandMesh } from './island.ts'
import { createSlowGround } from './testing.ts'
import type { GroundPoint, Heightfield, SlowGround } from './testing.ts'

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

/** Rounding in 64-bit floats, in meters: two ways of working out one point agree to this and no further. */
const ROUNDING_M = 1e-12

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

/** Vertex `v` of a mesh, as a point of its ground. */
function vertexOf(mesh: Heightfield, v: number): GroundPoint {
    return [mesh.positions[v * 3] ?? 0, mesh.positions[v * 3 + 1] ?? 0, mesh.positions[v * 3 + 2] ?? 0]
}

/**
 * A whole surface the slow way (`testing.ts`): every flat piece of the ground under every triangle, against every
 * triangle there is, for the one that keeps nearest to all of the piece; and a vertex under no triangle against
 * every triangle there is.
 */
function everyPieceOfTheGround(mesh: Heightfield, surface: Uint32Array, weigh?: Weigh): number {
    const slow = createSlowGround(mesh)
    const side = Math.round(Math.sqrt(mesh.positions.length / 3))
    let largest = 0
    for (let t = 0; t < surface.length; t += 3) {
        const [a = 0, b = 0, c = 0] = surface.subarray(t, t + 3)
        for (const piece of slow.pieces(a, b, c)) {
            largest = Math.max(largest, slow.heldByOneM(piece, surface, weigh))
        }
    }
    for (let v = 0; v < side * side; v++) {
        let under = false
        for (let t = 0; t < surface.length; t += 3) {
            const [a = 0, b = 0, c = 0] = surface.subarray(t, t + 3)
            under ||= isUnder(side, a, b, c, v) || a === v || b === v || c === v
        }
        const weight = weigh === undefined ? 1 : weigh(...vertexOf(mesh, v))
        largest =
            under || weight === 0 ? largest : Math.max(largest, slow.nearestM(vertexOf(mesh, v), surface) * weight)
    }
    return largest
}

/** How far the furthest of the island's vertices is from the nearest triangle of a surface: all the old ruler saw. */
function atTheVerticesM(mesh: Heightfield, surface: Uint32Array): number {
    const slow = createSlowGround(mesh)
    let furthestM = 0
    for (let v = 0; v < mesh.positions.length / 3; v++) {
        furthestM = Math.max(furthestM, slow.nearestM(vertexOf(mesh, v), surface))
    }
    return furthestM
}

// Two triangles over the corners of a 3 by 3 grid: its vertices are 0 1 2 / 3 4 5 / 6 7 8, and 4 is the middle.
const TWO_TRIANGLES = new Uint32Array([0, 6, 8, 0, 8, 2])

test("the island's own triangles are at no distance from it: the rulers cut its cells as the mesh does", () => {
    const mesh = islandMesh(24)
    assert.equal(createHeightfieldRuler(mesh.positions)(mesh.indices), 0)
    assert.equal(createPatchRuler(mesh.positions)(mesh.indices, 0, 0, 0, 0).errorM, 0)
    // And with every cell cut the other way it is not the island's surface any more, though it has every vertex.
    const turned = new Uint32Array(mesh.indices.length)
    for (let cell = 0; cell < mesh.indices.length; cell += 6) {
        // A cell's two triangles share two vertices, its diagonal; the other two are the turned diagonal.
        const corners = [...new Set(mesh.indices.subarray(cell, cell + 6))]
        const count = (v: number): number => mesh.indices.subarray(cell, cell + 6).filter((used) => used === v).length
        const [first = 0, second = 0] = corners.filter((v) => count(v) === 2)
        const [third = 0, fourth = 0] = corners.filter((v) => count(v) === 1)
        turned.set([first, third, fourth, second, fourth, third], cell)
    }
    assert.ok(createHeightfieldRuler(mesh.positions)(turned) > 0.001)
})

test('on flat ground a dropped vertex is as far off as it stood above the ground', () => {
    const measure = createHeightfieldRuler(grid(3, (i, j) => (i === 1 && j === 1 ? 0.5 : 0)))
    assert.equal(measure(TWO_TRIANGLES), 0.5)
    // Seen from below it is the same surface.
    assert.equal(measure(new Uint32Array([0, 8, 6, 0, 2, 8])), 0.5)
    // And the ruler can be used again: with the vertex back, nothing is off.
    assert.equal(measure(new Uint32Array([0, 6, 4, 6, 8, 4, 8, 2, 4, 2, 0, 4])), 0)
})

test('on a slope the distance is to the nearest point of a triangle, not to the point straight below', () => {
    // Ground that climbs a meter in a meter, and the middle vertex a meter above it, over the edge the two
    // triangles share. Square to the slope the vertex is 0.71 m from it, and that foot is on the second triangle.
    const positions = grid(3, (i, j) => i + (i === 1 && j === 1 ? 1 : 0))
    const patch = createPatchRuler(positions)
    assert.ok(Math.abs(patch(new Uint32Array([0, 8, 2]), 0, 0, 0, 0).errorM - Math.SQRT1_2) < ROUNDING_M)
    // The first triangle is over the vertex too, and its own nearest point is on the shared edge: 0.82 m.
    assert.ok(Math.abs(patch(new Uint32Array([0, 6, 8]), 0, 0, 0, 0).errorM - Math.sqrt(2 / 3)) < ROUNDING_M)
    // One triangle has to answer for all of a flat piece of the ground. The piece that runs from the vertex back
    // to the corner at (0, 0, 1) is under the first triangle. The second is the nearer at the vertex, and 0.82 m
    // from that far corner, so neither keeps within 0.71 m of all of it: 0.82 m it is. The nearest point of the
    // slope as a whole is never further than 0.71 m, so this is over the truth and not under it.
    assert.ok(Math.abs(createHeightfieldRuler(positions)(TWO_TRIANGLES) - Math.sqrt(2 / 3)) < ROUNDING_M)
    assert.ok(Math.abs(patch(TWO_TRIANGLES, 0, 0, 0, 0).errorM - Math.sqrt(2 / 3)) < ROUNDING_M)
})

/** The vertex in column i and row j of a grid of 17 by 17. */
const at = (i: number, j: number): number => j * 17 + i

test('a piece of the ground is held against the triangle that keeps nearest to all of it, above it or not', () => {
    // A grid of 17 by 17, flat but for a wall 30 m high along column 8, from row 6 to the last row.
    const positions = grid(17, (i, j) => (i === 8 && j >= 6 ? 30 : 0))
    // From row 7 on the surface is flat on the ground, two triangles, and the wall stands on it unseen.
    const flat = [at(0, 7), at(0, 16), at(16, 16), at(0, 7), at(16, 16), at(16, 7)]
    assert.equal(createPatchRuler(positions)(new Uint32Array(flat), 0, 0, 0, 0).errorM, 30)
    // Before row 7 the surface has the wall, as two of the island's own triangles: one on each side of it, from
    // its top between rows 6 and 7 down to the ground at row 7.
    const wall = [at(8, 7), at(7, 7), at(8, 6), at(8, 6), at(9, 7), at(8, 7)]
    const surface = new Uint32Array([...flat, ...wall])
    // The far end of the wall is 30 m above the flat and 9 m from where the surface's own wall stops, along its
    // top and along its foot: each piece of the far end is within 9 m of one of the two triangles, all of it.
    assert.ok(Math.abs(createPatchRuler(positions)(surface, 0, 0, 0, 0).errorM - 9) < ROUNDING_M)
    // The ruler for a whole surface finds those triangles from the far end too, though it does not try every
    // triangle for every piece: they are in another square of its index. The vertices before row 7, which nothing
    // passes over, are nearer than that: 7 m from the flat at the most.
    assert.ok(Math.abs(createHeightfieldRuler(positions)(surface) - 9) < ROUNDING_M)
})

test('the point with the largest gap is not always the one furthest off', () => {
    // A grid of 5 by 5, flat to the left of column 2 and a 45 degree slope to its right, as four triangles. Vertex
    // 8 is over the slope, inside one triangle, and vertex 11 over the flat.
    const flatThenSlope = new Uint32Array([0, 20, 22, 0, 22, 2, 2, 22, 24, 2, 24, 4])
    // A meter over the slope is 0.71 m from it, not its gap of a meter.
    const oneBump = createHeightfieldRuler(grid(5, (i, j) => Math.max(0, i - 2) + (j * 5 + i === 8 ? 1 : 0)))
    assert.ok(Math.abs(oneBump(flatThenSlope) - Math.SQRT1_2) < ROUNDING_M)
    // So 0.875 m over the flat, with the smaller gap of the two, is the further off.
    const heights = new Map([
        [8, 1],
        [11, 0.875],
    ])
    const twoBumps = createHeightfieldRuler(grid(5, (i, j) => Math.max(0, i - 2) + (heights.get(j * 5 + i) ?? 0)))
    assert.equal(twoBumps(flatThenSlope), 0.875)
})

test('a vertex the surface has pulled back from is measured to its nearest edge, not left out', () => {
    // One triangle over half of a flat square, 2 m a side: the far corner is half the square's diagonal away from
    // the triangle's long edge.
    const measure = createHeightfieldRuler(grid(3, () => 0))
    assert.ok(Math.abs(measure(new Uint32Array([0, 6, 2])) - Math.SQRT2) < ROUNDING_M)
    assert.equal(measure(new Uint32Array(0)), Infinity, 'no surface at all is infinitely far')
})

test('between the vertices: a cell with its diagonal turned is as far off as its middle', () => {
    // One cell, 0 1 / 2 3, shaped like a saddle: corners 0 and 3 are up, 1 and 2 are down. The island cuts it
    // along 0-3, a ridge. Cut along 1-2 it is a valley, with all four vertices where they were.
    const saddle = grid(2, (i, j) => (i === j ? 1 : 0))
    const ridge = new Uint32Array([0, 2, 3, 0, 3, 1])
    const valley = new Uint32Array([0, 2, 1, 1, 2, 3])
    assert.equal(createHeightfieldRuler(saddle)(ridge), 0)
    // The middle of the ridge is a meter above the valley's floor, and this far from either of its sides.
    const middleM = Math.sqrt(1 / 3)
    const slow = createSlowGround({ positions: saddle, indices: ridge })
    assert.ok(Math.abs(slow.nearestM([0.5, 1, 0.5], valley) - middleM) < ROUNDING_M)
    assert.ok(Math.abs(createHeightfieldRuler(saddle)(valley) - middleM) < ROUNDING_M)
    assert.ok(Math.abs(createPatchRuler(saddle)(valley, 0, 0, 0, 0).errorM - middleM) < ROUNDING_M)
})

/** A weight of `weight` at the point of the ground at (atX, atZ), and of `others` everywhere else. */
const except =
    (atX: number, atZ: number, weight: number, others: number): Weigh =>
    (x, _y, z) =>
        x === atX && z === atZ ? weight : others

test('with a weight it is the largest of distance times weight, and a weight of 0 leaves a point out', () => {
    // Two dropped vertices on flat ground: 12, a meter up at (2, 2), and 6, a quarter of a meter up at (1, 1).
    const measure = createHeightfieldRuler(grid(5, (i, j) => (i === 2 && j === 2 ? 1 : i === 1 && j === 1 ? 0.25 : 0)))
    const twoTriangles = new Uint32Array([0, 20, 24, 0, 24, 4])
    assert.equal(measure(twoTriangles), 1)
    assert.equal(
        measure(twoTriangles, () => 1),
        1,
    )
    assert.equal(measure(twoTriangles, except(1, 1, 8, 1)), 2)
    assert.equal(measure(twoTriangles, except(2, 2, 0, 1)), 0.25)
    // A vertex with no surface over it and no weight does not turn the answer into "not a number".
    const half = new Uint32Array([0, 20, 4])
    assert.equal(
        measure(half, () => 0),
        0,
    )
    assert.equal(measure(half, except(2, 2, 1, 0)), 1)
    // A weight is asked for the point of the ground itself, between the vertices too: the middle of the saddle's
    // ridge, a meter up.
    const saddle = createHeightfieldRuler(grid(2, (i, j) => (i === j ? 1 : 0)))
    const valley = new Uint32Array([0, 2, 1, 1, 2, 3])
    const asked: number[][] = []
    const weighted = saddle(valley, (x, y, z) => {
        asked.push([x, y, z])
        return x === 0.5 && z === 0.5 ? 3 : 0
    })
    assert.ok(Math.abs(weighted - 3 * Math.sqrt(1 / 3)) < ROUNDING_M)
    assert.ok(asked.some(([x, y, z]) => x === 0.5 && y === 1 && z === 0.5))
})

/** Any smooth weight will do: two ways of finding one corner differ in its last digits, and so in its weight. */
const smoothly: Weigh = (x, y, z) => 2 + Math.sin(x * 1.7) * Math.cos(z * 2.3) + y / 10

/** A level of a simplified island: about one triangle in `share` of the island's own. */
function simplified(mesh: Heightfield, share: number): Uint32Array {
    const target = Math.floor(mesh.indices.length / share / 3) * 3
    return MeshoptSimplifier.simplify(mesh.indices, mesh.positions, 3, target, 1e9)[0]
}

test('on a simplified island it finds what trying every piece of the ground finds, the slow way', async () => {
    await MeshoptSimplifier.ready
    // Every piece against every triangle is slow, and grows with the square of the island: a small one.
    const mesh = islandMesh(16)
    const measure = createHeightfieldRuler(mesh.positions)
    for (const share of [2, 8, 32]) {
        const level = simplified(mesh, share)
        const found = measure(level)
        assert.ok(found > 0.005, `a level of ${level.length / 3} triangles is off by ${found} m`)
        assert.ok(Math.abs(found - everyPieceOfTheGround(mesh, level)) < ROUNDING_M)
        assert.ok(Math.abs(measure(level, smoothly) - everyPieceOfTheGround(mesh, level, smoothly)) < ROUNDING_M)
        // What the vertices alone say is less, at every one of these levels: the ground is furthest from the
        // surface between two vertices.
        const verticesM = atTheVerticesM(mesh, level)
        assert.ok(verticesM < found - 0.001, `${verticesM} m at the vertices, ${found} m found`)
    }
})

test('however finely the ground is looked at, no point of it is further from the surface than was found', async () => {
    await MeshoptSimplifier.ready
    const mesh = islandMesh(24)
    const measure = createHeightfieldRuler(mesh.positions)
    const patch = createPatchRuler(mesh.positions)
    const slow = createSlowGround(mesh)
    let points = 0
    let nearest = 0
    for (const share of [2, 8, 32]) {
        const level = simplified(mesh, share)
        const wholeM = measure(level)
        // Any 24 triangles in a row of the list are a patch for this purpose, in one piece or not.
        for (let first = 0; first < level.length; first += 72) {
            const some = level.subarray(first, first + 72)
            const foundM = patch(some, 0, 0, 0, 0).errorM
            let finelyM = 0
            for (let t = 0; t < some.length; t += 3) {
                // Seven to a cell: a lattice that shares no point with the middles of the island's edges.
                for (const point of slow.lattice(some[t] ?? 0, some[t + 1] ?? 0, some[t + 2] ?? 0, 7)) {
                    const patchM = slow.nearestM(point, some)
                    finelyM = Math.max(finelyM, patchM)
                    points += 1
                    // The surface as a whole is no further from a point than a part of it is: only where the
                    // part is over what was found for the whole is the whole worth asking.
                    assert.ok(patchM <= wholeM + ROUNDING_M || slow.nearestM(point, level) <= wholeM + ROUNDING_M)
                }
            }
            assert.ok(finelyM <= foundM + ROUNDING_M, `${finelyM} m on the lattice, ${foundM} m found`)
            nearest = Math.max(nearest, foundM > 0.01 ? finelyM / foundM : 0)
        }
    }
    // And the lattice does look: at 150,000 points, and somewhere it finds what was found to within a hundredth.
    assert.ok(points > 150_000 && nearest > 0.99, `${points} points, ${nearest} of what was found at most`)
})

test('a ruler needs a square grid', () => {
    assert.throws(() => createHeightfieldRuler(new Float32Array(3 * 12)), /not a square grid/u)
})

// ---------------------------------------------------------------------------------------------------------------
// The patch ruler: only the ground a patch passes over, and only against the patch's own triangles
// ---------------------------------------------------------------------------------------------------------------

/** A patch's error alone, by a ruler made for the occasion. */
function patchErrorM(positions: Float32Array, indices: Uint32Array, atLeastM = 0): number {
    return createPatchRuler(positions)(indices, atLeastM, 0, 0, 0).errorM
}

/** How far the ground under a patch reaches from a point. */
function patchReachM(positions: Float32Array, indices: Uint32Array, x: number, y: number, z: number): number {
    return createPatchRuler(positions)(indices, 0, x, y, z).reachM
}

// One triangle over a corner of a 5 by 5 grid: it passes over vertices 0 1 2 / 5 6 / 10, with 6 on its long edge.
const CORNER = new Uint32Array([0, 10, 2])

test('a patch is measured on the ground it passes over, its border included, and nowhere else', () => {
    // Vertex 6, on the triangle's long edge, stands a quarter of a meter up. Vertex 18, which the triangle does not
    // reach, stands three meters up.
    const positions = grid(5, (i, j) => (i === 1 && j === 1 ? 0.25 : i === 3 && j === 3 ? 3 : 0))
    assert.equal(patchErrorM(positions, CORNER), 0.25)
    // Seen from below it is the same patch.
    assert.equal(patchErrorM(positions, new Uint32Array([0, 2, 10])), 0.25)
    // The ruler for a whole surface counts every vertex, and finds the far corner of the grid: 3 m along and 3 m
    // across from the middle of the long edge.
    assert.ok(Math.abs(createHeightfieldRuler(positions)(CORNER) - Math.sqrt(18)) < ROUNDING_M)
    // With the vertex on the edge back on the ground, nothing under the patch is off it.
    assert.equal(
        patchErrorM(
            grid(5, (i, j) => (i === 3 && j === 3 ? 3 : 0)),
            CORNER,
        ),
        0,
    )
})

test('ground on the border of two patches is measured by both, each against its own triangles', () => {
    // Flat to the left of column 2 and a 45 degree slope to its right, a patch each; vertex 12 is on the crease
    // between them, a meter up. Straight down to the flat is a meter. The slope is nearer, 0.71 m, but the slope
    // is the other patch, and when the flat is drawn the slope may not be.
    const positions = grid(5, (i, j) => Math.max(0, i - 2) + (j * 5 + i === 12 ? 1 : 0))
    const flat = new Uint32Array([0, 20, 22, 0, 22, 2])
    const slope = new Uint32Array([2, 22, 24, 2, 24, 4])
    assert.equal(patchErrorM(positions, flat), 1)
    assert.ok(Math.abs(patchErrorM(positions, slope) - Math.SQRT1_2) < ROUNDING_M)
    // In one patch, or as one surface, it is still a meter. One triangle has to answer for all of a flat piece, and
    // the pieces that run from the vertex back over the flat have a corner on the ground a meter from the crease:
    // the flat is a meter under the vertex, and the slope is a meter from that corner. Along such a piece the
    // nearer of the two is never further than 0.71 m, so a meter is over the truth, and not under it.
    const both = new Uint32Array([...flat, ...slope])
    assert.equal(createHeightfieldRuler(positions)(both), 1)
    assert.equal(patchErrorM(positions, both), 1)
})

test('a triangle standing on edge has no ground under it, and can still be the nearest to ground beside it', () => {
    // Vertices 0, 2 and 4 are in one row: seen from above the triangle is a line, through vertices 1 and 3.
    const positions = grid(5, (i, j) => (j === 0 ? [0, 5, 1, 5, 0][i] : 0) ?? 0)
    const onEdge = new Uint32Array([0, 2, 4])
    assert.equal(patchErrorM(positions, onEdge), 0)
    assert.equal(patchReachM(positions, onEdge, 100, 100, 100), 0)
    // The triangle beside it has that row as an edge, and is the one that answers for the ground along it: flat
    // on the ground, 5 m under vertices 1 and 3.
    const beside = new Uint32Array([0, 20, 4])
    assert.equal(patchErrorM(positions, beside), 5)
    // In one patch with it the standing triangle is nearer to that ground than the one under it. Its top, vertex
    // 2, is 1 m along and 4 m down from vertex 1 or 3, and the rest of each piece round them is on the ground, a
    // meter from its foot at the most.
    const both = new Uint32Array([...onEdge, ...beside])
    assert.ok(Math.abs(patchErrorM(positions, both) - Math.sqrt(17)) < ROUNDING_M)
    assert.ok(Math.abs(createHeightfieldRuler(positions)(both) - Math.sqrt(17)) < ROUNDING_M)
})

test('asked with an error already known, a patch answers with it unless a point is further off', () => {
    const positions = grid(3, (i, j) => (i === 1 && j === 1 ? 0.5 : 0))
    assert.equal(patchErrorM(positions, TWO_TRIANGLES), 0.5)
    assert.equal(patchErrorM(positions, TWO_TRIANGLES, 0.25), 0.5)
    assert.equal(patchErrorM(positions, TWO_TRIANGLES, 0.5), 0.5)
    assert.equal(patchErrorM(positions, TWO_TRIANGLES, 0.75), 0.75)
    // A ruler is used for patch after patch, and keeps nothing from one to the next. The second patch here is one
    // of the island's own triangles; the third is its corner cell cut the other way, flat on the ground, where the
    // island's own diagonal climbs to the middle vertex and is a quarter of a meter up halfway.
    const measure = createPatchRuler(positions)
    assert.equal(measure(TWO_TRIANGLES, 0, 0, 0, 0).errorM, 0.5)
    assert.equal(measure(new Uint32Array([0, 3, 4]), 0, 0, 0, 0).errorM, 0)
    assert.equal(measure(new Uint32Array([0, 3, 1]), 0, 0, 0, 0).errorM, 0.25)
    assert.equal(measure(TWO_TRIANGLES, 0, 0, 0, 0).errorM, 0.5)
})

test('the reach is to the furthest point of the ground under the patch, which need not be a vertex', () => {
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
        ) < ROUNDING_M,
    )
    // A vertex the patch does not pass over is not reached for, however far away it is.
    const far = grid(5, (i, j) => (i === 3 && j === 3 ? 50 : 0))
    assert.equal(patchReachM(far, CORNER, 0, 0, 0), 2)
    // But the ground that climbs to such a vertex is reached for as far as the patch goes. The corner cell's
    // diagonal climbs to a middle vertex 8 m up, and the patch's long edge crosses it halfway: 4 m up, over a point
    // half a meter along and half a meter across.
    const spike = grid(3, (i, j) => (i === 1 && j === 1 ? 8 : 0))
    const corner = new Uint32Array([0, 3, 1])
    assert.ok(Math.abs(patchReachM(spike, corner, 0, 0, 0) - Math.sqrt(16.5)) < ROUNDING_M)
    assert.equal(patchErrorM(spike, corner), 4)
})

/** A list of vertices in rising order, to compare with another whatever order either came in. */
function rising(vertices: Iterable<number>): number[] {
    return [...vertices].toSorted((a, b) => a - b)
}

test("a patch's vertices are the island's under any of its triangles, border included, each once", () => {
    // Whatever the ground does: here it is flat, and nothing is measured as off.
    const measure = createPatchRuler(grid(5, () => 0))
    assert.deepEqual(rising(measure(CORNER, 0, 0, 0, 0).vertices), [0, 1, 2, 5, 6, 10])
    // The other half of that square shares the long edge, vertices 2, 6 and 10. As one patch they are listed once.
    const otherHalf = new Uint32Array([2, 10, 12])
    assert.deepEqual(rising(measure(otherHalf, 0, 0, 0, 0).vertices), [2, 6, 7, 10, 11, 12])
    const square = measure(new Uint32Array([...CORNER, ...otherHalf]), 0, 0, 0, 0).vertices
    assert.deepEqual(rising(square), [0, 1, 2, 5, 6, 7, 10, 11, 12])
    // A triangle standing on edge passes over nothing, its own three vertices included.
    assert.deepEqual([...measure(new Uint32Array([0, 2, 4]), 0, 0, 0, 0).vertices], [])
    // A list is the caller's: the ruler's next patch, with vertices of its own to list, does not write over it.
    assert.deepEqual(rising(measure(otherHalf, 0, 0, 0, 0).vertices), [2, 6, 7, 10, 11, 12])
    assert.deepEqual(rising(square), [0, 1, 2, 5, 6, 7, 10, 11, 12])
})

/**
 * A patch the slow way (`testing.ts`): every flat piece of the ground under each of its triangles, against every
 * triangle of the patch, for the one that keeps nearest to all of the piece. Also what the triangle above alone
 * would have said, and how far the furthest corner of that ground is from the point (1, 2, 0).
 */
function everyPieceUnder(slow: SlowGround, patch: Uint32Array): { errorM: number; aboveM: number; reachM: number } {
    let errorM = 0
    let aboveM = 0
    let reachSquared = 0
    for (let t = 0; t < patch.length; t += 3) {
        const above = patch.subarray(t, t + 3)
        for (const piece of slow.pieces(above[0] ?? 0, above[1] ?? 0, above[2] ?? 0)) {
            errorM = Math.max(errorM, slow.heldByOneM(piece, patch))
            aboveM = Math.max(aboveM, slow.heldByOneM(piece, above))
            reachSquared = Math.max(reachSquared, ...piece.map(([x, y, z]) => (x - 1) ** 2 + (y - 2) ** 2 + z ** 2))
        }
    }
    return { errorM, aboveM, reachM: Math.sqrt(reachSquared) }
}

test('on patches of a simplified island it finds what trying every piece of ground finds, the slow way', async () => {
    await MeshoptSimplifier.ready
    const mesh = islandMesh(24)
    const side = Math.round(Math.sqrt(mesh.positions.length / 3))
    const measure = createPatchRuler(mesh.positions)
    const slow = createSlowGround(mesh)
    let patches = 0
    let furthestM = 0
    let byAnother = 0
    for (const share of [2, 8, 32]) {
        const level = simplified(mesh, share)
        // Any 24 triangles in a row of the list are a patch for this purpose, in one piece or not.
        for (let first = 0; first < level.length; first += 72) {
            const patch = level.subarray(first, first + 72)
            const { errorM, aboveM, reachM } = everyPieceUnder(slow, patch)
            const found = measure(patch, 0, 1, 2, 0)
            assert.ok(Math.abs(found.errorM - errorM) < ROUNDING_M, `${found.errorM} m found, ${errorM} m slowly`)
            assert.ok(Math.abs(found.reachM - reachM) < ROUNDING_M)
            // Known beforehand or not, an error is the same error; and a larger one known beforehand stands.
            assert.equal(measure(patch, found.errorM / 2, 1, 2, 0).errorM, found.errorM)
            const known = measure(patch, found.errorM + 1, 1, 2, 0)
            assert.equal(known.errorM, found.errorM + 1)
            // The vertices under the patch, by a test of each vertex against each triangle that is not the
            // ruler's. They are the same list when an error known beforehand leaves no ground to measure.
            const under = Array.from({ length: side * side }, (_, v) => v).filter((v) =>
                Array.from({ length: patch.length / 3 }, (_, t) => patch.subarray(t * 3, t * 3 + 3)).some(
                    ([a = 0, b = 0, c = 0]) => isUnder(side, a, b, c, v),
                ),
            )
            assert.equal(new Set(found.vertices).size, found.vertices.length, 'each once')
            assert.deepEqual(rising(found.vertices), under)
            assert.deepEqual(known.vertices, found.vertices)
            patches += 1
            furthestM = Math.max(furthestM, errorM)
            byAnother += errorM < aboveM - 0.001 ? 1 : 0
        }
    }
    assert.ok(patches > 20 && furthestM > 0.05, `${patches} patches, off by ${furthestM} m at most`)
    // In some patches the triangle over the worst of the ground is not the one that keeps nearest to it.
    assert.ok(byAnother > 0, `in ${byAnother} of ${patches} patches another triangle is nearer than the one above`)
})

test('a patch ruler needs a square grid too', () => {
    assert.throws(() => createPatchRuler(new Float32Array(3 * 12)), /not a square grid/u)
})
