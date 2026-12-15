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

import { MAX_TRIANGLES, buildClusterHierarchy } from './cluster-hierarchy.ts'
import { ISLAND_CELL_M, islandHeight, islandMesh } from './island.ts'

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
 * there is no square root for a GPU and JavaScript to round differently.
 */
function fits(c: number, error: number, sphere: number, eye: readonly number[], pxScale: number, r: Rounding): boolean {
    const reachM = r(lane(c, error) * pxScale)
    if (reachM <= CUT_NEAR_M) {
        return true
    }
    const dx = r(lane(c, sphere) - (eye[0] ?? 0))
    const dy = r(lane(c, sphere + 1) - (eye[1] ?? 0))
    const dz = r(lane(c, sphere + 2) - (eye[2] ?? 0))
    const outer = r(reachM + lane(c, sphere + 3))
    return r(outer * outer) <= r(r(r(dx * dx) + r(dy * dy)) + r(dz * dz))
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

// Eyes from 0.2 m above the ground to 2 km up, over the island and beyond its shore, on a phone held upright.
const PX_PER_RADIAN = pixelsPerRadian(844, (50 * Math.PI) / 180)
const ALLOWED_PX = [0.5, 1, 2, 4]
const height = islandHeight(SIZE_M)
const rng = createRng(11)
const eyes = Array.from({ length: 48 }, () => {
    const x = (rng.next() - 0.5) * SIZE_M * 1.4
    const z = (rng.next() - 0.5) * SIZE_M * 1.4
    const overIsland = Math.abs(x) < SIZE_M / 2 && Math.abs(z) < SIZE_M / 2
    return [x, (overIsland ? height(x, z) : 0) + 0.2 * 10_000 ** rng.next(), z]
})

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

test('errors never shrink up the hierarchy and every parent sphere contains the own sphere, as stored', () => {
    for (const c of all) {
        assert.ok(lane(c, CUT_PARENT_ERROR) >= lane(c, CUT_OWN_ERROR), `cluster ${c}: parent error under its own`)
        assert.equal(lane(c, CUT_OWN_ERROR) === 0, lane(c, CUT_LEVEL) === 0, 'only level 0 is exact')
        // The furthest point of the own sphere from the parent's center, in the f32 values the file holds.
        const reachM =
            Math.hypot(
                lane(c, CUT_OWN_SPHERE) - lane(c, CUT_PARENT_SPHERE),
                lane(c, CUT_OWN_SPHERE + 1) - lane(c, CUT_PARENT_SPHERE + 1),
                lane(c, CUT_OWN_SPHERE + 2) - lane(c, CUT_PARENT_SPHERE + 2),
            ) + lane(c, CUT_OWN_SPHERE + 3)
        assert.ok(reachM <= lane(c, CUT_PARENT_SPHERE + 3), `cluster ${c}: its sphere sticks out of its parent's`)
    }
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
        // And the eyes do their job: every level is drawn somewhere, half the cuts join three levels (an island
        // this small has room for no more), and from far enough away the cut is the root alone.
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
    assert.ok(open > 0 && torn > eyes.length, `${open} open edges in ${torn} of ${eyes.length * 4} cuts`)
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
