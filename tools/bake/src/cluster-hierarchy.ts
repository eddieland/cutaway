/**
 * E2.8 Near and Far, the bake half: one mesh as a hierarchy of clusters, so that each part of it can be drawn at its
 * own level of detail and the parts still meet without a seam (D89).
 *
 * E2.7 stops at clusters: a mesh cut into pieces of at most 64 triangles. Here those are level 0, and each level
 * above is made from the one below:
 *
 *   1. Sort the clusters into groups of about eight neighbors.
 *   2. Merge a group's triangles and simplify them to half, with every vertex the group shares with another group
 *      locked in place.
 *   3. Cut what is left into clusters again: about four where there were eight. They belong to the next level.
 *
 * And again, until one cluster is left. Every cluster keeps two records: its *own*, the error and the bounding
 * sphere of the group it was made from, and its *parent*, the error and the sphere of the group that consumed it.
 * At run time a cluster is drawn when its own error is small enough on screen and its parent's is not (the
 * exhibit's `technique.ts`): one question per cluster, and no tree to walk. The rules below are what make that one
 * question enough.
 *
 * A group is one decision. The eight clusters a group consumed all carry its error and sphere as their parent, and
 * the four it made carry the same numbers as their own. So "is this group's error small enough?" has one answer for
 * all twelve: the four are drawn or the eight are, never both and never some of each.
 *
 * Shared vertices are locked. Along a group's border its neighbors may be drawn at either of their levels, whatever
 * this group is drawn at. If simplifying moved or removed a vertex there, the coarse side of one group would not
 * fit the fine side of the next, and the surface would crack. Locked, the border is the same before and after, so
 * any side fits any side. It is a lock on those vertices and not the simplifier's own border flag, because the flag
 * would also lock the island's rim, which borders nothing and should simplify like the rest. Groups are made anew
 * at every level, so a border locked at one level lies inside a group at the next and is free to go.
 *
 * Errors are measured. E2.6's chain (D35) stores the simplifier's own figure for a level. Here that figure would be
 * for one step, from the level below, and it is an estimate: summed up the levels it came out under the truth at
 * the island's first two levels and at more than twice the truth at its root. So it is not read. When a group has
 * made its clusters, each of them is held against the island itself, level 0, with a ruler
 * (`heightfield-error.ts`): the island's own ground under the cluster, all of it and not only its vertices, is no
 * further from the cluster's triangles than the ruler says. The group's error is the largest of those answers, or
 * a hair over the largest error among the clusters it consumed if that is more (the hair is below): never less
 * than the error of anything beneath it. On the island 2,331 of the 2,443 groups record their own measure and 112
 * what they consumed.
 *
 * Each cluster against its own triangles, and not the group's four as one surface, because the four are not always
 * drawn together. They have one group behind them, but the next level sorts them into groups anew, and one can be
 * replaced while the one beside it stays. Ground at the border between them may be nearest to the other's
 * triangles, and the other may not be there. On the island it matters once: measured as one surface, one group of
 * the 2,443 comes out 6% nearer than its worst cluster does alone.
 *
 * That makes the allowed error a bound, on all of the island's ground. Take any eye, any allowance, and a point of
 * the island's surface under a cluster of the cut, a vertex or not. The cluster is drawn, so its group fits: its
 * error, seen from the nearest point of its sphere, is within the allowance. The point is no further from the
 * cluster than that error, and no nearer to the eye than the sphere, which holds it (below). So the surface that is
 * drawn is within the allowed pixels of that point. Three things keep it from being off by a hair:
 *
 *   - The file stores 32-bit floats, and an error is rounded up to one, never down.
 *   - The rule runs in 32-bit floats too and rounds at every step, which can pass a group a hair early. A measured
 *     error and the reach of a sphere are raised by more than that hair (`RULE_ROUNDING_STEPS`).
 *   - Ground on the border of two clusters is under both, and each is measured there against its own triangles:
 *     whichever is drawn answers for it.
 *
 * Three things it does not say:
 *
 *   - How much nearer than the allowance the surface is. The ruler's figure is a bound from above, and where a
 *     group is off by centimeters it can be well over what the group really keeps to: the ruler's header says why
 *     and has the numbers. So a cut can be finer than its allowance asks for; it is never coarser.
 *   - Anything from the drawn surface's side. Every point of the island is that near the surface; a point of the
 *     surface may be further than that from the island.
 *   - Anything about ground that no cluster of the cut passes over. There is none while every group's clusters
 *     pass over every vertex that the clusters it consumed did. Nothing in the build makes that so: a group's
 *     border is locked, but the island's rim is not and could pull back, and a surface that lies folded over a
 *     neighbor's ground can be simplified off it. On another island (200 cells, seed 1) one group leaves two
 *     vertices bare that way. So it is counted: the build says how many vertices its groups left bare
 *     (`bareVertices`), and the bake refuses to write an island with any (`cut.ts`). The island has none in its
 *     2,443 groups. The count is of the island's vertices, and the ground between them is not looked at. And it
 *     asks for more than the bound needs: at every level those two vertices are still under a neighbor's cluster.
 *
 * Spheres nest, and hold the ground. The run-time rule judges a group's error from the nearest point of its sphere,
 * and a group's sphere holds the spheres of the clusters it consumed, so it is never further from the eye than they
 * are. An error that never shrinks, seen from a distance that never grows: going up the levels a group only gets
 * worse on screen. So there is one place on the way up where the error first becomes too large, and the cut runs
 * just under it.
 *
 * That is so in exact arithmetic, and the rule is not asked in exact arithmetic. It asks about a group and about a
 * cluster the group consumed in two questions, in 32-bit floats, and rounds each on its own. Give a group exactly
 * the error of a cluster it consumed, or a sphere that holds that cluster's sphere with nothing to spare, and there
 * are eyes from which the rule finds that the group fits and the cluster does not: both are drawn, one patch of
 * ground twice, and where the two meet their neighbors the cut is open. So a group is kept above what it consumed
 * by more than the rule can round away: its error that many floats over the largest error beneath it, and its
 * radius that many over what holds every member's sphere (`ORDER_ROUNDING_STEPS`, which has the sum).
 *
 * The bound above needs one thing more of the sphere: all the ground the group's clusters pass over is inside it.
 * Nesting nearly gives that, and not quite, because level 0's spheres are meshoptimizer's and can come micrometers
 * short of their own vertices. So the radius is also made to reach the furthest point of that ground
 * (`groupRadius`). On the island that changes no radius: nesting had already made every sphere large enough.
 *
 * Eight to a group, not four. A locked vertex cannot be removed, and a small group is mostly border. In the spike,
 * groups of four fell short of half in 159 of the island's 4,552 groups, and the island seen whole drew twice the
 * triangles for the same allowed error (21,525 against 9,959). With eight no group falls short. A group left under
 * five joins a neighbor, up to twelve; groups of twelve and more were measured too, and were no better.
 *
 * A stuck group waits. A group that sheds under 15% of its triangles is left as it was, and its clusters go back
 * into the next level's grouping, where they have new neighbors.
 *
 * The fold guard. The simplifier sometimes returns a flap, two triangles back to back, or joins two border vertices
 * by an edge the neighboring group also has. Either leaves an edge with more than two triangles on it: no hole, but
 * two sheets of surface lying on each other. Flaps are removed, and a group whose result would fold is refused
 * like a stuck one (`cluster-groups.ts`).
 *
 * Two sets of bounds. A group's sphere is for the rule above and is far larger than its clusters: at level 6 the
 * island's are 58 m in radius where a cluster is 11 m. So every cluster also gets E2.7's tight sphere and normal
 * cone, at every level, for the frustum and cone tests.
 *
 * Simplifying never makes a vertex, so every level indexes the mesh's own positions and the levels above level 0
 * cost only their cluster tables. The result is those tables, as `packages/core/src/baked.ts` lays them out.
 */
import { MeshoptClusterizer } from 'three/examples/jsm/libs/meshopt_clusterizer.module.js'
import type { MeshletBounds } from 'three/examples/jsm/libs/meshopt_clusterizer.module.js'
import { MeshoptSimplifier } from 'three/examples/jsm/libs/meshopt_simplifier.module.js'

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
    CUT_NO_PARENT_ERROR_M,
    CUT_NO_PARENT_LEVEL,
    CUT_OWN_ERROR,
    CUT_OWN_SPHERE,
    CUT_PARENT_ERROR,
    CUT_PARENT_LEVEL,
    CUT_PARENT_SPHERE,
} from '@cutaway/core'
import type { CutLevelEntry } from '@cutaway/core'

import { EdgeTable, createGroupMerger, folds, groupNeighbors, withoutFlaps } from './cluster-groups.ts'
import { createPatchRuler } from './heightfield-error.ts'
import type { PatchRuler } from './heightfield-error.ts'

/** E2.7's default cluster: 64 triangles on 64 vertices at most, so its vertex pulling draws these unchanged. */
export const MAX_TRIANGLES = 64
const MAX_VERTICES = 64
/**
 * The clusterizer may stop a cluster at 48 triangles to keep it in one compact piece. E2.7's call fills every
 * cluster to 64 and, on the island, leaves one in nine scattered in several pieces, the worst with a sphere 66 m
 * in radius where 1.3 m is usual. Every group above a scattered cluster inherits its sphere. This call leaves seven
 * of 8,424 in pieces, and from the ground the cut draws 14% fewer triangles.
 */
const MIN_TRIANGLES = 48
/** How much the clusterizer prefers a full cluster to a compact one, 0 to 1. meshoptimizer's safe default. */
const FILL_WEIGHT = 0.5
const GROUP_SIZE = 8
const GROUP_MIN = 5
const GROUP_MAX = 12
/** A group that keeps more than this share of its triangles is stuck. */
const STUCK_SHARE = 0.85
/** No limit on the simplifier's error: a group goes to half, and what that cost is measured, not capped. */
const ANY_ERROR = 1e9
const NO_ATTRIBUTES = new Float32Array(0)
/**
 * How many 32-bit floats a measured error, and the reach of a group's sphere, are raised above the float they round
 * up to, to pay for the rule's own rounding.
 *
 * The rule (`fits`, in the exhibit's `technique.ts`) runs in 32-bit floats, as a shader does, and rounds at every
 * step: the scale, the error times the scale, that plus the radius, and the square; on the other side three
 * differences, their squares and two sums. Each rounding is half a float's step at most. Worked through, the rule
 * can take a group as fitting when its error times the scale, plus its radius, is over the distance by up to six
 * parts in 2^24, and one step of a float is at least one such part of it. (Tried on 200,000 groups set at that
 * edge, it was early by two parts at most.) Seven steps would pay for six parts; eight leave room, and are under a
 * millionth of the length.
 */
const RULE_ROUNDING_STEPS = 8
/**
 * How many 32-bit floats a group's error is kept above the largest error it consumed, and its radius above what
 * holding its members' spheres needs: enough that the rule, asked in 32-bit floats, never finds that a group fits
 * and a group beneath it does not.
 *
 * In exact arithmetic it could not: the error beneath is no larger and its sphere is inside. But the rule asks the
 * two questions apart and rounds each. With u for 2^-24, the most a rounding changes a number by, as a part of it:
 * the left side of the rule's comparison, the square of error times scale plus radius, takes three roundings once
 * the error times the scale is there, and the right side, the squared distance, five. So a group can pass with its
 * true left side over its true right by a factor of up to (1 + u)^5 / (1 - u)^3, and the one beneath can be refused
 * with its own under by as much. Between the two questions that is ((1 + u) / (1 - u))^8 in the squares, the fourth
 * power in the lengths: a little over 1 + 8u. The error times the scale is rounded too, once for each of the two,
 * which makes it the fifth power for the errors: a little over 1 + 10u.
 *
 * So the order holds, whatever the eye and the scale, once a group's error is that fifth power over the error
 * beneath, and its radius that fourth power over the distance between the two centers plus the radius beneath. Both
 * are needed: tried on pairs with one margin and not the other, either alone still fails. One float up is at least
 * one part in 2^24 more, so eleven floats would do for the error and nine for the radius. Twelve for both leave
 * room, and are a millionth and a half of the length. (A group that fits because its error is small from anywhere,
 * the rule's first line, needs none of this: an error beneath it is no larger, rounded or not.)
 */
const ORDER_ROUNDING_STEPS = 12

/**
 * The mesh has to be a heightfield on a square grid, row by row, with its cells cut as `islandMesh` cuts them: the
 * errors are measured with a ruler that needs both (`heightfield-error.ts`), and the island is the only mesh this
 * bakes.
 */
export interface SourceMesh {
    readonly positions: Float32Array
    readonly indices: Uint32Array
}

/** The hierarchy as the tables the file holds. Core's `CutIsland` and its `CUT_` constants say what is where. */
export interface ClusterHierarchy {
    readonly clusterCount: number
    readonly clusters: Uint32Array
    readonly bounds: Float32Array
    /** The clusters' vertices, as indices into the mesh's positions. */
    readonly vertices: Uint32Array
    /** Three u8 per triangle, indices into the cluster's vertices; padded with zeros to a multiple of four bytes. */
    readonly triangles: Uint8Array
    readonly levels: readonly CutLevelEntry[]
    /**
     * Not in the file. How many of the island's vertices a group left bare, summed over the groups: under a cluster
     * the group consumed, and under none of the clusters it made of them. The allowed error says nothing about
     * ground that no cluster is over (the header), so this has to be 0 for an island that ships, and `cut.ts`
     * refuses one where it is not. It is a count of vertices: ground between them is not looked at.
     */
    readonly bareVertices: number
}

/** One group's verdict on itself: the parent of the clusters it consumed, and the own of the clusters it made. */
interface GroupRecord {
    readonly errorM: number
    readonly x: number
    readonly y: number
    readonly z: number
    readonly radius: number
    /** The level of the clusters it made. */
    readonly level: number
}

/** A cluster's triangles and tight bounds: all of it but the two records, which need the triangles first. */
interface Piece {
    /** At most 64 indices into the mesh's positions. */
    readonly vertices: Uint32Array
    /** Three u8 per triangle, into `vertices`. */
    readonly triangles: Uint8Array
    /** The same triangles as indices into the mesh's positions: what the grouping, the merging and the ruler read. */
    readonly corners: Uint32Array
    /** The tight sphere and the normal cone. */
    readonly cull: MeshletBounds
}

/** A piece laid over the island: once it is known which of the island's vertices are under it. */
interface LaidPiece extends Piece {
    /** The island's vertices it passes over, its border included, each once: what a group must not leave bare. */
    readonly ground: Uint32Array
}

interface Cluster extends LaidPiece {
    readonly own: GroupRecord
    /** Null until a group consumes it, and for the root always. */
    parent: GroupRecord | null
}

/**
 * Cut triangles into clusters, the same call at every level. `toMesh` turns the indices used here into the mesh's
 * (null when they already are).
 */
function cutIntoClusters(indices: Uint32Array, positions: Float32Array, toMesh: Uint32Array | null): Piece[] {
    const built = MeshoptClusterizer.buildMeshletsSpatial(
        indices,
        positions,
        3,
        MAX_VERTICES,
        MIN_TRIANGLES,
        MAX_TRIANGLES,
        FILL_WEIGHT,
    )
    return MeshoptClusterizer.computeMeshletBounds(built, positions, 3).map((cull, c) => {
        const [vertexOffset = 0, byteOffset = 0, vertexCount = 0, triangleCount = 0] = built.meshlets.subarray(c * 4)
        const vertices = built.vertices
            .slice(vertexOffset, vertexOffset + vertexCount)
            .map((v) => (toMesh === null ? v : (toMesh[v] ?? 0)))
        const triangles = built.triangles.slice(byteOffset, byteOffset + triangleCount * 3)
        const corners = new Uint32Array(triangles).map((corner) => vertices[corner] ?? 0)
        return { vertices, triangles, corners, cull }
    })
}

/** A piece as a cluster of the group that made it. Nothing has consumed it yet. */
function asCluster(piece: LaidPiece, own: GroupRecord): Cluster {
    return { ...piece, own, parent: null }
}

/**
 * Level 0. Nothing was simplified to make it: no error, and a cluster's own tight sphere stands in for a group's.
 * Its triangles are the island's own, half a cell each, and pass over no vertex but their corners.
 */
function asModeled(piece: Piece): Cluster {
    const { centerX: x, centerY: y, centerZ: z, radius } = piece.cull
    return asCluster({ ...piece, ground: piece.vertices }, { errorM: 0, x, y, z, radius, level: 0 })
}

/** 1 for every vertex that clusters of two different groups use: the borders, which simplifying must not touch. */
function sharedVertices(groups: readonly (readonly Cluster[])[], vertexCount: number): Uint8Array {
    const groupOf = new Int32Array(vertexCount).fill(-1)
    const shared = new Uint8Array(vertexCount)
    groups.forEach((members, g) => {
        for (const member of members) {
            for (const v of member.corners) {
                if (groupOf[v] === -1) {
                    groupOf[v] = g
                } else if (groupOf[v] !== g) {
                    shared[v] = 1
                }
            }
        }
    })
    return shared
}

const floatBits = new DataView(new ArrayBuffer(4))
/** The next 32-bit float above a positive one: the same bits, as an integer, plus one. */
function nextFloat32(value: number): number {
    floatBits.setFloat32(0, value)
    floatBits.setUint32(0, floatBits.getUint32(0) + 1)
    return floatBits.getFloat32(0)
}

/** The 32-bit float at or above a length. The file stores 32-bit floats, and nothing in it may come out short. */
function roundedUp(valueM: number): number {
    const nearest = Math.fround(valueM)
    return nearest < valueM ? nextFloat32(nearest) : nearest
}

/** The 32-bit float `steps` floats above the one a length rounds up to. */
function floatsAbove(valueM: number, steps: number): number {
    let stored = roundedUp(valueM)
    for (let step = 0; step < steps; step++) {
        stored = nextFloat32(stored)
    }
    return stored
}

/** A measured length as the rule is given it: rounded up, then raised by what the rule's rounding can take back. */
function raised(valueM: number): number {
    return floatsAbove(valueM, RULE_ROUNDING_STEPS)
}

/**
 * The radius of a group's sphere about its center. Two things are asked of the sphere, and each is given what the
 * rule's rounding could take back:
 *
 *   - It holds every member's sphere, which takes `nestingM`. Holding them is not enough: the rule has to find it
 *     so after its own rounding.
 *   - It holds all the ground under the group's clusters, which reaches `reachM` from the center: the rule takes
 *     that ground to be inside. It is inside the members' spheres as a rule, but only as a rule: level 0's are
 *     meshoptimizer's and can be micrometers short.
 *
 * Apart from `recordGroup`, and exported, for the second: no island the tests build has a group whose ground
 * reaches past its members' spheres and their margin, so a test asks this with one made by hand.
 */
export function groupRadius(nestingM: number, reachM: number): number {
    return Math.max(floatsAbove(nestingM, ORDER_ROUNDING_STEPS), raised(reachM))
}

/**
 * A group's error and sphere: from the clusters it consumes, and from the island's ground under the clusters it
 * made of them. The ruler that measures that ground also says which of the island's vertices are in it, and the
 * pieces come back with them: `laid`.
 */
function recordGroup(
    members: readonly Cluster[],
    made: readonly Piece[],
    measure: PatchRuler,
    level: number,
): { record: GroupRecord; laid: LaidPiece[] } {
    const centers = new Float32Array(members.flatMap(({ own }) => [own.x, own.y, own.z]))
    const radii = new Float32Array(members.map(({ own }) => own.radius))
    const sphere = MeshoptClusterizer.computeSphereBounds(centers, 3, radii, 1)
    const { centerX: x, centerY: y, centerZ: z } = sphere
    // meshoptimizer works in f32 and its sphere can come out a few micrometers short of a member. Grow the radius
    // to the furthest point of any member.
    let nestingM = sphere.radius
    for (const { own } of members) {
        nestingM = Math.max(nestingM, Math.hypot(own.x - x, own.y - y, own.z - z) + own.radius)
    }
    // Never less than the error of anything beneath it, and for the same reason over it by a margin. A member with
    // no error, at level 0, fits from anywhere and needs none.
    const worstM = Math.max(...members.map(({ own }) => own.errorM))
    let errorM = worstM > 0 ? floatsAbove(worstM, ORDER_ROUNDING_STEPS) : 0
    // A step so far under that error that it would not reach it even raised changes nothing, and the ruler is told
    // not to look at it twice. Raising adds under a millionth; this is two millionths under.
    const idleM = worstM * (1 - 2e-6)
    let stepM = idleM
    // How far the ground under the clusters made reaches from the center.
    let reachM = 0
    const laid: LaidPiece[] = []
    for (const piece of made) {
        const under = measure(piece.corners, stepM, x, y, z)
        stepM = under.errorM
        reachM = Math.max(reachM, under.reachM)
        laid.push({ ...piece, ground: under.vertices })
    }
    if (stepM > idleM) {
        errorM = Math.max(errorM, raised(stepM))
    }
    return { record: { errorM, x, y, z, radius: groupRadius(nestingM, reachM), level }, laid }
}

/**
 * How many of the island's vertices a group leaves bare: under a cluster it consumed, and under none of the clusters
 * it made of them. `marks` is scratch, one per vertex, and `mark` a number that no group before was given.
 *
 * Exported for a test to ask with lists made by hand: on the islands the tests build, no vertex that is left bare
 * is under two of the clusters consumed.
 */
export function countBare(
    consumed: readonly Pick<LaidPiece, 'ground'>[],
    made: readonly Pick<LaidPiece, 'ground'>[],
    marks: Uint32Array,
    mark: number,
): number {
    for (const { ground } of made) {
        for (const v of ground) {
            marks[v] = mark
        }
    }
    let bare = 0
    for (const { ground } of consumed) {
        for (const v of ground) {
            // Marked as it is counted: two of the clusters can pass over one vertex, and it is bare once.
            if (marks[v] !== mark) {
                marks[v] = mark
                bare += 1
            }
        }
    }
    return bare
}

/** Per level: the clusters made at it, their triangles, and the largest error on the surface drawn at that level. */
function countLevels(clusters: readonly Cluster[]): CutLevelEntry[] {
    const levels = Array.from({ length: (clusters.at(-1)?.own.level ?? 0) + 1 }, () => ({
        clusters: 0,
        triangles: 0,
        errorM: 0,
    }))
    for (const { own, parent, triangles } of clusters) {
        const made = levels[own.level]
        if (made !== undefined) {
            made.clusters += 1
            made.triangles += triangles.length / 3
        }
        // A cluster is part of the surface at every level from its own until the one that replaces it.
        for (const level of levels.slice(own.level, parent?.level)) {
            level.errorM = Math.max(level.errorM, own.errorM)
        }
    }
    return levels
}

/** The clusters as the file's tables, in the order they were made: level 0 first. */
function pack(clusters: readonly Cluster[], bareVertices: number): ClusterHierarchy {
    const table = new Uint32Array(clusters.length * CUT_CLUSTER_STRIDE)
    const bounds = new Float32Array(clusters.length * CUT_BOUNDS_STRIDE)
    const vertices = new Uint32Array(clusters.reduce((sum, cluster) => sum + cluster.vertices.length, 0))
    const triangleBytes = clusters.reduce((sum, cluster) => sum + cluster.triangles.length, 0)
    const triangles = new Uint8Array(Math.ceil(triangleBytes / 4) * 4)
    let vertexAt = 0
    let byteAt = 0
    clusters.forEach((cluster, c) => {
        const { own, cull } = cluster
        // The root: a parent error no camera is far enough away to accept, on its own sphere.
        const parent = cluster.parent ?? { ...own, errorM: CUT_NO_PARENT_ERROR_M, level: CUT_NO_PARENT_LEVEL }
        const word = c * CUT_CLUSTER_STRIDE
        table[word + CUT_CLUSTER_VERTEX_OFFSET] = vertexAt
        table[word + CUT_CLUSTER_TRIANGLE_OFFSET] = byteAt
        table[word + CUT_CLUSTER_LEVEL] = own.level
        table[word + CUT_CLUSTER_TRIANGLES] = cluster.triangles.length / 3
        const lane = c * CUT_BOUNDS_STRIDE
        bounds.set([cull.centerX, cull.centerY, cull.centerZ, cull.radius], lane + CUT_CULL_SPHERE)
        bounds.set([cull.coneAxisX, cull.coneAxisY, cull.coneAxisZ, cull.coneCutoff], lane + CUT_CONE)
        bounds.set([own.x, own.y, own.z, own.radius], lane + CUT_OWN_SPHERE)
        bounds.set([parent.x, parent.y, parent.z, parent.radius], lane + CUT_PARENT_SPHERE)
        bounds[lane + CUT_OWN_ERROR] = own.errorM
        bounds[lane + CUT_PARENT_ERROR] = parent.errorM
        bounds[lane + CUT_LEVEL] = own.level
        bounds[lane + CUT_PARENT_LEVEL] = parent.level
        vertices.set(cluster.vertices, vertexAt)
        triangles.set(cluster.triangles, byteAt)
        vertexAt += cluster.vertices.length
        byteAt += cluster.triangles.length
    })
    return {
        clusterCount: clusters.length,
        clusters: table,
        bounds,
        vertices,
        triangles,
        levels: countLevels(clusters),
        bareVertices,
    }
}

/**
 * Build the hierarchy over a mesh. The same mesh always gives the same tables. A mesh whose groups leave ground
 * bare is built like any other, and the count says so: whether that is acceptable is the caller's to decide.
 */
export async function buildClusterHierarchy(mesh: SourceMesh): Promise<ClusterHierarchy> {
    await Promise.all([MeshoptClusterizer.ready, MeshoptSimplifier.ready])
    const merge = createGroupMerger(mesh.positions)
    const edges = new EdgeTable(mesh.indices.length / 3)
    const measure = createPatchRuler(mesh.positions)
    const levels = [cutIntoClusters(mesh.indices, mesh.positions, null).map((piece) => asModeled(piece))]
    /** Scratch for `countBare`: per vertex, the last group whose clusters it was found under. Groups count from 1. */
    const lastGroup = new Uint32Array(mesh.positions.length / 3)
    let groupCount = 0
    let bareVertices = 0
    // The clusters no group has consumed yet. Together they cover the mesh exactly once.
    let surface = levels[0] ?? []
    // A level's number has to stay under the one that marks the root. No mesh comes near: the island has 14 levels.
    while (surface.length > 1 && levels.length < CUT_NO_PARENT_LEVEL) {
        const groups = groupNeighbors(surface, edges, GROUP_SIZE, GROUP_MIN, GROUP_MAX)
        const shared = sharedVertices(groups, mesh.positions.length / 3)
        const made: Cluster[] = []
        for (const members of groups) {
            const group = merge(members.map((member) => member.corners))
            const lock = Uint8Array.from(group.toMesh, (v) => shared[v] ?? 0)
            // Half the group's triangles, as a count of indices.
            const half = Math.floor(group.indices.length / 6) * 3
            // No flags. Never `Prune`, which deletes small pieces (it left open edges on the spike's moon), nor
            // `Regularize`, whose errors are so much larger that the island drew three to eleven times the
            // triangles. The simplifier's own figure for the step is not read: the result is measured below.
            const [result] = MeshoptSimplifier.simplifyWithAttributes(
                group.indices,
                group.positions,
                3,
                NO_ATTRIBUTES,
                0,
                [],
                lock,
                half,
                ANY_ERROR,
                [],
            )
            const simplified = withoutFlaps(result, lock.length)
            const stuck = simplified.length === 0 || simplified.length > group.indices.length * STUCK_SHARE
            if (stuck || folds(group, simplified, lock, edges)) {
                // Left as they are: its clusters stay on the surface and are grouped again at the next level.
                continue
            }
            // One record for the whole group: the parent of all it consumed and the own of all it made.
            const pieces = cutIntoClusters(simplified, group.positions, group.toMesh)
            const { record, laid } = recordGroup(members, pieces, measure, levels.length)
            groupCount += 1
            bareVertices += countBare(members, laid, lastGroup, groupCount)
            for (const member of members) {
                member.parent = record
            }
            made.push(...laid.map((piece) => asCluster(piece, record)))
        }
        if (made.length === 0) {
            // Nothing would simplify. What is left stays as several roots, which is still a surface.
            break
        }
        levels.push(made)
        surface = [...surface.filter((cluster) => cluster.parent === null), ...made]
    }
    return pack(levels.flat(), bareVertices)
}
