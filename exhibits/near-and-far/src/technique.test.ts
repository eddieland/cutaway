import assert from 'node:assert/strict'
import { test } from 'node:test'

import {
    CUT_BOUNDS_STRIDE,
    CUT_CLUSTER_STRIDE,
    CUT_CLUSTER_TRIANGLES,
    CUT_CLUSTER_TRIANGLE_OFFSET,
    CUT_CLUSTER_VERTEX_OFFSET,
    CUT_LEVEL,
    CUT_NEAR_M,
    CUT_NO_PARENT_ERROR_M,
    CUT_NO_PARENT_LEVEL,
    CUT_OWN_ERROR,
    CUT_OWN_SPHERE,
    CUT_PARENT_ERROR,
    CUT_PARENT_SPHERE,
    createRng,
    extractPlanes,
    lookAt,
    mat4,
    multiply,
    perspective,
    pixelsPerRadian,
    sphereInFrustum,
} from '@cutaway/core'
import type { CutIsland } from '@cutaway/core'

import { buildClusterHierarchy } from '../../../tools/bake/src/cluster-hierarchy.ts'
import { ISLAND_CELL_M, islandMesh } from '../../../tools/bake/src/island.ts'
import { groundHeightM, nearestGroundM } from './ground.ts'
import { openEdges } from './open-edges.ts'
import {
    DRAWN,
    FACING_AWAY,
    HYSTERESIS,
    NOT_CHOSEN,
    OUTSIDE,
    clusterVerdict,
    countClusters,
    cullVerdict,
    facesAway,
    fits,
    inCut,
    onLevel,
    pickOneLevel,
} from './technique.ts'
import type { CutCounts, CutView } from './technique.ts'

// ---------------------------------------------------------------------------------------------------------------
// A small island, made by the bake's own code: 96 cells a side (18,432 triangles, 28.8 m across, 633 clusters in
// 10 levels) where the baked one has 512. Built once for the whole file.
// ---------------------------------------------------------------------------------------------------------------

const CELLS = 96
const SIZE_M = CELLS * ISLAND_CELL_M
const mesh = islandMesh(CELLS)
const hierarchy = await buildClusterHierarchy(mesh)
const { bounds, clusters, levels } = hierarchy
const count = hierarchy.clusterCount
const { positions } = mesh
const island: CutIsland = {
    positions,
    clusters,
    bounds,
    vertices: hierarchy.vertices,
    // As core's `parseCutIsland` hands the triangle bytes over: four to a word.
    triangleWords: new Uint32Array(
        hierarchy.triangles.buffer,
        hierarchy.triangles.byteOffset,
        hierarchy.triangles.length / 4,
    ),
}
const levelErrorsM = Float32Array.from(levels, (level) => level.errorM)
const all = Array.from({ length: count }, (_, c) => c)
const trianglesOf = (c: number): number => clusters[c * CUT_CLUSTER_STRIDE + CUT_CLUSTER_TRIANGLES]!
const levelOf = (c: number): number => bounds[c * CUT_BOUNDS_STRIDE + CUT_LEVEL]!
const sum = (ids: readonly number[]): number => ids.reduce((total, c) => total + trianglesOf(c), 0)

const FOV_RAD = (50 * Math.PI) / 180
const PHONE = [390, 844] as const
const DESKTOP = [960, 540] as const
const ALLOWED_PX = [0.5, 1, 2, 4, 8]
const CENTER = [0, groundHeightM(positions, CELLS, 0, 0), 0]

/** The six planes of a camera at `eye` looking at `target`. */
function cameraPlanes(
    eye: readonly number[],
    target: readonly number[],
    viewport: readonly [number, number],
): Float32Array {
    const projection = perspective(mat4(), FOV_RAD, viewport[0] / viewport[1], CUT_NEAR_M, 2000, false)
    const view = lookAt(mat4(), eye[0]!, eye[1]!, eye[2]!, target[0]!, target[1]!, target[2]!)
    return extractPlanes(multiply(mat4(), projection, view), false, new Float32Array(24))
}

/** What the exhibit hands the rule each frame, for a camera at `eye` looking at `target`, with both switches on. */
function viewFrom(
    eye: readonly number[],
    target: readonly number[],
    viewport: readonly [number, number],
    allowedPx: number,
): CutView {
    const perRadian = pixelsPerRadian(viewport[1], FOV_RAD)
    return {
        planes: cameraPlanes(eye, target, viewport),
        eye: new Float32Array(eye),
        scale: perRadian / allowedPx,
        levelPerPart: true,
        together: true,
        level: pickOneLevel(levelErrorsM, perRadian, nearestGroundM(positions, CELLS, eye), allowedPx, 0, 0),
    }
}

const noCounts = (): CutCounts => ({
    drawn: 0,
    outside: 0,
    facingAway: 0,
    triangles: 0,
    levels: 0,
    oneLevelTriangles: 0,
    outOfStep: 0,
})

/** Every cluster the rule chooses, culled or not: the cut. */
function cutOf(view: CutView): number[] {
    return all.filter((c) => inCut(bounds, c, view.eye, view.scale, view.together))
}

/**
 * Open edges counted the slow way, from the triangle bytes as the bake wrote them and not from words: a check on
 * `openEdges` that shares none of its arithmetic.
 */
function openEdgesSlowly(ids: readonly number[]): number {
    const vertexCount = positions.length / 3
    const uses = new Map<number, number>()
    for (const c of ids) {
        const firstVertex = clusters[c * CUT_CLUSTER_STRIDE + CUT_CLUSTER_VERTEX_OFFSET]!
        const firstByte = clusters[c * CUT_CLUSTER_STRIDE + CUT_CLUSTER_TRIANGLE_OFFSET]!
        for (let t = 0; t < trianglesOf(c); t++) {
            const corners = [0, 1, 2].map(
                (k) => hierarchy.vertices[firstVertex + hierarchy.triangles[firstByte + t * 3 + k]!]!,
            )
            for (const [k, a] of corners.entries()) {
                const b = corners[(k + 1) % 3]!
                const edge = Math.min(a, b) * vertexCount + Math.max(a, b)
                uses.set(edge, (uses.get(edge) ?? 0) + 1)
            }
        }
    }
    const onRim = (v: number): boolean =>
        v % (CELLS + 1) === 0 || v % (CELLS + 1) === CELLS || v < CELLS + 1 || v >= vertexCount - (CELLS + 1)
    let open = 0
    for (const [edge, used] of uses) {
        if (used === 1 && !(onRim(Math.floor(edge / vertexCount)) && onRim(edge % vertexCount))) {
            open += 1
        }
    }
    return open
}

// Eyes of three kinds: standing on the island, anywhere round it from 3 m to 900 m up, and straight above it.
const rng = createRng(11)
const STANDING: number[][] = []
const AROUND: number[][] = []
const ABOVE: number[][] = []
for (let k = 0; k < 12; k++) {
    const x = (rng.next() - 0.5) * SIZE_M * 0.9
    const z = (rng.next() - 0.5) * SIZE_M * 0.9
    STANDING.push([x, groundHeightM(positions, CELLS, x, z) + 1.7, z])
}
for (let k = 0; k < 12; k++) {
    const x = (rng.next() - 0.5) * SIZE_M * 1.6
    const z = (rng.next() - 0.5) * SIZE_M * 1.6
    AROUND.push([x, 0.5 + 3 * 300 ** rng.next(), z])
}
for (let k = 0; k < 8; k++) {
    ABOVE.push([0.3, CENTER[1]! + 15 * 40 ** (k / 7), 0.2])
}
const EYES = [...STANDING, ...AROUND, ...ABOVE]

// ---------------------------------------------------------------------------------------------------------------
// The question
// ---------------------------------------------------------------------------------------------------------------

/** A sphere and an error laid out for `fits`: the sphere at float 0, the error at float 4. */
const judged = (sphere: readonly number[], errorM: number): Float32Array => new Float32Array([...sphere, errorM])
const at = (x: number, y: number, z: number): Float32Array => new Float32Array([x, y, z])

test('an error of nothing fits from anywhere', () => {
    const exact = judged([0, 0, 0, 2], 0)
    for (const eye of [at(0, 0, 0), at(1, 1, 1), at(0, 2, 0), at(50, 0, 0), at(0, 0, -1e6)]) {
        for (const scale of [1, 905, 1e5]) {
            assert.equal(fits(exact, 4, 0, eye, scale), true)
        }
    }
})

test('an error fits once the nearest point of its sphere is far enough away', () => {
    // 1/128 m of error at a scale of 1024 has to be 8 m away, and the sphere has a radius of 2: 10 m from its center.
    const group = judged([0, 0, 0, 2], 1 / 128)
    assert.equal(fits(group, 4, 0, at(10, 0, 0), 1024), true, 'exactly far enough')
    assert.equal(fits(group, 4, 0, at(9.99, 0, 0), 1024), false)
    assert.equal(fits(group, 4, 0, at(0, 6, 8), 1024), true, 'the distance is in three dimensions')
    assert.equal(fits(group, 4, 0, at(0, 6, 7.99), 1024), false)
    assert.equal(fits(group, 4, 0, at(0, -300, 0), 1024), true)
    // Twice the allowed pixels is half the scale: 4 m away, 6 m from the center.
    assert.equal(fits(group, 4, 0, at(6, 0, 0), 512), true)
    assert.equal(fits(group, 4, 0, at(5.99, 0, 0), 512), false)
    // And the sphere need not be at the origin.
    const elsewhere = judged([100, 20, -30, 2], 1 / 128)
    assert.equal(fits(elsewhere, 4, 0, at(100, 20, -20), 1024), true)
    assert.equal(fits(elsewhere, 4, 0, at(100, 20, -20.01), 1024), false)
})

test('nothing is judged from nearer than the near plane', () => {
    const group = judged([0, 0, 0, 2], 1 / 128)
    // At a scale of 64 this error has to be half a meter away, which is the near plane: it fits with the eye
    // anywhere, the middle of the sphere included.
    assert.equal((1 / 128) * 64, CUT_NEAR_M)
    for (const eye of [at(0, 0, 0), at(1, 0, 0), at(0, 2.2, 0)]) {
        assert.equal(fits(group, 4, 0, eye, 64), true)
    }
    // A little more than that, and an eye inside the sphere never sees it fit: the error may be right at the eye.
    for (const eye of [at(0, 0, 0), at(1, 0, 0), at(0, -1.99, 0), at(1.1, 1.1, 1.1), at(0, 0, 2)]) {
        assert.equal(fits(group, 4, 0, eye, 65), false)
        assert.equal(fits(group, 4, 0, eye, 1e5), false)
    }
})

test("the root's parent error never fits, and a 32-bit float still holds its square", () => {
    const root = judged([0, 5, 0, 80], CUT_NO_PARENT_ERROR_M)
    // A phone, a 4K screen at a quarter of a pixel, and far more than any screen.
    for (const scale of [905, 9264, 1e5]) {
        const m = Math.fround(CUT_NO_PARENT_ERROR_M * Math.fround(scale))
        const reach = Math.fround(m + 80)
        assert.ok(Number.isFinite(m) && Number.isFinite(Math.fround(reach * reach)), `finite at a scale of ${scale}`)
        for (const eye of [at(0, 5, 0), at(0, 100, 0), at(3000, 2000, 0), at(0, 0, 1e6)]) {
            assert.equal(fits(root, 4, 0, eye, scale), false)
        }
    }
    assert.equal(Math.fround(CUT_NO_PARENT_ERROR_M), CUT_NO_PARENT_ERROR_M, 'the sentinel is a 32-bit float exactly')
})

// ---------------------------------------------------------------------------------------------------------------
// The rule and its switches, on clusters made by hand
// ---------------------------------------------------------------------------------------------------------------

/** One cluster's twenty floats. */
function lanes(parts: {
    cull?: readonly number[]
    cone?: readonly number[]
    own?: readonly number[]
    parent?: readonly number[]
    ownErrorM?: number
    parentErrorM?: number
    level?: number
    parentLevel?: number
}): number[] {
    return [
        ...(parts.cull ?? [0, 0, 0, 1]),
        // A cutoff of 1 is a cone that never culls, as the bake writes for normals spread too wide.
        ...(parts.cone ?? [0, 1, 0, 1]),
        ...(parts.own ?? [0, 0, 0, 1]),
        ...(parts.parent ?? [0, 0, 0, 3]),
        parts.ownErrorM ?? 0,
        parts.parentErrorM ?? CUT_NO_PARENT_ERROR_M,
        parts.level ?? 0,
        parts.parentLevel ?? CUT_NO_PARENT_LEVEL,
    ]
}

test('a cluster is in the cut where its own error fits and its parent does not', () => {
    // At a scale of 1024: its own error needs 4 m and a sphere of 1, so 5 m from the center; its parent's needs
    // 16 m and a sphere of 3, so 19 m.
    const one = new Float32Array(
        lanes({ own: [0, 0, 0, 1], parent: [0, 0, 0, 3], ownErrorM: 1 / 256, parentErrorM: 1 / 64 }),
    )
    assert.equal(inCut(one, 0, at(4.9, 0, 0), 1024, true), false, 'too near: a finer cluster is drawn here')
    assert.equal(inCut(one, 0, at(5, 0, 0), 1024, true), true)
    assert.equal(inCut(one, 0, at(0, 0, -18.9), 1024, true), true)
    assert.equal(inCut(one, 0, at(0, 0, -19), 1024, true), false, 'far enough for its parent: a coarser one is drawn')
    // The lanes are where core says they are.
    assert.equal(one[CUT_OWN_ERROR], 1 / 256)
    assert.equal(one[CUT_PARENT_ERROR], 1 / 64)
    assert.equal(one[CUT_OWN_SPHERE + 3], 1)
    assert.equal(one[CUT_PARENT_SPHERE + 3], 3)
})

test('with "Groups switch together" off, a cluster is judged in its own tight sphere', () => {
    // The same cluster, whose own triangles are 10 m from the middle of its group, in a sphere of half a meter:
    // alone it is in the cut from 4.5 m to 16.5 m of that.
    const one = new Float32Array(
        lanes({
            cull: [10, 0, 0, 0.5],
            own: [0, 0, 0, 1],
            parent: [0, 0, 0, 3],
            ownErrorM: 1 / 256,
            parentErrorM: 1 / 64,
        }),
    )
    // Where both spheres give the same answer.
    assert.equal(inCut(one, 0, at(0, 0, 5), 1024, true), true)
    assert.equal(inCut(one, 0, at(0, 0, 5), 1024, false), true)
    // Near its own triangles: the group says draw it, the cluster says it is too coarse.
    assert.equal(inCut(one, 0, at(8, 0, 0), 1024, true), true)
    assert.equal(inCut(one, 0, at(8, 0, 0), 1024, false), false)
    // Beyond the group, far from its own triangles: the cluster would hand over to its parent early.
    assert.equal(inCut(one, 0, at(-10, 0, 0), 1024, true), true)
    assert.equal(inCut(one, 0, at(-10, 0, 0), 1024, false), false)
    // And the other way round: the group has handed over, the cluster has not.
    assert.equal(inCut(one, 0, at(22, 0, 0), 1024, true), false)
    assert.equal(inCut(one, 0, at(22, 0, 0), 1024, false), true)
})

test("a cluster is on a level's surface from the level it was made at until the one that replaced it", () => {
    const two = new Float32Array([...lanes({ level: 2, parentLevel: 4 }), ...lanes({ level: 5 })])
    assert.deepEqual(
        [0, 1, 2, 3, 4, 5].map((level) => onLevel(two, 0, level)),
        [false, false, true, true, false, false],
    )
    // Nothing replaced the root: it is on every level from its own up.
    assert.deepEqual(
        [4, 5, 6, 200].map((level) => onLevel(two, 1, level)),
        [false, true, true, true],
    )
})

test('flat ground faces away only from below', () => {
    const ground = new Float32Array(lanes({ cull: [0, 0, 0, 1], cone: [0, 1, 0, 0] }))
    assert.equal(facesAway(ground, 0, 0, 5, 0), false)
    assert.equal(facesAway(ground, 0, 3, 0.5, 0), false)
    assert.equal(facesAway(ground, 0, 0, -5, 0), true)
    // Just under the plane but inside the sphere: the radius keeps the test conservative.
    assert.equal(facesAway(ground, 0, 0, -0.5, 0), false)
})

/** A box of a frustum, |x|, |y|, |z| <= 5, as six inward planes. */
const BOX = new Float32Array([1, 0, 0, 5, -1, 0, 0, 5, 0, 1, 0, 5, 0, -1, 0, 5, 0, 0, 1, 5, 0, 0, -1, 5])

test('a cluster not chosen is drawn nowhere; a chosen one meets the frustum, then the cone', () => {
    // Four clusters that are all in the cut from the eye (own error 0, no parent), and a fifth that is not.
    const five = new Float32Array([
        ...lanes({ cull: [0, 0, 0, 1], cone: [0, 0, 1, 0.2] }), // in the box, facing the eye
        ...lanes({ cull: [0, 0, -3, 1], cone: [0, 0, -1, 0.2] }), // in the box, turned away
        ...lanes({ cull: [9, 0, 0, 1], cone: [0, 0, 1, 0.2] }), // outside the box
        ...lanes({ cull: [0, 9, -3, 1], cone: [0, 0, -1, 0.2] }), // outside and turned away: the frustum speaks first
        ...lanes({ cull: [0, 0, 0, 1], cone: [0, 0, 1, 0.2], ownErrorM: 1, level: 1 }), // too coarse from here
    ])
    const view: CutView = { planes: BOX, eye: at(0, 0, 4), scale: 905, levelPerPart: true, together: true, level: 0 }
    assert.deepEqual(
        [0, 1, 2, 3, 4].map((c) => clusterVerdict(five, c, view)),
        [DRAWN, FACING_AWAY, OUTSIDE, OUTSIDE, NOT_CHOSEN],
    )
    assert.deepEqual(
        [0, 1, 2, 3].map((c) => cullVerdict(five, c, BOX, view.eye)),
        [DRAWN, FACING_AWAY, OUTSIDE, OUTSIDE],
    )
    // "Level per part" off: chosen by level alone. At level 0 the same four; at level 1 all five are on the surface,
    // because nothing replaced the first four.
    view.levelPerPart = false
    assert.deepEqual(
        [0, 1, 2, 3, 4].map((c) => clusterVerdict(five, c, view)),
        [DRAWN, FACING_AWAY, OUTSIDE, OUTSIDE, NOT_CHOSEN],
    )
    view.level = 1
    assert.equal(clusterVerdict(five, 4, view), DRAWN)
    assert.equal(clusterVerdict(five, 0, view), DRAWN)
})

// ---------------------------------------------------------------------------------------------------------------
// The rule on the island
// ---------------------------------------------------------------------------------------------------------------

test('the cut is one closed surface from any eye, and tears when groups do not switch together', () => {
    const levelsSeen = new Set<number>()
    const counts = noCounts()
    let mixed = 0
    let fewest = Infinity
    let torn = 0
    let openWhenTorn = 0
    let outOfStep = 0
    for (const eye of EYES) {
        for (const allowedPx of ALLOWED_PX) {
            const view = viewFrom(eye, CENTER, PHONE, allowedPx)
            const where = `eye ${eye.map((x) => x.toFixed(2)).join(', ')} at ${allowedPx} px`

            // Together: no open edge, and nobody out of step.
            const cut = cutOf(view)
            assert.equal(openEdges(island, CELLS, Uint32Array.from(cut)), 0, where)
            assert.equal(countClusters(bounds, clusters, count, view, counts).outOfStep, 0, where)
            // Never more than the island itself, and never less than its coarsest cluster.
            assert.ok(sum(cut) <= levels[0]!.triangles && sum(cut) >= levels.at(-1)!.triangles, where)
            const inCutLevels = new Set(cut.map((c) => levelOf(c)))
            mixed += inCutLevels.size >= 3 ? 1 : 0
            fewest = Math.min(fewest, sum(cut))
            for (const level of inCutLevels) {
                levelsSeen.add(level)
            }

            // Apart: wherever the surface is open somebody is out of step, and the count says how many.
            view.together = false
            const apart = cutOf(view)
            const open = openEdges(island, CELLS, Uint32Array.from(apart))
            assert.equal(open, openEdgesSlowly(apart), where)
            countClusters(bounds, clusters, count, view, counts)
            const whole = new Set(cut)
            const alone = new Set(apart)
            assert.equal(counts.outOfStep, all.filter((c) => whole.has(c) !== alone.has(c)).length, where)
            assert.ok(open === 0 || counts.outOfStep > 0, where)
            torn += open > 0 ? 1 : 0
            openWhenTorn += open
            outOfStep += counts.outOfStep
        }
    }
    const cuts = EYES.length * ALLOWED_PX.length
    assert.ok(torn > cuts / 2 && openWhenTorn > 0, `${openWhenTorn} open edges in ${torn} of ${cuts} cuts`)
    assert.ok(outOfStep > cuts, `${outOfStep} clusters out of step in ${cuts} cuts`)
    // And the eyes do their job: every level is in some cut, most cuts join three levels or more, and from far
    // enough away the cut is the root alone.
    assert.equal(levelsSeen.size, levels.length)
    assert.ok(mixed > cuts / 2, `${mixed} of ${cuts} cuts join three levels`)
    assert.equal(fewest, levels.at(-1)!.triangles)
})

test('the count of open edges is right on a cut that is whole, and on one with a cluster taken out', () => {
    const cut = cutOf(viewFrom(STANDING[0]!, CENTER, PHONE, 1))
    assert.equal(openEdgesSlowly(cut), 0)
    // Take out a cluster from the middle of the cut: its outline is open, less any of it that lay on the rim.
    for (const gone of [cut[0]!, cut[cut.length >> 1]!, cut.at(-1)!]) {
        const holed = cut.filter((c) => c !== gone)
        const open = openEdges(island, CELLS, Uint32Array.from(holed))
        assert.ok(open >= 3, `${open} open edges round cluster ${gone}`)
        assert.equal(open, openEdgesSlowly(holed))
    }
    // The same cluster twice is not a hole, and neither is the island's rim: all of level 0 has no open edge.
    assert.equal(openEdges(island, CELLS, Uint32Array.from(all.filter((c) => onLevel(bounds, c, 0)))), 0)
    assert.equal(openEdges(island, CELLS, new Uint32Array(0)), 0)
})

test('every whole level is a closed surface, and "Level per part" off draws exactly that level', () => {
    const counts = noCounts()
    for (const level of levels.keys()) {
        const surface = all.filter((c) => onLevel(bounds, c, level))
        assert.equal(openEdges(island, CELLS, Uint32Array.from(surface)), 0, `level ${level}`)
        assert.ok(sum(surface) >= levels[level]!.triangles, `level ${level}`)

        for (const eye of [STANDING[3]!, AROUND[5]!, ABOVE[2]!]) {
            const view = viewFrom(eye, CENTER, DESKTOP, 1)
            view.level = level
            // What one level draws, counted here with the two culling tests written out.
            const drawn = surface.filter((c) => {
                const sphere = bounds.subarray(c * CUT_BOUNDS_STRIDE, c * CUT_BOUNDS_STRIDE + 4)
                const inside = sphereInFrustum(view.planes, sphere[0]!, sphere[1]!, sphere[2]!, sphere[3]!)
                return inside && !facesAway(bounds, c, eye[0]!, eye[1]!, eye[2]!)
            })
            // With the switch on it is the number beside the headline, and the headline is the cut's.
            countClusters(bounds, clusters, count, view, counts)
            assert.equal(counts.oneLevelTriangles, sum(drawn), `level ${level}`)
            const cutTriangles = counts.triangles
            // With the switch off it is the headline.
            view.levelPerPart = false
            countClusters(bounds, clusters, count, view, counts)
            assert.equal(counts.triangles, sum(drawn), `level ${level}`)
            assert.equal(counts.oneLevelTriangles, sum(drawn), `level ${level}`)
            assert.equal(counts.drawn, drawn.length)
            assert.equal(counts.drawn + counts.outside + counts.facingAway, surface.length)
            assert.equal(counts.levels, new Set(drawn.map((c) => levelOf(c))).size)
            // No sphere is asked anything, so nobody can be out of step, whatever the second switch says.
            view.together = false
            assert.equal(countClusters(bounds, clusters, count, view, counts).outOfStep, 0)
            assert.equal(counts.triangles, sum(drawn))
            view.levelPerPart = true
            view.together = true
            assert.equal(countClusters(bounds, clusters, count, view, counts).triangles, cutTriangles)
        }
    }
})

test('the pass over every cluster counts what the verdicts say, one cluster at a time', () => {
    const counts = noCounts()
    for (const eye of EYES) {
        for (const together of [true, false]) {
            const view = viewFrom(eye, CENTER, PHONE, 2)
            view.together = together
            const verdicts = all.map((c) => clusterVerdict(bounds, c, view))
            const drawn = all.filter((c) => verdicts[c] === DRAWN)
            countClusters(bounds, clusters, count, view, counts)
            assert.equal(counts.drawn, drawn.length)
            assert.equal(counts.outside, verdicts.filter((verdict) => verdict === OUTSIDE).length)
            assert.equal(counts.facingAway, verdicts.filter((verdict) => verdict === FACING_AWAY).length)
            assert.equal(counts.triangles, sum(drawn))
            assert.equal(counts.levels, new Set(drawn.map((c) => levelOf(c))).size)
            // The three lists together are the cut, and nothing else is.
            assert.equal(counts.drawn + counts.outside + counts.facingAway, cutOf(view).length)
        }
    }
    // Clusters are stored level by level, which is what lets the pass count levels without a table.
    assert.ok(all.every((c) => c === 0 || levelOf(c) >= levelOf(c - 1)))
})

/** The question of `fits` in plain 64-bit arithmetic, with nothing rounded on the way. */
function fits64(table: Float32Array, error: number, sphere: number, eye: Float32Array, scale: number): boolean {
    const m = table[error]! * scale
    const squared =
        (table[sphere]! - eye[0]!) ** 2 + (table[sphere + 1]! - eye[1]!) ** 2 + (table[sphere + 2]! - eye[2]!) ** 2
    return m <= CUT_NEAR_M || (m + table[sphere + 3]!) ** 2 <= squared
}

test('the rule in 32-bit arithmetic chooses the clusters the same rule chooses in 64-bit', () => {
    let asked = 0
    let differ = 0
    for (const eye of EYES) {
        for (const allowedPx of ALLOWED_PX) {
            const view = viewFrom(eye, CENTER, PHONE, allowedPx)
            // Both rules start from the same 32-bit eye and scale, as a shader would: only the arithmetic differs.
            const scale = Math.fround(view.scale)
            for (const c of all) {
                const lane = c * CUT_BOUNDS_STRIDE
                const want =
                    fits64(bounds, lane + CUT_OWN_ERROR, lane + CUT_OWN_SPHERE, view.eye, scale) &&
                    !fits64(bounds, lane + CUT_PARENT_ERROR, lane + CUT_PARENT_SPHERE, view.eye, scale)
                differ += want === inCut(bounds, c, view.eye, view.scale, true) ? 0 : 1
                asked += 1
            }
        }
    }
    assert.equal(differ, 0, `${differ} of ${asked} answers differ`)
})

test('and where the two would differ, the answer is the 32-bit one: each step is rounded as a shader rounds it', () => {
    // The island never comes close to these numbers; they are chosen so that a rounding decides the answer.
    // The add: 2^24 + 1 is not a 32-bit float and rounds to 2^24, so an eye 2^24 m away is exactly far enough.
    const summed = judged([0, 0, 0, 1], 1)
    assert.equal(fits(summed, 4, 0, at(2 ** 24, 0, 0), 2 ** 24), true)
    assert.equal(fits64(summed, 4, 0, at(2 ** 24, 0, 0), 2 ** 24), false)
    // The multiply: 4097 * 4097 is 2^24 + 8193, which rounds down to 2^24 + 8192.
    const multiplied = judged([0, 0, 0, 0], 4097)
    assert.equal(fits(multiplied, 4, 0, at(0, 2 ** 24 + 8192, 0), 4097), true)
    assert.equal(fits64(multiplied, 4, 0, at(0, 2 ** 24 + 8192, 0), 4097), false)
    // The scale: handed over as a double, it is rounded to the uniform a shader would read before anything else.
    // 2^24 + 1 rounds to 2^24, and three times that is exactly the eye's distance. Three times the scale as it was
    // handed over is 3 more, which is not a float and rounds up to 4 more: too far by one float.
    const scaled = judged([0, 0, 0, 0], 3)
    assert.equal(fits(scaled, 4, 0, at(0, 0, 3 * 2 ** 24), 2 ** 24 + 1), true)
    assert.equal(fits64(scaled, 4, 0, at(0, 0, 3 * 2 ** 24), 2 ** 24 + 1), false)
    assert.notEqual(Math.fround(3 * (2 ** 24 + 1)), 3 * Math.fround(2 ** 24 + 1), 'the rounding is what decides')
})

test('the three differences and their squares are each rounded, and summed x, y, z, as the shader does', () => {
    // First each difference. From 1 to -24,000,000 is 24,000,001, which is not a float (they are 2 apart there)
    // and rounds to 24,000,000. An error that has to be 24,000,002 m away is then too near, by one float. Against
    // the difference as 64 bits hold it, the two squares round to the same float and it would fit.
    assert.equal(Math.fround(24_000_002 ** 2), Math.fround(24_000_001 ** 2))
    for (let axis = 0; axis < 3; axis++) {
        const center = [0, 0, 0, 0]
        const from = at(0, 0, 0)
        center[axis] = 1
        from[axis] = -24_000_000
        assert.equal(fits(judged(center, 24_000_002), 4, 0, from, 1), false, `along axis ${axis}`)
    }

    // Floats near 6000 squared, 36,000,000, are 4 apart, and 1.25 squared is 1.5625: under half a step. Added to
    // the first square one at a time, as the shader adds them, each is lost. Added to each other first, or all
    // three summed before any rounding, they are 3.125 and carry the sum a step up, to 36,000,004.
    const eye = at(6000, 1.25, 1.25)
    // The reach is one float past 6000, and its square rounds to that very step: the nearest point of the sphere
    // is too near for the shader's sum, and near enough for a sum made any other way.
    const reach = 6000 + 2 ** -11
    const sphere = judged([0, 0, 0, 2 ** -11], 6000)
    assert.equal(Math.fround(reach), reach)
    assert.equal(Math.fround(reach * reach), 36_000_004)
    assert.equal(Math.fround(6000 ** 2 + 1.25 ** 2 + 1.25 ** 2), 36_000_004)
    assert.equal(Math.fround(Math.fround(1.25 ** 2 + 1.25 ** 2) + 6000 ** 2), 36_000_004)
    assert.equal(fits(sphere, 4, 0, eye, 1), false)
    // The same numbers with the long difference along z: now the two small squares are added to each other first,
    // and the sum does carry.
    assert.equal(fits(sphere, 4, 0, at(1.25, 1.25, 6000), 1), true)

    // And each square is rounded before it is added. 4099 squared is 16,801,801, half way between two floats, and
    // rounds to 16,801,800. With 625 squared that is 17,192,425, half way again, and rounds to 17,192,424. The
    // two squares summed before any rounding are 17,192,426, a float as it stands, and a reach of 4146.375 has a
    // square that rounds to it: too near for the shader's sum, by one float. Whichever axis the 4099 is along.
    assert.equal(Math.fround(4099 ** 2), 16_801_800)
    assert.equal(Math.fround(4099 ** 2 + 625 ** 2), 17_192_426)
    assert.equal(Math.fround(4146.375 ** 2), 17_192_426)
    const tooNear = judged([0, 0, 0, 0], 4146.375)
    for (const eyeAt of [at(4099, 625, 0), at(625, 4099, 0), at(0, 625, 4099)]) {
        assert.equal(fits(tooNear, 4, 0, eyeAt, 1), false, `eye at ${eyeAt.join(', ')}`)
    }
})

// ---------------------------------------------------------------------------------------------------------------
// Near and far: the cut against one level
// ---------------------------------------------------------------------------------------------------------------

test('from the ground the cut draws less than half of what one level does; from high above it can draw more', () => {
    const counts = noCounts()
    // Near and far in one view: on the shore at eye height, looking across the island. The nearest ground is under
    // two meters away, so one level for the whole island has to be level 0, and the far shore pays for it. This
    // island is 29 m across, a fifth of the baked one, and spans three or four levels where that one spans six:
    // the ratio here is about 3, and from the brief's hill on the baked island it is about 5.
    for (let k = 0; k < 24; k++) {
        const angle = (k / 24) * Math.PI * 2
        const x = Math.sin(angle) * SIZE_M * 0.45
        const z = Math.cos(angle) * SIZE_M * 0.45
        const eye = [x, groundHeightM(positions, CELLS, x, z) + 1.7, z]
        const view = viewFrom(eye, [-x, eye[1]!, -z], DESKTOP, 8)
        countClusters(bounds, clusters, count, view, counts)
        assert.equal(view.level, 0)
        assert.ok(counts.levels >= 3, `${counts.levels} levels drawn`)
        assert.ok(
            counts.oneLevelTriangles > counts.triangles * 2,
            `${counts.triangles} against ${counts.oneLevelTriangles}`,
        )
    }
    // Everything at one distance: straight above. Now one level is the right answer, and the cut is not that
    // level: it draws MORE. The rule judges a group from the nearest point of its sphere, and a group's sphere
    // is several times the size of the ground it holds and reaches up towards the eye, where `pickOneLevel`
    // measures to the ground itself. Neither count is a bound on the other; which is lower depends on the view.
    let more = 0
    let most = 0
    for (const eye of ABOVE) {
        const view = viewFrom(eye, CENTER, PHONE, 8)
        countClusters(bounds, clusters, count, view, counts)
        more += counts.triangles > counts.oneLevelTriangles ? 1 : 0
        most = Math.max(most, counts.triangles / counts.oneLevelTriangles)
    }
    assert.ok(more >= 4, `the cut draws more than one level from ${more} of ${ABOVE.length} heights`)
    assert.ok(most > 3 && most < 5, `at worst ${most.toFixed(2)} times as much`)
})

// ---------------------------------------------------------------------------------------------------------------
// One level for the whole mesh
// ---------------------------------------------------------------------------------------------------------------

test('nearer ground picks a finer level, and standing on the ground picks level 0', () => {
    const perRadian = pixelsPerRadian(844, FOV_RAD)
    let last = levels.length
    for (const nearestM of [5000, 1200, 300, 80, 20, 5, 1.7, 0.5, 0]) {
        const level = pickOneLevel(levelErrorsM, perRadian, nearestM, 1, 0, 0)
        assert.ok(level <= last, `${nearestM} m picks level ${level} after ${last}`)
        last = level
    }
    assert.equal(pickOneLevel(levelErrorsM, perRadian, 5000, 1, 0, 0), levels.length - 1)
    assert.equal(pickOneLevel(levelErrorsM, perRadian, 1.7, 1, 0, 0), 0)
    assert.equal(levelErrorsM[0], 0, 'level 0 is the island itself')
    // Nothing is judged from nearer than the near plane: an eye in the ground is an eye half a meter from it.
    for (const allowedPx of [1, 8, 64]) {
        assert.equal(
            pickOneLevel(levelErrorsM, perRadian, 0, allowedPx, 0, 0),
            pickOneLevel(levelErrorsM, perRadian, CUT_NEAR_M, allowedPx, 0, 0),
        )
    }
})

test('the level is picked as E2.6 picks one, hysteresis and all, from any table of errors', () => {
    // 1 cm of error is a pixel at 10 m when a radian is 1000 pixels, and 4 cm at 40 m.
    const chain = new Float32Array([0, 0.01, 0.04])
    const pick = (nearestM: number, hysteresis = 0, current = 0): number =>
        pickOneLevel(chain, 1000, nearestM, 1, hysteresis, current)
    assert.deepEqual(
        [3, 9, 11, 39, 41, 4000].map((nearestM) => pick(nearestM)),
        [0, 0, 1, 1, 2, 2],
    )
    // Twice the allowance, half the distance.
    assert.equal(pickOneLevel(chain, 1000, 5.5, 2, 0, 0), 1)
    // Stepping down in detail needs room to spare: level 1 is adopted at 12.5 m, not at 10 m.
    assert.equal(pick(11, HYSTERESIS, 0), 0)
    assert.equal(pick(13, HYSTERESIS, 0), 1)
    // What is drawn now stays while it fits, and more detail is given the moment it is needed.
    assert.equal(pick(11, HYSTERESIS, 1), 1)
    assert.equal(pick(11, HYSTERESIS, 2), 1)
    assert.equal(pick(9, HYSTERESIS, 2), 0)
})

// ---------------------------------------------------------------------------------------------------------------
// The ground (ground.ts)
// ---------------------------------------------------------------------------------------------------------------

/** The distance to the nearest vertex, by looking at every one. */
function nearestVertexM(eye: readonly number[]): number {
    let best = Infinity
    for (let v = 0; v < positions.length; v += 3) {
        best = Math.min(
            best,
            (positions[v]! - eye[0]!) ** 2 + (positions[v + 1]! - eye[1]!) ** 2 + (positions[v + 2]! - eye[2]!) ** 2,
        )
    }
    return Math.sqrt(best)
}

test('the nearest ground is the nearest vertex, or within a bump of it, from above, beside and far away', () => {
    const eyeRng = createRng(3)
    const half = SIZE_M / 2
    const kinds: [string, () => number[]][] = [
        [
            'above',
            () => {
                const x = (eyeRng.next() - 0.5) * SIZE_M
                const z = (eyeRng.next() - 0.5) * SIZE_M
                return [x, groundHeightM(positions, CELLS, x, z) + 0.3 * 200 ** eyeRng.next(), z]
            },
        ],
        // Off the island's edge, level with it or a little above: the nearest ground is on the rim.
        ['beside', () => [half + 0.5 + eyeRng.next() * 20, eyeRng.next() * 6, (eyeRng.next() - 0.5) * SIZE_M * 1.5]],
        ['far', () => [(eyeRng.next() - 0.5) * 4000, 100 + eyeRng.next() * 1500, (eyeRng.next() - 0.5) * 4000]],
    ]
    for (const [kind, make] of kinds) {
        let exact = 0
        let worstM = 0
        for (let k = 0; k < 200; k++) {
            const eye = make()
            const got = nearestGroundM(positions, CELLS, eye)
            const want = nearestVertexM(eye)
            assert.ok(got >= want - 1e-9, `${kind}: ${got} is nearer than any vertex (${want})`)
            exact += got <= want + 1e-9 ? 1 : 0
            worstM = Math.max(worstM, got - want)
        }
        assert.ok(exact >= 190, `${kind}: the nearest vertex itself from ${exact} of 200 eyes`)
        assert.ok(worstM < 0.2, `${kind}: over by ${worstM.toFixed(3)} m at worst`)
    }
    // Standing on a vertex, a little above it.
    const v = (40 * (CELLS + 1) + 7) * 3
    const eye = [positions[v]!, positions[v + 1]! + 0.25, positions[v + 2]!]
    assert.ok(Math.abs(nearestGroundM(positions, CELLS, eye) - 0.25) < 1e-6)
})

test('the ground height is the vertex height at a vertex, blended inside a cell and held beyond the shore', () => {
    const row = CELLS + 1
    const height = (i: number, j: number): number => positions[(j * row + i) * 3 + 1]!
    const xOf = (i: number): number => (i - CELLS / 2) * ISLAND_CELL_M
    for (const [i, j] of [
        [0, 0],
        [CELLS, 0],
        [0, CELLS],
        [CELLS, CELLS],
        [17, 60],
        [48, 48],
        [95, 1],
    ] as const) {
        assert.ok(Math.abs(groundHeightM(positions, CELLS, xOf(i), xOf(j)) - height(i, j)) < 1e-5, `vertex ${i}, ${j}`)
    }
    for (const [i, j] of [
        [0, 0],
        [30, 71],
        [95, 95],
    ] as const) {
        const middle = (height(i, j) + height(i + 1, j) + height(i, j + 1) + height(i + 1, j + 1)) / 4
        assert.ok(Math.abs(groundHeightM(positions, CELLS, xOf(i + 0.5), xOf(j + 0.5)) - middle) < 1e-5)
        const alongX = (height(i, j) + height(i + 1, j)) / 2
        assert.ok(Math.abs(groundHeightM(positions, CELLS, xOf(i + 0.5), xOf(j)) - alongX) < 1e-5)
        const quarter = height(i, j) * 0.75 + height(i, j + 1) * 0.25
        assert.ok(Math.abs(groundHeightM(positions, CELLS, xOf(i), xOf(j + 0.25)) - quarter) < 1e-5)
    }
    // Beyond the shore: the height of the nearest point of the rim.
    assert.ok(Math.abs(groundHeightM(positions, CELLS, -500, xOf(20)) - height(0, 20)) < 1e-5)
    assert.ok(Math.abs(groundHeightM(positions, CELLS, xOf(33), 500) - height(33, CELLS)) < 1e-5)
    assert.ok(Math.abs(groundHeightM(positions, CELLS, 500, 500) - height(CELLS, CELLS)) < 1e-5)
})
