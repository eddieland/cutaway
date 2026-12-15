import assert from 'node:assert/strict'
import { test } from 'node:test'

import {
    CUT_BOUNDS_STRIDE,
    CUT_CLUSTER_LEVEL,
    CUT_CLUSTER_STRIDE,
    CUT_CLUSTER_TRIANGLES,
    CUT_CLUSTER_TRIANGLE_OFFSET,
    CUT_CLUSTER_VERTEX_OFFSET,
    CUT_CONE,
    CUT_CULL_SPHERE,
    CUT_LEVEL,
    CUT_NEAR_M,
    CUT_NO_PARENT_ERROR_M,
    CUT_NO_PARENT_LEVEL,
    CUT_OWN_ERROR,
    CUT_OWN_SPHERE,
    CUT_PARENT_ERROR,
    CUT_PARENT_LEVEL,
    CUT_PARENT_SPHERE,
    createRng,
    pixelsPerRadian,
} from '@cutaway/core'

import { MAX_TRIANGLES, buildClusterHierarchy, countBare, groupRadius } from './cluster-hierarchy.ts'
import { createHeightfieldRuler } from './heightfield-error.ts'
import type { Weigh } from './heightfield-error.ts'
import { ISLAND_CELL_M, islandHeight, islandMesh } from './island.ts'
import { createSlowGround } from './testing.ts'

// A small island: the same code as the baked one, 96 cells a side (18,432 triangles, 28.8 m across) instead of 512.
const CELLS = 96
const SIDE = CELLS + 1
const SIZE_M = CELLS * ISLAND_CELL_M
const mesh = islandMesh(CELLS)
const vertexCount = mesh.positions.length / 3
const hierarchy = await buildClusterHierarchy(mesh)
const { clusterCount, levels } = hierarchy

/** One of a cluster's four words, and one of its twenty floats, by the names core gives them. */
const word = (c: number, field: number): number => hierarchy.clusters[c * CUT_CLUSTER_STRIDE + field] ?? 0
const lane = (c: number, field: number): number => hierarchy.bounds[c * CUT_BOUNDS_STRIDE + field] ?? 0
const all = Array.from({ length: clusterCount }, (_, c) => c)

/** How many vertices cluster c has: its run ends where the next cluster's begins. */
function vertexCountOf(c: number): number {
    const end = c + 1 < clusterCount ? word(c + 1, CUT_CLUSTER_VERTEX_OFFSET) : hierarchy.vertices.length
    return end - word(c, CUT_CLUSTER_VERTEX_OFFSET)
}

/** Every cluster's triangles as the vertex pulling reads them: three indices into the mesh's positions each. */
const corners = all.map((c) =>
    Array.from({ length: word(c, CUT_CLUSTER_TRIANGLES) * 3 }, (_, k) => {
        const local = hierarchy.triangles[word(c, CUT_CLUSTER_TRIANGLE_OFFSET) + k] ?? 255
        assert.ok(local < vertexCountOf(c), `cluster ${c} names a vertex it does not have`)
        return hierarchy.vertices[word(c, CUT_CLUSTER_VERTEX_OFFSET) + local] ?? -1
    }),
)

/** The island's rim: the first and last vertex of every row and column of the grid. */
function onRim(v: number): boolean {
    const i = v % SIDE
    const j = Math.floor(v / SIDE)
    return i === 0 || j === 0 || i === CELLS || j === CELLS
}

/**
 * Is a set of clusters one surface? Edges are counted by their two vertex indices, which is exact: no level makes a
 * vertex. An edge inside the island has a triangle on each side, running opposite ways along it; an edge with one
 * triangle is the island's rim. Anything else is a crack (`open`), two sheets on each other (`over`) or a triangle
 * turned over (`turned`). A disk has Euler characteristic 1: a hole or a loose piece would change it.
 */
function inspect(ids: readonly number[]): {
    open: number
    over: number
    turned: number
    euler: number
    triangles: number
} {
    // Per edge: 1 for each triangle running from its lower index to its higher, 1000 for each running back.
    const uses = new Map<number, number>()
    const used = new Set<number>()
    let triangles = 0
    for (const c of ids) {
        const list = corners[c] ?? []
        triangles += list.length / 3
        for (let t = 0; t < list.length; t += 3) {
            for (let e = 0; e < 3; e++) {
                const a = list[t + e] ?? 0
                const b = list[t + ((e + 1) % 3)] ?? 0
                const key = Math.min(a, b) * vertexCount + Math.max(a, b)
                uses.set(key, (uses.get(key) ?? 0) + (a < b ? 1 : 1000))
                used.add(a)
            }
        }
    }
    const found = { open: 0, over: 0, turned: 0, euler: used.size - uses.size + triangles, triangles }
    for (const [key, count] of uses) {
        const total = (count % 1000) + Math.floor(count / 1000)
        if (total === 1) {
            found.open += onRim(Math.floor(key / vertexCount)) && onRim(key % vertexCount) ? 0 : 1
        } else if (total > 2) {
            found.over += 1
        } else if (count !== 1001) {
            found.turned += 1
        }
    }
    return found
}

const SURFACE = { open: 0, over: 0, turned: 0, euler: 1 }

/** A triangle as a key that keeps its winding: its three indices turned so that the lowest comes first. */
function windingKey(a: number, b: number, c: number): string {
    const turned = a < b && a < c ? [a, b, c] : b < c ? [b, c, a] : [c, a, b]
    return turned.join(',')
}

/** The arithmetic the rule runs in: JavaScript's doubles as they are, or rounded to a shader's 32-bit floats. */
type Rounding = (value: number) => number
const f64: Rounding = (value) => value

/**
 * The run-time rule, in the form the exhibit's `technique.ts` and its shader use. `reachM` is the distance at which
 * the error is exactly the allowed pixels, `errorM * pixelsPerRadian / allowedPx`; a group fits when the nearest
 * point of its sphere is at least that far away, and nothing is judged from nearer than `CUT_NEAR_M`. Squared, so
 * there is no square root for a GPU and JavaScript to round differently. `sphere` is x, y, z and radius.
 */
function fitsIn(
    errorM: number,
    sphere: ArrayLike<number>,
    eye: readonly number[],
    pxScale: number,
    r: Rounding,
): boolean {
    const reachM = r(errorM * pxScale)
    if (reachM <= CUT_NEAR_M) {
        return true
    }
    const dx = r((sphere[0] ?? 0) - (eye[0] ?? 0))
    const dy = r((sphere[1] ?? 0) - (eye[1] ?? 0))
    const dz = r((sphere[2] ?? 0) - (eye[2] ?? 0))
    const outer = r(reachM + (sphere[3] ?? 0))
    return r(outer * outer) <= r(r(r(dx * dx) + r(dy * dy)) + r(dz * dz))
}

/** The rule asked of cluster c: `error` and `sphere` are the lanes to read. */
function fits(c: number, error: number, sphere: number, eye: readonly number[], pxScale: number, r: Rounding): boolean {
    const at = c * CUT_BOUNDS_STRIDE + sphere
    return fitsIn(lane(c, error), hierarchy.bounds.subarray(at, at + 4), eye, pxScale, r)
}

/** A cluster is in the cut when its own group's error fits and its parent's does not. */
function selectCut(
    eye: readonly number[],
    pxScale: number,
    r: Rounding,
    ownSphere = CUT_OWN_SPHERE,
    parentSphere = CUT_PARENT_SPHERE,
): number[] {
    const eyeR = eye.map((x) => r(x))
    return all.filter(
        (c) =>
            fits(c, CUT_OWN_ERROR, ownSphere, eyeR, r(pxScale), r) &&
            !fits(c, CUT_PARENT_ERROR, parentSphere, eyeR, r(pxScale), r),
    )
}

// Eyes from 0.2 m above the ground to 2 km up, over the island and beyond its shore, on a phone held upright, at
// every stop of the exhibit's slider for the allowed error.
const PX_PER_RADIAN = pixelsPerRadian(844, (50 * Math.PI) / 180)
const ALLOWED_PX = [0.25, 0.5, 1, 2, 4, 8, 16]
const height = islandHeight(SIZE_M)
const rng = createRng(11)
const eyes = Array.from({ length: 48 }, () => {
    const x = (rng.next() - 0.5) * SIZE_M * 1.4
    const z = (rng.next() - 0.5) * SIZE_M * 1.4
    const overIsland = Math.abs(x) < SIZE_M / 2 && Math.abs(z) < SIZE_M / 2
    return [x, (overIsland ? height(x, z) : 0) + 0.2 * 10_000 ** rng.next(), z]
})
// Eyes placed by chance seldom land where one of the top levels is drawn: its record and the next level's can be an
// eighth apart, and from far away that is all the room there is. So a ladder of eyes stands over the middle of the
// island as well, from 400 m up to 800 m in eight rungs. The allowance doubles from stop to stop, so between them
// the rungs and the stops see an error of every size in steps of 9%.
const RUNGS = 8
for (let rung = 0; rung < RUNGS; rung++) {
    eyes.push([0, 400 * 2 ** (rung / RUNGS), 0])
}

test('two builds of the same mesh give the same tables', async () => {
    const again = await buildClusterHierarchy(islandMesh(CELLS))
    assert.deepEqual(again.clusters, hierarchy.clusters)
    assert.deepEqual(again.bounds, hierarchy.bounds)
    assert.deepEqual(again.vertices, hierarchy.vertices)
    assert.deepEqual(again.triangles, hierarchy.triangles)
    assert.deepEqual(again.levels, hierarchy.levels)
})

test('level 0 is the mesh: every triangle in exactly one cluster, wound as it was', () => {
    const wanted = new Map<string, number>()
    for (let t = 0; t < mesh.indices.length; t += 3) {
        const k = windingKey(mesh.indices[t] ?? 0, mesh.indices[t + 1] ?? 0, mesh.indices[t + 2] ?? 0)
        wanted.set(k, (wanted.get(k) ?? 0) + 1)
    }
    let seen = 0
    for (const c of all.filter((cluster) => word(cluster, CUT_CLUSTER_LEVEL) === 0)) {
        const list = corners[c] ?? []
        for (let t = 0; t < list.length; t += 3) {
            const k = windingKey(list[t] ?? 0, list[t + 1] ?? 0, list[t + 2] ?? 0)
            const left = wanted.get(k) ?? 0
            assert.ok(left > 0, `triangle ${k} of cluster ${c} is in the mesh, once`)
            wanted.set(k, left - 1)
            seen += 1
        }
    }
    assert.equal(seen, mesh.indices.length / 3)
    assert.equal(levels[0]?.triangles, mesh.indices.length / 3)
})

test('clusters are stored level by level, none over 64 triangles or 64 vertices, and both level fields agree', () => {
    let at = 0
    for (const [l, level] of levels.entries()) {
        let triangles = 0
        for (let c = at; c < at + level.clusters; c++) {
            assert.equal(word(c, CUT_CLUSTER_LEVEL), l)
            assert.equal(lane(c, CUT_LEVEL), l)
            const count = word(c, CUT_CLUSTER_TRIANGLES)
            assert.ok(count >= 1 && count <= MAX_TRIANGLES)
            assert.ok(vertexCountOf(c) >= 3 && vertexCountOf(c) <= 64)
            triangles += count
        }
        assert.equal(triangles, level.triangles)
        at += level.clusters
    }
    assert.equal(at, clusterCount)
    assert.equal(hierarchy.triangles.length % 4, 0, 'the triangle bytes can be read as u32 words')
})

test('each level has about half the triangles of the one before, down to one root, and nothing is stuck', () => {
    assert.ok(levels.length >= 8, `${levels.length} levels`)
    for (const [l, level] of levels.entries()) {
        const share = level.triangles / (levels[l - 1]?.triangles ?? level.triangles * 2)
        assert.ok(share > 0.4 && share < 0.6, `level ${l} has ${share.toFixed(2)} of the triangles of level ${l - 1}`)
    }
    assert.equal(levels.at(-1)?.clusters, 1)
    // The root is the last cluster made, and the only one nothing consumed.
    const roots = all.filter((c) => lane(c, CUT_PARENT_LEVEL) === CUT_NO_PARENT_LEVEL)
    assert.deepEqual(roots, [clusterCount - 1])
    assert.equal(lane(clusterCount - 1, CUT_PARENT_ERROR), CUT_NO_PARENT_ERROR_M)
    for (const c of all.slice(0, -1)) {
        const parentLevel = lane(c, CUT_PARENT_LEVEL)
        assert.ok(parentLevel > lane(c, CUT_LEVEL) && parentLevel < levels.length, `cluster ${c} has a parent`)
        assert.ok(lane(c, CUT_PARENT_ERROR) < CUT_NO_PARENT_ERROR_M)
    }
})

test('a group is kept above what it consumed, in error and in sphere, by what the rounding of the rule needs', () => {
    // More than "errors never shrink and spheres nest": a parent whose error only equals its member's, or whose
    // sphere only just contains it, can fit in 32 bits from an eye where the member does not. The rule's rounding
    // is worth under eleven floats of the error and nine of the radius; `KEPT_ABOVE_BY` is what the bake keeps.
    let kept = 0
    for (const c of all) {
        assert.equal(lane(c, CUT_OWN_ERROR) === 0, lane(c, CUT_LEVEL) === 0, 'only level 0 is exact')
        if (lane(c, CUT_PARENT_LEVEL) === CUT_NO_PARENT_LEVEL) {
            continue
        }
        // Level 0 has no error to be kept above: an error of nothing fits from anywhere.
        const ownM = lane(c, CUT_OWN_ERROR)
        const overM = ownM > 0 ? floatsAbove(ownM, KEPT_ABOVE_BY) : 0
        assert.ok(lane(c, CUT_PARENT_ERROR) >= overM, `cluster ${c}: its parent's error is not kept above its own`)
        // The furthest point of the own sphere from the parent's center, in the f32 values the file holds.
        const reachM =
            Math.hypot(
                lane(c, CUT_OWN_SPHERE) - lane(c, CUT_PARENT_SPHERE),
                lane(c, CUT_OWN_SPHERE + 1) - lane(c, CUT_PARENT_SPHERE + 1),
                lane(c, CUT_OWN_SPHERE + 2) - lane(c, CUT_PARENT_SPHERE + 2),
            ) + lane(c, CUT_OWN_SPHERE + 3)
        assert.ok(
            lane(c, CUT_PARENT_SPHERE + 3) >= floatsAbove(reachM, KEPT_ABOVE_BY),
            `cluster ${c}: its parent's sphere is not kept outside its own`,
        )
        kept += 1
    }
    assert.equal(kept, clusterCount - 1)
})

test('a level entry carries the largest error on that level, and the errors rise along the chain', () => {
    for (const [l, level] of levels.entries()) {
        const drawn = all.filter((c) => lane(c, CUT_LEVEL) <= l && l < lane(c, CUT_PARENT_LEVEL))
        assert.equal(level.errorM, Math.max(...drawn.map((c) => lane(c, CUT_OWN_ERROR))))
        assert.ok(level.errorM >= (levels[l - 1]?.errorM ?? 0))
    }
    assert.equal(levels[0]?.errorM, 0)
})

for (const [name, rounding] of [
    ['64-bit', f64],
    ['32-bit', Math.fround],
] as const) {
    test(`the cut has no crack, from any eye, in ${name} arithmetic`, () => {
        const levelsSeen = new Set<number>()
        let mixed = 0
        let fewest = Infinity
        for (const eye of eyes) {
            for (const allowedPx of ALLOWED_PX) {
                const cut = selectCut(eye, PX_PER_RADIAN / allowedPx, rounding)
                const { triangles, ...found } = inspect(cut)
                assert.deepEqual(found, SURFACE, `eye ${eye.map((x) => x.toFixed(2)).join(', ')} at ${allowedPx} px`)
                const inCut = new Set(cut.map((c) => word(c, CUT_CLUSTER_LEVEL)))
                mixed += inCut.size >= 3 ? 1 : 0
                fewest = Math.min(fewest, triangles)
                for (const level of inCut) {
                    levelsSeen.add(level)
                }
            }
        }
        // And the eyes do their job: every level is drawn somewhere, more than half the cuts join three levels or
        // four (an island this small has room for no more), and from far enough away the cut is the root alone.
        assert.equal(levelsSeen.size, levels.length)
        assert.ok(mixed >= (eyes.length * ALLOWED_PX.length) / 2, `${mixed} cuts of three levels`)
        assert.equal(fewest, levels.at(-1)?.triangles)
    })
}

test('every whole level is a surface too', () => {
    for (const l of levels.keys()) {
        const drawn = all.filter((c) => word(c, CUT_CLUSTER_LEVEL) <= l && l < lane(c, CUT_PARENT_LEVEL))
        const { triangles, ...found } = inspect(drawn)
        assert.deepEqual(found, SURFACE, `level ${l}`)
        assert.ok(triangles >= (levels[l]?.triangles ?? Infinity))
    }
})

// ---------------------------------------------------------------------------------------------------------------
// The errors, measured again here with nothing of the bake's ruler: the island's ground under every triangle of a
// cluster, found the slow way (`testing.ts`) as its flat pieces, each against every triangle of the cluster.
// ---------------------------------------------------------------------------------------------------------------

/** A vertex's column and row on the grid. */
const column = (v: number): number => v % SIDE
const row = (v: number): number => Math.floor(v / SIDE)

/** Which way the path from vertex `from` to vertex `to` and on to grid point (i, j) turns: 0 for straight on. */
const turn = (from: number, to: number, i: number, j: number): number =>
    (column(to) - column(from)) * (j - row(from)) - (i - column(from)) * (row(to) - row(from))

/**
 * The vertices of the island that cluster c passes over, its border included, each once. Decided in whole numbers:
 * under a triangle, the paths along its three edges to a grid point never turn both ways. A triangle standing on
 * edge, three vertices in a row, has nothing under it.
 */
function verticesUnder(c: number): number[] {
    const found = new Set<number>()
    const list = corners[c] ?? []
    for (let t = 0; t < list.length; t += 3) {
        const [a = 0, b = 0, cc = 0] = list.slice(t, t + 3)
        if (turn(a, b, column(cc), row(cc)) === 0) {
            continue
        }
        for (let j = Math.min(row(a), row(b), row(cc)); j <= Math.max(row(a), row(b), row(cc)); j++) {
            for (
                let i = Math.min(column(a), column(b), column(cc));
                i <= Math.max(column(a), column(b), column(cc));
                i++
            ) {
                const turns = [turn(a, b, i, j), turn(b, cc, i, j), turn(cc, a, i, j)]
                if (turns.every((side) => side >= 0) || turns.every((side) => side <= 0)) {
                    found.add(j * SIDE + i)
                }
            }
        }
    }
    return [...found]
}
const under = all.map((c) => verticesUnder(c))

const slow = createSlowGround(mesh)

/** The triangles of cluster c, each as three vertices of the island. */
function trianglesOf(c: number): [number, number, number][] {
    const list = corners[c] ?? []
    return Array.from({ length: list.length / 3 }, (_, t) => [
        list[t * 3] ?? 0,
        list[t * 3 + 1] ?? 0,
        list[t * 3 + 2] ?? 0,
    ])
}

/**
 * How far the ground under cluster c is from the cluster, as the bake measures it: for each flat piece of that
 * ground, how near one triangle of the cluster keeps to all of it, and of those the largest. A piece is held to a
 * triangle at its corners: the vertices of the island there, and the places where an edge of the triangle over it
 * crosses an edge of the island.
 */
function stepOf(c: number): number {
    let stepM = 0
    for (const above of trianglesOf(c)) {
        for (const piece of slow.pieces(...above)) {
            // The cluster's nearest triangle keeps no further from a piece than the one above it does, and one
            // triangle is quick to try: every triangle is tried only for a piece that could be the furthest.
            if (slow.heldByOneM(piece, above) > stepM) {
                stepM = Math.max(stepM, slow.heldByOneM(piece, corners[c] ?? []))
            }
        }
    }
    return stepM
}
const stepsM = all.map((c) => (lane(c, CUT_LEVEL) > 0 ? stepOf(c) : 0))

/**
 * The groups, read back from the lanes. A group is one record shared by the clusters it made, as their own, and by
 * the clusters it consumed, as their parent's: so the clusters with one sphere and level in those lanes are one
 * group's.
 */
interface Group {
    readonly made: number[]
    readonly consumed: number[]
}
const groups = new Map<string, Group>()
function groupOf(c: number, sphere: number, level: number): Group {
    const key = `${[0, 1, 2, 3].map((k) => lane(c, sphere + k)).join(' ')} at ${lane(c, level)}`
    const group = groups.get(key) ?? { made: [], consumed: [] }
    groups.set(key, group)
    return group
}
for (const c of all) {
    if (lane(c, CUT_LEVEL) > 0) {
        groupOf(c, CUT_OWN_SPHERE, CUT_LEVEL).made.push(c)
    }
    if (lane(c, CUT_PARENT_LEVEL) !== CUT_NO_PARENT_LEVEL) {
        groupOf(c, CUT_PARENT_SPHERE, CUT_PARENT_LEVEL).consumed.push(c)
    }
}

/**
 * How many 32-bit floats the bake raises a measured record above the float it rounds up to, and how many it keeps
 * a group above what it consumed (`RULE_ROUNDING_STEPS` and `ORDER_ROUNDING_STEPS` in `cluster-hierarchy.ts`), and
 * the same rounding and raising done here another way: through the float's bits in a typed array.
 */
const RAISED_BY = 8
const KEPT_ABOVE_BY = 12
const bitsOfFloat = new Uint32Array(1)
const floatOfBits = new Float32Array(bitsOfFloat.buffer)
/** The 32-bit float at or above a length, and then `steps` floats above that. */
function floatsAbove(valueM: number, steps: number): number {
    // Rounded to the nearest float, which may be the one below.
    floatOfBits[0] = valueM
    bitsOfFloat[0] = (bitsOfFloat[0] ?? 0) + (Math.fround(valueM) < valueM ? 1 : 0) + steps
    return floatOfBits[0]
}
const raised = (valueM: number): number => floatsAbove(valueM, RAISED_BY)

test('a group has one record: the clusters it made carry it as their own and those it consumed as their parent', () => {
    // Every group made something out of something, and every cluster above level 0 was made by one.
    assert.ok(groups.size > 50, `${groups.size} groups`)
    let made = 0
    for (const group of groups.values()) {
        assert.ok(group.made.length > 0 && group.consumed.length > group.made.length)
        made += group.made.length
        const errorM = lane(group.made[0] ?? 0, CUT_OWN_ERROR)
        assert.ok(group.made.every((c) => lane(c, CUT_OWN_ERROR) === errorM))
        assert.ok(group.consumed.every((c) => lane(c, CUT_PARENT_ERROR) === errorM))
    }
    assert.equal(made, clusterCount - (levels[0]?.clusters ?? 0))
})

test("a group's error is measured: how near a triangle keeps to each piece of ground, or what it consumed", () => {
    let measuredGroups = 0
    for (const group of groups.values()) {
        // The group's own step: each cluster it made, against the island's ground under that cluster's triangles.
        const stepM = Math.max(...group.made.map((c) => stepsM[c] ?? 0))
        const recordedM = lane(group.made[0] ?? 0, CUT_OWN_ERROR)
        const beneathM = Math.max(...group.consumed.map((c) => lane(c, CUT_OWN_ERROR)))
        // Never under the measure, and never under anything beneath it.
        assert.ok(recordedM >= stepM && recordedM >= beneathM)
        // And not a float more than it has to be. Where the group's own step is the larger, the record is the
        // measure, raised as the bake raises it; where what it consumed is, the record is that, kept above it by
        // what the rule's rounding needs. Anything else here, and somebody has made a bound hold by padding it.
        const stepRaisedM = stepM > 0 ? raised(stepM) : 0
        const beneathKeptM = beneathM > 0 ? floatsAbove(beneathM, KEPT_ABOVE_BY) : 0
        assert.equal(recordedM, Math.max(stepRaisedM, beneathKeptM))
        measuredGroups += stepRaisedM > beneathKeptM ? 1 : 0
    }
    // The step is the larger in most groups, so most records are measures and not something handed up.
    assert.ok(measuredGroups > groups.size * 0.75, `${measuredGroups} of ${groups.size} groups record their own step`)
})

test('however finely the ground is looked at, no point under a cluster is further from it than its record', () => {
    // The record is found at the corners of the ground's flat pieces. Here the ground under every triangle is
    // looked at on a lattice three times as fine as the island's own grid, which has none of the middles of the
    // island's edges on it.
    let points = 0
    let nearest = 0
    for (const c of all.filter((cluster) => lane(cluster, CUT_LEVEL) > 0)) {
        const recordedM = lane(c, CUT_OWN_ERROR)
        for (const above of trianglesOf(c)) {
            for (const point of slow.lattice(...above, 3)) {
                // The triangle over a point is no nearer to it than the nearest of the cluster is, and trying one
                // triangle is quick: the others are asked only where that one is not well within the record.
                const aboveM = slow.nearestM(point, above)
                const awayM = aboveM > recordedM * 0.99 ? slow.nearestM(point, corners[c] ?? []) : aboveM
                assert.ok(awayM <= recordedM, `cluster ${c}: ${awayM} m from the cluster, ${recordedM} m recorded`)
                nearest = Math.max(nearest, awayM / recordedM)
                points += 1
            }
        }
    }
    // The lattice has every vertex of the island on it, under every level, and somewhere a record is all used.
    assert.ok(points > vertexCount * 9 * (levels.length - 1), `${points} points`)
    assert.ok(nearest > 0.999_99, `the nearest a point comes to its record is ${nearest} of it`)
})

test("all the ground under a group is inside the group's sphere, as stored, with the rule's rounding to spare", () => {
    let asked = 0
    for (const group of groups.values()) {
        const first = group.made[0] ?? 0
        const centerX = lane(first, CUT_OWN_SPHERE)
        const centerY = lane(first, CUT_OWN_SPHERE + 1)
        const centerZ = lane(first, CUT_OWN_SPHERE + 2)
        // The ground under a triangle is made of flat pieces, so if their corners are inside, all of it is.
        const ground = group.made.flatMap((c) => trianglesOf(c).flatMap((above) => slow.pieces(...above).flat()))
        for (const [x, y, z] of ground) {
            const toCenterM = Math.hypot(x - centerX, y - centerY, z - centerZ)
            assert.ok(raised(toCenterM) <= lane(first, CUT_OWN_SPHERE + 3), `the group of cluster ${first}`)
        }
        asked += ground.length
    }
    assert.ok(asked > vertexCount * (levels.length - 1))
})

test("a group's sphere reaches the furthest ground under its clusters, where its members' spheres do not", () => {
    // In a build the members' spheres hold that ground with room to spare, nearly always: no island built here has
    // a group where they do not, and the test above passes without the reach being asked for at all. So the case
    // is made by hand. Holding the members' spheres takes 12.5 m, and the ground reaches 20 micrometers further:
    // level 0's spheres are meshoptimizer's, and can come that short of their own vertices. What the group is kept
    // above its members by, twelve floats, is 11 micrometers at this length and does not reach it.
    const nestingM = 12.5
    const keptAboveM = floatsAbove(nestingM, KEPT_ABOVE_BY)
    const reachM = nestingM + 20e-6
    assert.ok(keptAboveM < reachM)
    // The radius is the ground's reach then, raised as a measured length is: the same demand the test above makes.
    assert.equal(groupRadius(nestingM, reachM), raised(reachM))
    // Ground the members' spheres hold changes nothing, however near their edge it is.
    assert.equal(groupRadius(nestingM, 3), keptAboveM)
    assert.equal(groupRadius(nestingM, nestingM), keptAboveM)
    // The two margins meet four floats past the members' spheres: ground that reaches there, raised by its eight,
    // is at the twelve the group is kept above them by. A float further, and it is the ground that sets the radius.
    const meetingM = floatsAbove(nestingM, KEPT_ABOVE_BY - RAISED_BY)
    assert.equal(groupRadius(nestingM, meetingM), keptAboveM)
    assert.equal(groupRadius(nestingM, floatsAbove(meetingM, 1)), floatsAbove(keptAboveM, 1))
})

/** Twice the area of cluster c seen from above, in cells: what it covers of the grid, less what it covers twice. */
function areaOnGrid(c: number): number {
    const list = corners[c] ?? []
    let twice = 0
    for (let t = 0; t < list.length; t += 3) {
        // The island's triangles turn this way seen from above; one turned over counts against.
        twice -= turn(list[t] ?? 0, list[t + 1] ?? 0, column(list[t + 2] ?? 0), row(list[t + 2] ?? 0))
    }
    return twice
}

test('every whole level and every cut passes over all of the island, every vertex of it and all its ground', () => {
    // What a record says is about the ground a cluster passes over. So the allowed error covers a point of the
    // island only if some cluster of the cut is over it: the rim, which is not locked, must not have pulled back.
    // A cut is one closed surface (the no-crack tests), so it is over all the ground if its rim is the island's:
    // if it is over every vertex, and its area seen from above is the whole square's.
    const seen = new Uint32Array(vertexCount)
    let stamp = 0
    const covered = (ids: readonly number[]): number => {
        stamp += 1
        let count = 0
        for (const c of ids) {
            for (const v of under[c] ?? []) {
                count += seen[v] === stamp ? 0 : 1
                seen[v] = stamp
            }
        }
        return count
    }
    const areas = all.map((c) => areaOnGrid(c))
    const area = (ids: readonly number[]): number => ids.reduce((sum, c) => sum + (areas[c] ?? 0), 0)
    for (const l of levels.keys()) {
        const drawn = all.filter((c) => word(c, CUT_CLUSTER_LEVEL) <= l && l < lane(c, CUT_PARENT_LEVEL))
        assert.equal(covered(drawn), vertexCount, `level ${l}`)
        assert.equal(area(drawn), 2 * CELLS * CELLS, `level ${l}`)
    }
    for (const eye of eyes) {
        for (const allowedPx of ALLOWED_PX) {
            const cut = selectCut(eye, PX_PER_RADIAN / allowedPx, f64)
            assert.equal(covered(cut), vertexCount)
            assert.equal(area(cut), 2 * CELLS * CELLS)
        }
    }
})

test('the build counts the vertices its groups leave bare: none here, three on an island that has them', async () => {
    // Why every cut passes over every vertex, in the test above: no group passes over less than it consumed. The
    // count again, from the finished tables and with this file's own idea of what is under a cluster.
    let bare = 0
    for (const group of groups.values()) {
        const kept = new Set(group.made.flatMap((c) => under[c] ?? []))
        const had = new Set(group.consumed.flatMap((c) => under[c] ?? []))
        assert.ok(kept.size > 0 && had.size > 0)
        bare += [...had].filter((v) => !kept.has(v)).length
    }
    assert.equal(bare, 0)
    assert.equal(hierarchy.bareVertices, 0)
    // It is so of this island and not of every one. With 160 cells and seed 15, a cluster of level 5 lies folded
    // over three vertices that the cluster beside it passes over too (17964 to 17966), and the group of level 6
    // that consumes it simplifies the fold away. The build goes on and says so; refusing the island is the bake's
    // business (`cut.ts`).
    const folded = await buildClusterHierarchy(islandMesh(160, ISLAND_CELL_M, 15))
    assert.equal(folded.bareVertices, 3)
    assert.equal(folded.levels.at(-1)?.clusters, 1)
})

/** A cluster as the count of bare vertices sees it: the island's vertices it is over. */
function clusterOver(...vertices: number[]): { ground: Uint32Array } {
    return { ground: Uint32Array.from(vertices) }
}

test('a vertex is bare once in a group, however many of the clusters it consumed pass over it', () => {
    // On the island above the three bare vertices are each under one of the clusters their group consumed, so the
    // case is made by hand. Two clusters consumed, over vertices 1 2 3 and 3 4 5, and one made of them, over 1 2
    // and 5: vertex 3 was under both and is under nothing now, and vertex 4 was under one.
    const marks = new Uint32Array(8)
    const consumed = [clusterOver(1, 2, 3), clusterOver(3, 4, 5)]
    assert.equal(countBare(consumed, [clusterOver(1, 2, 5)], marks, 1), 2)
    // The next group has the next mark, and nothing of the last one's is left in its way: vertex 3 is bare again,
    // and vertices 1 and 2, which the last group's clusters were over, are not under this one's.
    assert.equal(countBare([clusterOver(1, 2, 3)], [clusterOver(6)], marks, 2), 3)
    assert.equal(countBare([clusterOver(1, 2, 3)], [clusterOver(3, 1), clusterOver(2)], marks, 3), 0)
})

/** The triangles of some clusters as one list of indices: the surface the ruler measures. */
function surfaceOf(ids: readonly number[]): Uint32Array {
    return new Uint32Array(ids.flatMap((c) => corners[c] ?? []))
}

test('measured as one surface, no whole level is off by more than the error it records', () => {
    const measure = createHeightfieldRuler(mesh.positions)
    for (const [l, level] of levels.entries()) {
        const drawn = all.filter((c) => word(c, CUT_CLUSTER_LEVEL) <= l && l < lane(c, CUT_PARENT_LEVEL))
        // The bake's own ruler for a whole surface, the one the plain chain's levels are measured with.
        const measuredM = measure(surfaceOf(drawn))
        assert.equal(measuredM > 0, l > 0, `level ${l} is off by ${measuredM} m`)
        assert.ok(measuredM <= level.errorM, `level ${l} records ${level.errorM} m and is off by ${measuredM} m`)
        // Nor is the record far over it. It may be a little: a cluster is measured against its own triangles, and
        // ground at its border can be nearer to the cluster beside it.
        assert.ok(level.errorM <= measuredM * 1.01, `level ${l} records ${level.errorM} m for ${measuredM} m`)
    }
})

for (const [name, rounding] of [
    ['64-bit', f64],
    ['32-bit', Math.fround],
] as const) {
    test(`measured, no cut is off by more than the allowed error, from any eye, in ${name} arithmetic`, () => {
        const measure = createHeightfieldRuler(mesh.positions)
        let nearest = 0
        for (const eye of eyes) {
            // The eye is where the rule saw it: a shader's is in 32 bits.
            const [eyeX = 0, eyeY = 0, eyeZ = 0] = eye.map((coordinate) => rounding(coordinate))
            // The pixels that a meter of error at a point takes up on the eye's screen. As in the rule, nothing is
            // judged from nearer than `CUT_NEAR_M`. In 64 bits, so that nothing is rounded between the distance
            // and the pixels.
            const pxPerM: Weigh = (x, y, z) => {
                // oxlint-disable-next-line unicorn/prefer-modern-math-apis -- asked ten million times; hypot is slower
                const awayM = Math.sqrt((x - eyeX) ** 2 + (y - eyeY) ** 2 + (z - eyeZ) ** 2)
                return PX_PER_RADIAN / Math.max(awayM, CUT_NEAR_M)
            }
            for (const allowedPx of ALLOWED_PX) {
                // The largest error on the island as this eye sees it, in pixels: over the flat pieces of the
                // ground, how near one triangle of the cut keeps to all of a piece, each corner's distance times
                // the pixels a meter takes up there.
                const px = measure(surfaceOf(selectCut(eye, PX_PER_RADIAN / allowedPx, rounding)), pxPerM)
                const from = eye.map((coordinate) => coordinate.toFixed(2)).join(', ')
                assert.ok(px <= allowedPx, `${px} px for ${allowedPx} allowed, from ${from}`)
                nearest = Math.max(nearest, px / allowedPx)
            }
        }
        // And the allowance is not kept by staying far under it: some cut comes within a tenth of its own.
        assert.ok(nearest > 0.9, `the nearest any cut comes to its allowance is ${nearest} of it`)
    })
}

test('asked in 32 bits the rule passes a group a hair early, and never one whose record was raised', () => {
    // Why a record is raised at all. The rule rounds at every step, so it can find that a group fits when, worked
    // out exactly, its error times the scale plus its radius is a hair over the distance to the eye. Here are
    // groups whose true error and reach are known, seen from eyes set a few floats either side of that edge, and
    // asked about twice: stored rounded up and no more, and stored as the bake stores them.
    const edge = createRng(29)
    const part = 2 ** -24
    let early = 0
    let earliest = 0
    let fitting = 0
    for (let trial = 0; trial < 200_000; trial++) {
        const center = [(edge.next() - 0.5) * 150, edge.next() * 14, (edge.next() - 0.5) * 150].map((coordinate) =>
            Math.fround(coordinate),
        )
        const [x = 0, y = 0, z = 0] = center
        const errorM = 0.005 * 2000 ** edge.next()
        const reachM = 0.5 + edge.next() ** 2 * 120
        const pxScale = PX_PER_RADIAN / (ALLOWED_PX[trial % ALLOWED_PX.length] ?? 1)
        // Exactly: the nearest the eye may come to the center before the error is over the allowed pixels.
        const edgeM = errorM * pxScale + reachM
        const tilt = edge.next() * Math.PI
        const around = edge.next() * Math.PI * 2
        const fromCenterM = edgeM * (1 + (edge.next() * 28 - 8) * part)
        const eye = [
            x + Math.sin(tilt) * Math.cos(around) * fromCenterM,
            y + Math.cos(tilt) * fromCenterM,
            z + Math.sin(tilt) * Math.sin(around) * fromCenterM,
        ].map((coordinate) => Math.fround(coordinate))
        const [eyeX = 0, eyeY = 0, eyeZ = 0] = eye
        const over = edgeM / Math.hypot(x - eyeX, y - eyeY, z - eyeZ) - 1
        if (errorM * pxScale <= CUT_NEAR_M * 1.01) {
            // Judged from the near plane, where no sphere is asked.
            continue
        }
        const roundedUp = Float32Array.of(x, y, z, floatsAbove(reachM, 0))
        if (over > 0 && fitsIn(floatsAbove(errorM, 0), roundedUp, eye, Math.fround(pxScale), Math.fround)) {
            early += 1
            earliest = Math.max(earliest, over)
        }
        const stored = Float32Array.of(x, y, z, raised(reachM))
        if (fitsIn(raised(errorM), stored, eye, Math.fround(pxScale), Math.fround)) {
            fitting += 1
            assert.ok(over <= 0, `trial ${trial}: it fits, and is ${over / part} parts in 2^24 over`)
        }
    }
    // Rounded up and no more, the rule is early, by more than one part in 2^24 and by under the six that its
    // arithmetic allows at the very worst. A record is raised by eight floats, each at least one such part of it.
    assert.ok(early > 500, `${early} groups passed early`)
    assert.ok(earliest > part && earliest < 6 * part, `${earliest / part} parts in 2^24 early at most`)
    assert.ok(fitting > 50_000, `${fitting} groups fit as stored`)
})

/** The other screen the captures are taken on: a desktop window 540 px high, with the same 50 degree camera. */
const DESKTOP_PX_PER_RADIAN = pixelsPerRadian(540, (50 * Math.PI) / 180)

/**
 * Whether the 32-bit rule passes a parent and refuses the cluster it replaces from some eye near the one place it
 * could. Fitting needs the eye at least a threshold away from a center, and the parent's threshold is the further
 * by at least the distance between the two centers. So the parent can only fit where the cluster does not if the
 * eye is on the line from the parent's center through the cluster's own, beyond both, where the parent starts to
 * fit. Eyes are set there a quarter of a float apart, twelve floats to either side, on the line and a hair off it.
 * Spheres are x, y, z and radius; `eye` is scratch.
 */
function passesParentAlone(
    ownErrorM: number,
    own: ArrayLike<number>,
    parentErrorM: number,
    parent: ArrayLike<number>,
    pxScale: number,
    eye: number[],
): boolean {
    const scale = Math.fround(pxScale)
    const betweenM = Math.hypot(
        (own[0] ?? 0) - (parent[0] ?? 0),
        (own[1] ?? 0) - (parent[1] ?? 0),
        (own[2] ?? 0) - (parent[2] ?? 0),
    )
    // Two spheres about one center have no line between them: any will do.
    const alongX = betweenM > 0 ? ((own[0] ?? 0) - (parent[0] ?? 0)) / betweenM : 0.6
    const alongY = betweenM > 0 ? ((own[1] ?? 0) - (parent[1] ?? 0)) / betweenM : 0.48
    const alongZ = betweenM > 0 ? ((own[2] ?? 0) - (parent[2] ?? 0)) / betweenM : 0.64
    const startsToFitM = Math.fround(parentErrorM * scale) + (parent[3] ?? 0)
    for (const aside of [0, 1e-5, -1e-4, 1e-3]) {
        for (let quarter = -48; quarter <= 48; quarter++) {
            const awayM = startsToFitM * (1 + quarter * 2 ** -26)
            eye[0] = Math.fround((parent[0] ?? 0) + (alongX + aside * alongY) * awayM)
            eye[1] = Math.fround((parent[1] ?? 0) + (alongY - aside * alongX) * awayM)
            eye[2] = Math.fround((parent[2] ?? 0) + alongZ * awayM)
            if (
                fitsIn(parentErrorM, parent, eye, scale, Math.fround) &&
                !fitsIn(ownErrorM, own, eye, scale, Math.fround)
            ) {
                return true
            }
        }
    }
    return false
}

test('asked in 32 bits where its parent starts to fit, no cluster is refused while its parent passes', () => {
    // A cluster is drawn while its own record fits and its parent's does not, and the clusters that replace it are
    // drawn once the parent's fits. So if a parent ever fits where the cluster it replaces does not, both are
    // skipped or both are drawn: a hole, or a patch drawn twice with an open edge round it. Every cluster with a
    // parent is asked, on both screens, at every stop.
    const eye = [0, 0, 0]
    let asked = 0
    for (const c of all) {
        if (lane(c, CUT_PARENT_LEVEL) === CUT_NO_PARENT_LEVEL) {
            continue
        }
        const at = c * CUT_BOUNDS_STRIDE
        const own = hierarchy.bounds.subarray(at + CUT_OWN_SPHERE, at + CUT_OWN_SPHERE + 4)
        const parent = hierarchy.bounds.subarray(at + CUT_PARENT_SPHERE, at + CUT_PARENT_SPHERE + 4)
        for (const pxPerRadian of [PX_PER_RADIAN, DESKTOP_PX_PER_RADIAN]) {
            for (const allowedPx of ALLOWED_PX) {
                const alone = passesParentAlone(
                    lane(c, CUT_OWN_ERROR),
                    own,
                    lane(c, CUT_PARENT_ERROR),
                    parent,
                    pxPerRadian / allowedPx,
                    eye,
                )
                assert.ok(
                    !alone,
                    `cluster ${c} at ${allowedPx} px: its parent fits from ${eye.join(', ')}, and it does not`,
                )
                asked += 1
            }
        }
    }
    assert.equal(asked, (clusterCount - 1) * 2 * ALLOWED_PX.length)
})

test('a parent no further above its member than nesting says passes alone; kept as the bake keeps it, never', () => {
    // Why `KEPT_ABOVE_BY` is in the bake, and why on both the error and the radius. Pairs of groups set at the
    // edge: the parent's error some floats above the member's, its radius some floats above the least that holds
    // the member's sphere.
    const pairs = createRng(41)
    const eye = [0, 0, 0]
    const alone = { neither: 0, errorOnly: 0, radiusOnly: 0, both: 0 }
    for (let trial = 0; trial < 6000; trial++) {
        const own = Float32Array.of(
            (pairs.next() - 0.5) * 150,
            pairs.next() * 14,
            (pairs.next() - 0.5) * 150,
            0.5 + pairs.next() ** 2 * 60,
        )
        const errorM = Math.fround(0.003 * 1500 ** pairs.next())
        const tilt = pairs.next() * Math.PI
        const around = pairs.next() * Math.PI * 2
        // One parent in five has the member's own center, as a group does whose clusters would not simplify.
        const apartM = pairs.next() < 0.2 ? 0 : pairs.next() ** 2 * 40
        const parent = Float32Array.of(
            (own[0] ?? 0) - Math.sin(tilt) * Math.cos(around) * apartM,
            (own[1] ?? 0) - Math.cos(tilt) * apartM,
            (own[2] ?? 0) - Math.sin(tilt) * Math.sin(around) * apartM,
            0,
        )
        const nestingM =
            Math.hypot(
                (own[0] ?? 0) - (parent[0] ?? 0),
                (own[1] ?? 0) - (parent[1] ?? 0),
                (own[2] ?? 0) - (parent[2] ?? 0),
            ) + (own[3] ?? 0)
        const pxPerRadian = trial % 2 === 0 ? PX_PER_RADIAN : DESKTOP_PX_PER_RADIAN
        const pxScale = pxPerRadian / (ALLOWED_PX[trial % ALLOWED_PX.length] ?? 1)
        const ask = (errorBy: number, radiusBy: number): number => {
            parent[3] = floatsAbove(nestingM, radiusBy)
            return passesParentAlone(errorM, own, floatsAbove(errorM, errorBy), parent, pxScale, eye) ? 1 : 0
        }
        alone.neither += ask(0, 0)
        alone.errorOnly += ask(KEPT_ABOVE_BY, 0)
        alone.radiusOnly += ask(0, KEPT_ABOVE_BY)
        alone.both += ask(KEPT_ABOVE_BY, KEPT_ABOVE_BY)
    }
    // Kept above in one of the two only, the parent still passes alone: where the error is most of what is asked,
    // the radius cannot make up for it, and the other way round.
    assert.ok(alone.neither > 500, `${alone.neither} parents passed alone`)
    assert.ok(alone.errorOnly > 10 && alone.radiusOnly > 100, `${alone.errorOnly} and ${alone.radiusOnly} passed alone`)
    assert.equal(alone.both, 0)
})

test('judged by its own tight sphere, a cluster disagrees with its neighbors and the surface tears', () => {
    // The exhibit's break-it switch: the same rule and the same errors, but each cluster measures from the sphere
    // round its own triangles. Clusters of one group no longer give one answer.
    let open = 0
    let torn = 0
    for (const eye of eyes) {
        for (const allowedPx of ALLOWED_PX) {
            const found = inspect(selectCut(eye, PX_PER_RADIAN / allowedPx, f64, CUT_CULL_SPHERE, CUT_CULL_SPHERE))
            open += found.open
            torn += found.open > 0 ? 1 : 0
        }
    }
    const cuts = eyes.length * ALLOWED_PX.length
    assert.ok(open > 0 && torn > eyes.length, `${open} open edges in ${torn} of ${cuts} cuts`)
})

test('the cone never culls a cluster that has a triangle facing the camera, at any level', () => {
    const p = mesh.positions
    const eyeRng = createRng(3)
    let culled = 0
    for (let trial = 0; trial < 40; trial++) {
        // Cameras all round the island, below it as well as above: from above, ground never faces away.
        const y = eyeRng.next() * 2 - 1
        const angle = eyeRng.next() * Math.PI * 2
        const distance = 2 + eyeRng.next() ** 2 * 60
        const ring = Math.sqrt(1 - y * y)
        const eye = [ring * Math.cos(angle) * distance, y * distance, ring * Math.sin(angle) * distance]
        for (const c of all) {
            const dx = lane(c, CUT_CULL_SPHERE) - (eye[0] ?? 0)
            const dy = lane(c, CUT_CULL_SPHERE + 1) - (eye[1] ?? 0)
            const dz = lane(c, CUT_CULL_SPHERE + 2) - (eye[2] ?? 0)
            const along = dx * lane(c, CUT_CONE) + dy * lane(c, CUT_CONE + 1) + dz * lane(c, CUT_CONE + 2)
            if (along < lane(c, CUT_CONE + 3) * Math.hypot(dx, dy, dz) + lane(c, CUT_CULL_SPHERE + 3)) {
                continue
            }
            culled += 1
            const list = corners[c] ?? []
            for (let t = 0; t < list.length; t += 3) {
                const [a = 0, b = 0, cc = 0] = list.slice(t, t + 3).map((v) => v * 3)
                const ux = (p[b] ?? 0) - (p[a] ?? 0)
                const uy = (p[b + 1] ?? 0) - (p[a + 1] ?? 0)
                const uz = (p[b + 2] ?? 0) - (p[a + 2] ?? 0)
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
    // And the test does its job: from below, most of the island faces away.
    assert.ok(culled > clusterCount * 40 * 0.1, `${culled} culls in 40 views of ${clusterCount} clusters`)
})
