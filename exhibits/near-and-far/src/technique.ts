/**
 * E2.8 Near and Far: one mesh drawn at many levels of detail at once.
 *
 * E2.6 picks one level for a whole object. Stand on an island that is one mesh and that is a poor bargain: the
 * ground at your feet needs every triangle, so the far shore gets every triangle too. Here each part of the mesh
 * picks its own level, and the parts still meet without a seam.
 *
 * The bake (tools/bake/src/cluster-hierarchy.ts) cuts the island into clusters, as E2.7 does, and then makes
 * coarser clusters out of those, level upon level: take a group of about eight neighbors, simplify it to half its
 * triangles without touching its border, cut the result into clusters again. Every cluster carries two records:
 *
 *   its own:      the error of the group it was made from, and that group's bounding sphere
 *   its parent's: the error of the group that consumed it, and that group's sphere
 *
 * An error is a distance in meters: no point of the island as it was modeled, at a vertex or between vertices, is
 * further than that from the simplified surface. The bake measures it. The rule is asked of every cluster by
 * itself, with no tree to walk:
 *
 *   draw a cluster when its own error is small enough from here, and its parent's is not
 *
 * Why that leaves no crack. The clusters a group made all carry the group's numbers as their own, and the clusters
 * it consumed carry the very same numbers as their parent's. So "is this group's error small enough?" is one
 * question with one answer for all of them: yes draws the coarse side, no draws the fine side, never both and
 * never some of each. And the group's border did not move when it was simplified, so either side fits whatever
 * its neighbors chose.
 *
 * This file is the rule on the CPU, one cluster at a time, to be read and to check the GPU against. The GPU runs
 * the same arithmetic in a compute pass, one thread per cluster.
 *
 * A note on `!`: TypeScript cannot prove that a typed-array index is in range, so reads are marked with `!`. It
 * means "this index exists" and costs nothing at run time.
 */
import {
    CUT_BOUNDS_STRIDE,
    CUT_CLUSTER_STRIDE,
    CUT_CLUSTER_TRIANGLES,
    CUT_CLUSTER_TRIANGLE_OFFSET,
    CUT_CLUSTER_VERTEX_OFFSET,
    CUT_CONE,
    CUT_CULL_SPHERE,
    CUT_LEVEL,
    CUT_NEAR_M,
    CUT_OWN_ERROR,
    CUT_OWN_SPHERE,
    CUT_PARENT_ERROR,
    CUT_PARENT_LEVEL,
    CUT_PARENT_SPHERE,
    pickLevel,
    sphereInFrustum,
} from '@cutaway/core'
import type { CutIsland } from '@cutaway/core'

// ---------------------------------------------------------------------------------------------------------------
// The question: is this error small enough from here?
// ---------------------------------------------------------------------------------------------------------------

/** Round to a 32-bit float. `fits` does it after every operation, so the CPU and the GPU agree bit for bit. */
const f32 = Math.fround

/**
 * Is an error, somewhere inside a sphere, within the allowed pixels as the eye sees it?
 *
 * `bounds[error]` is the error in meters and `bounds[sphere ..]` the sphere, as x, y, z and radius. `eye` is the
 * camera's position, and `scale` is `pixelsPerRadian / allowedPx`: one number, worked out once for the frame.
 *
 * A length e seen from a distance d covers e / d radians, so e / d * pixelsPerRadian pixels. That is within the
 * allowance when d is at least m = e * scale: m is how far away this error has to be. Two things then settle it.
 *
 *   The error could be anywhere in the sphere, and it looks largest where it is nearest: at the sphere's nearest
 *   point, which is |center - eye| - radius away. It fits when that is at least m, or |center - eye| >= m + radius.
 *   Both sides are squared, so there is no square root for two machines to round differently.
 *
 *   Nothing nearer than the camera's near plane is drawn, so no error is ever seen from nearer than `CUT_NEAR_M`.
 *   An error with m no more than that fits from anywhere, even with the eye inside the sphere. Level 0, whose
 *   error is nothing, always fits by this clause; without it an eye inside a sphere would find nothing there to
 *   draw at all.
 */
export function fits(bounds: Float32Array, error: number, sphere: number, eye: Float32Array, scale: number): boolean {
    // The shader's arithmetic, step for step: one multiply, one add, one square, and three differences squared
    // and summed x, then y, then z. Its `scale` is a 32-bit uniform, so that is rounded first.
    const m = f32(bounds[error]! * f32(scale))
    if (m <= CUT_NEAR_M) {
        return true
    }
    const reach = f32(m + bounds[sphere + 3]!)
    const dx = f32(bounds[sphere]! - eye[0]!)
    const dy = f32(bounds[sphere + 1]! - eye[1]!)
    const dz = f32(bounds[sphere + 2]! - eye[2]!)
    return f32(reach * reach) <= f32(f32(f32(dx * dx) + f32(dy * dy)) + f32(dz * dz))
}

// ---------------------------------------------------------------------------------------------------------------
// The rule, and the two switches that break it
// ---------------------------------------------------------------------------------------------------------------

/**
 * The rule for one cluster: drawn at its own level when its own error fits and its parent's does not. The same
 * question twice, of two errors and two spheres.
 *
 * `together` is the exhibit's "Groups switch together". On, each error is judged in its group's sphere, which
 * every cluster of the group shares: one answer for the group. Off, the break: both are judged in the tight sphere
 * round the cluster's own triangles. That is a better estimate of where the cluster is, and it tears the surface,
 * because neighbors in one group now measure from different places and answer differently.
 */
export function inCut(bounds: Float32Array, c: number, eye: Float32Array, scale: number, together: boolean): boolean {
    const at = c * CUT_BOUNDS_STRIDE
    const ownSphere = together ? CUT_OWN_SPHERE : CUT_CULL_SPHERE
    const parentSphere = together ? CUT_PARENT_SPHERE : CUT_CULL_SPHERE
    return (
        fits(bounds, at + CUT_OWN_ERROR, at + ownSphere, eye, scale) &&
        !fits(bounds, at + CUT_PARENT_ERROR, at + parentSphere, eye, scale)
    )
}

/**
 * "Level per part" off, the first break-it: one level for the whole mesh, as E2.6 draws one object. A cluster is
 * part of level L's surface from the level it was made at until the level that replaced it.
 */
export function onLevel(bounds: Float32Array, c: number, level: number): boolean {
    const at = c * CUT_BOUNDS_STRIDE
    return bounds[at + CUT_LEVEL]! <= level && level < bounds[at + CUT_PARENT_LEVEL]!
}

/** E2.6's hysteresis: a coarser level is adopted only once its error is under 80% of what is allowed. */
export const HYSTERESIS = 0.2

/**
 * Which one level, then? E2.6's rule (core's `pickLevel`), for a mesh that has to be judged from its nearest
 * point: the simplest level whose error, seen from `nearestM` away, is within the allowed pixels. `errorsM` holds
 * one error per level, level 0 first and rising. `current` is the level drawn now, which the hysteresis needs.
 *
 * It serves two tables: the hierarchy's own levels, for the switch, and a plain LOD chain of the island simplified
 * in one piece, for the number the exhibit keeps beside the headline.
 */
export function pickOneLevel(
    errorsM: Float32Array,
    pixelsPerRadian: number,
    nearestM: number,
    allowedPx: number,
    hysteresis: number,
    current: number,
): number {
    // The same floor as in `fits`: nothing is seen from nearer than the near plane.
    const sizeFactor = pixelsPerRadian / Math.max(nearestM, CUT_NEAR_M)
    return pickLevel(errorsM, 0, errorsM.length, sizeFactor, allowedPx, hysteresis, current)
}

// ---------------------------------------------------------------------------------------------------------------
// One cluster's verdict
// ---------------------------------------------------------------------------------------------------------------

/** The verdicts. The first three are also the GPU's three lists, in order; a cluster not chosen is in none. */
export const DRAWN = 0
export const OUTSIDE = 1
export const FACING_AWAY = 2
export const NOT_CHOSEN = 3

/**
 * E2.7's cone test, on the cluster's own tight sphere and its cone of normals: every triangle faces away when the
 * direction from the eye to the cluster is inside the cone by more than the sphere's radius.
 *
 *   dot(center - eye, axis) >= cutoff * |center - eye| + radius
 */
export function facesAway(bounds: Float32Array, c: number, eyeX: number, eyeY: number, eyeZ: number): boolean {
    const sphere = c * CUT_BOUNDS_STRIDE + CUT_CULL_SPHERE
    const cone = c * CUT_BOUNDS_STRIDE + CUT_CONE
    const dx = bounds[sphere]! - eyeX
    const dy = bounds[sphere + 1]! - eyeY
    const dz = bounds[sphere + 2]! - eyeZ
    const along = dx * bounds[cone]! + dy * bounds[cone + 1]! + dz * bounds[cone + 2]!
    return along >= bounds[cone + 3]! * Math.hypot(dx, dy, dz) + bounds[sphere + 3]!
}

/**
 * E2.7's two tests, which are always on here: `OUTSIDE` the frustum, `FACING_AWAY`, or `DRAWN`. Frustum first.
 * They use the tight sphere, never the group's: a group's sphere is several times the size of its clusters.
 */
export function cullVerdict(bounds: Float32Array, c: number, planes: Float32Array, eye: Float32Array): number {
    const at = c * CUT_BOUNDS_STRIDE + CUT_CULL_SPHERE
    if (!sphereInFrustum(planes, bounds[at]!, bounds[at + 1]!, bounds[at + 2]!, bounds[at + 3]!)) {
        return OUTSIDE
    }
    return facesAway(bounds, c, eye[0]!, eye[1]!, eye[2]!) ? FACING_AWAY : DRAWN
}

/** What a frame asks the rule with. A caller keeps one of these and rewrites it, so nothing is allocated. */
export interface CutView {
    /** The six planes of the camera that chooses, from core's `extractPlanes`. */
    planes: Float32Array
    /** That camera's position: x, y, z. In 32 bits, as the shader's uniform is. */
    eye: Float32Array
    /** `pixelsPerRadian / allowedPx`: how many meters away a meter of error has to be. */
    scale: number
    /** "Level per part". Off: the whole mesh at `level`. */
    levelPerPart: boolean
    /** "Groups switch together". Off: each cluster is judged in its own tight sphere. */
    together: boolean
    /** The one level for the whole mesh, from `pickOneLevel`. Kept up to date whatever the switches say. */
    level: number
}

/**
 * One cluster's verdict. First, is it chosen at all: by the rule, or with "Level per part" off by its level. A
 * cluster not chosen is drawn nowhere, not even as a ghost: another level covers its ground. Then E2.7's tests.
 */
export function clusterVerdict(bounds: Float32Array, c: number, view: CutView): number {
    const chosen = view.levelPerPart
        ? inCut(bounds, c, view.eye, view.scale, view.together)
        : onLevel(bounds, c, view.level)
    return chosen ? cullVerdict(bounds, c, view.planes, view.eye) : NOT_CHOSEN
}

// ---------------------------------------------------------------------------------------------------------------
// Every cluster
// ---------------------------------------------------------------------------------------------------------------

/** What a pass over every cluster found. */
export interface CutCounts {
    drawn: number
    outside: number
    facingAway: number
    /** Real triangles in the drawn clusters, padding not counted: the headline. */
    triangles: number
    /** How many different levels the drawn clusters come from. */
    levels: number
    /**
     * What "Level per part" off would draw from this camera: triangles of the clusters on `view.level`'s surface
     * that pass E2.7's two tests. Counted whichever way the switch is, so the comparison is always on screen.
     */
    oneLevelTriangles: number
    /**
     * Clusters the tight spheres put on the other side of the cut from where their group's sphere puts them. 0
     * while groups switch together, and 0 with one level for the whole mesh, where no sphere is asked anything.
     */
    outOfStep: number
}

/** Ask every cluster; returns the counts into `out`, so a per-frame caller allocates nothing. */
export function countClusters(
    bounds: Float32Array,
    clusters: Uint32Array,
    count: number,
    view: CutView,
    out: CutCounts,
): CutCounts {
    out.drawn = 0
    out.outside = 0
    out.facingAway = 0
    out.triangles = 0
    out.levels = 0
    out.oneLevelTriangles = 0
    out.outOfStep = 0
    let lastLevel = -1
    for (let c = 0; c < count; c++) {
        const triangles = clusters[c * CUT_CLUSTER_STRIDE + CUT_CLUSTER_TRIANGLES]!
        const verdict = clusterVerdict(bounds, c, view)
        if (verdict === DRAWN) {
            out.drawn += 1
            out.triangles += triangles
            // Clusters are stored level by level, so a level that differs from the last one drawn is a new one.
            const level = bounds[c * CUT_BOUNDS_STRIDE + CUT_LEVEL]!
            if (level !== lastLevel) {
                out.levels += 1
                lastLevel = level
            }
        } else if (verdict === OUTSIDE) {
            out.outside += 1
        } else if (verdict === FACING_AWAY) {
            out.facingAway += 1
        }
        if (onLevel(bounds, c, view.level) && cullVerdict(bounds, c, view.planes, view.eye) === DRAWN) {
            out.oneLevelTriangles += triangles
        }
        if (view.levelPerPart && !view.together) {
            const asGroup = inCut(bounds, c, view.eye, view.scale, true)
            const alone = inCut(bounds, c, view.eye, view.scale, false)
            out.outOfStep += asGroup === alone ? 0 : 1
        }
    }
    return out
}

// ---------------------------------------------------------------------------------------------------------------
// The ground. The island is a square grid of heights: `side` cells along each edge, vertex (i, j) at index
// j * (side + 1) + i, y up, centered on the origin.
// ---------------------------------------------------------------------------------------------------------------

/** The coarse pass of `nearestGroundM` looks at every fourth vertex each way. */
const COARSE = 4
/** Its fine pass looks at every vertex this many cells either side of the best coarse one. */
const FINE = 16

/**
 * How far the eye is from the nearest ground: what `pickOneLevel` judges the whole island from. Two passes and no
 * allocation: every fourth vertex each way, then every vertex round the best of those.
 *
 * How good the answer is. It is the distance to a vertex, so it is never under the distance to the nearest one. It
 * is over when the coarse pass steps across the bump that is really nearest and settles somewhere else. On the
 * baked island, from 24,000 eyes, that was 4 eyes in 1,000, by 12 cm at worst, 1% of the distance; it cannot be
 * by more than a vertex is from the coarse vertex nearest it, 1.3 m there. The nearest vertex is itself further
 * than the nearest point of a triangle, by under cell² / (4 × distance) on level ground: 1.3 cm from 1.7 m above
 * 0.3 m cells, and less from higher up.
 */
export function nearestGroundM(positions: Float32Array, side: number, eye: ArrayLike<number>): number {
    const row = side + 1
    const eyeX = eye[0]!
    const eyeY = eye[1]!
    const eyeZ = eye[2]!
    let best = Infinity
    let bestI = 0
    let bestJ = 0
    for (let j = 0; j <= side; j += COARSE) {
        for (let i = 0; i <= side; i += COARSE) {
            const at = (j * row + i) * 3
            const squared =
                (positions[at]! - eyeX) ** 2 + (positions[at + 1]! - eyeY) ** 2 + (positions[at + 2]! - eyeZ) ** 2
            if (squared < best) {
                best = squared
                bestI = i
                bestJ = j
            }
        }
    }
    const lastI = Math.min(side, bestI + FINE)
    const lastJ = Math.min(side, bestJ + FINE)
    for (let j = Math.max(0, bestJ - FINE); j <= lastJ; j++) {
        for (let i = Math.max(0, bestI - FINE); i <= lastI; i++) {
            const at = (j * row + i) * 3
            const squared =
                (positions[at]! - eyeX) ** 2 + (positions[at + 1]! - eyeY) ** 2 + (positions[at + 2]! - eyeZ) ** 2
            best = Math.min(best, squared)
        }
    }
    return Math.sqrt(best)
}

/**
 * The ground's height under a point, for a camera that must stay above it: the four heights of the cell the point
 * is over, blended by where it is in the cell. A point beyond the shore gets the height of the nearest shore. The
 * blend is not quite the triangles, which fold along each cell's diagonal: on the baked island it is within 5 cm.
 */
export function groundHeightM(positions: Float32Array, side: number, x: number, z: number): number {
    const row = side + 1
    // Vertex (0, 0) is the corner with the least x and z, and vertex (side, 0) is the far end of its row.
    const cellM = (positions[side * 3]! - positions[0]!) / side
    const u = Math.min(side, Math.max(0, (x - positions[0]!) / cellM))
    const v = Math.min(side, Math.max(0, (z - positions[2]!) / cellM))
    const i = Math.min(side - 1, Math.floor(u))
    const j = Math.min(side - 1, Math.floor(v))
    const s = u - i
    const t = v - j
    const at = (j * row + i) * 3 + 1 // the y of vertex (i, j)
    const near = positions[at]! * (1 - s) + positions[at + 3]! * s
    const far = positions[at + row * 3]! * (1 - s) + positions[at + row * 3 + 3]! * s
    return near * (1 - t) + far * t
}

// ---------------------------------------------------------------------------------------------------------------
// The proof: is what was chosen one surface?
// ---------------------------------------------------------------------------------------------------------------

/**
 * How many edges of a set of clusters have a triangle on one side only, the island's rim not counted. 0 means the
 * clusters make one closed surface; an open edge is the lip of a hole, or of a patch drawn at two levels at once.
 * `cut` lists the clusters, in any order: every cluster that was chosen, drawn or culled.
 *
 * No level ever makes a vertex, so an edge is known by the two vertices it joins, whatever levels the triangles
 * on either side of it come from. Each edge gets a slot in a table, found by hashing those two numbers, and the
 * slot counts the triangles that use it.
 *
 * This is for a self-check and for when a switch changes, not for every frame: it allocates the table.
 */
export function openEdges(island: CutIsland, side: number, cut: Uint32Array): number {
    const { clusters, vertices, triangleWords } = island
    let triangles = 0
    for (const cluster of cut) {
        triangles += clusters[cluster * CUT_CLUSTER_STRIDE + CUT_CLUSTER_TRIANGLES]!
    }
    // Three edges a triangle at most, and a table that is never more than three quarters full.
    let slots = 1024
    while (slots < triangles * 4) {
        slots *= 2
    }
    const low = new Uint32Array(slots)
    const high = new Uint32Array(slots)
    const uses = new Uint8Array(slots)
    const corner = [0, 0, 0]
    for (const cluster of cut) {
        const c = cluster * CUT_CLUSTER_STRIDE
        const firstVertex = clusters[c + CUT_CLUSTER_VERTEX_OFFSET]!
        const firstByte = clusters[c + CUT_CLUSTER_TRIANGLE_OFFSET]!
        const count = clusters[c + CUT_CLUSTER_TRIANGLES]!
        for (let t = 0; t < count; t++) {
            // A corner is one byte, four bytes to a word: which of the cluster's own vertices it is.
            for (let k = 0; k < 3; k++) {
                const byte = firstByte + t * 3 + k
                const local = (triangleWords[byte >> 2]! >>> ((byte & 3) * 8)) & 255
                corner[k] = vertices[firstVertex + local]!
            }
            for (let k = 0; k < 3; k++) {
                const a = Math.min(corner[k]!, corner[(k + 1) % 3]!)
                const b = Math.max(corner[k]!, corner[(k + 1) % 3]!)
                // Start at the edge's hash and walk on past slots that other edges hold.
                let slot = (Math.imul(a, 0x9e3779b1) ^ Math.imul(b, 0x85ebca6b)) & (slots - 1)
                while (uses[slot]! > 0 && (low[slot] !== a || high[slot] !== b)) {
                    slot = (slot + 1) & (slots - 1)
                }
                low[slot] = a
                high[slot] = b
                uses[slot] = Math.min(2, uses[slot]! + 1) // twice or more is all the same here
            }
        }
    }
    const row = side + 1
    const onRim = (vertex: number): boolean => {
        const i = vertex % row
        const j = Math.floor(vertex / row)
        return i === 0 || j === 0 || i === side || j === side
    }
    let open = 0
    for (let slot = 0; slot < slots; slot++) {
        // An edge with one triangle is the island's rim when both its ends are on the rim; anywhere else it is open.
        if (uses[slot] === 1 && !(onRim(low[slot]!) && onRim(high[slot]!))) {
            open += 1
        }
    }
    return open
}
