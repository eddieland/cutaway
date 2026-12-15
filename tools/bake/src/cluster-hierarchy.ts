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
 * Errors add up. E2.6's chain (D35) made every level from the original, so the simplifier's figure was the level's
 * error. Here a level is made from the level below, and the simplifier measures that one step. So a group's error
 * is the largest error among the clusters it consumed plus its own step: never less than the error of anything
 * beneath it.
 *
 * That error is an estimate, not a bound, because the simplifier's figure for a step is one. Measured against the
 * island (`heightfield-error.ts`), the first two levels are further off than they record: level 1 by 2.2 cm for 1.9
 * recorded and level 2 by 6.4 for 5.1, and one cluster of level 1 by 1.4 cm for 0.8. From level 3 up the sum is
 * well over the truth: 20 cm measured at level 5 for 29 recorded, 3.9 m at the root for 9.1. So where a cut draws
 * its first two levels it can be further off than it was allowed: over 48 eyes on the island, 1.27 px at worst for
 * 1 allowed and 0.37 for a quarter, and never over from 2 px up. The tests hold a small island to one and a half
 * times its allowance.
 *
 * Spheres nest. The run-time rule judges a group's error from the nearest point of its sphere, and a group's sphere
 * holds the spheres of the clusters it consumed, so it is never further from the eye than they are. An error that
 * never shrinks, seen from a distance that never grows: going up the levels a group only gets worse on screen. So
 * there is one place on the way up where the error first becomes too large, and the cut runs just under it. A
 * sphere that falls short of one member by a rounding error can break that, and then a patch is drawn twice, or
 * not at all. So the radius is rounded up, in the 32-bit floats the file stores, until every member is inside.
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
/** No limit on the simplifier's error: a group goes to half, and what that cost is recorded, not capped. */
const ANY_ERROR = 1e9
const NO_ATTRIBUTES = new Float32Array(0)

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

interface Cluster {
    /** At most 64 indices into the mesh's positions. */
    readonly vertices: Uint32Array
    /** Three u8 per triangle, into `vertices`. */
    readonly triangles: Uint8Array
    /** The same triangles as indices into the mesh's positions: what the grouping and the merging read. */
    readonly corners: Uint32Array
    /** The tight sphere and the normal cone. */
    readonly cull: MeshletBounds
    readonly own: GroupRecord
    /** Null until a group consumes it, and for the root always. */
    parent: GroupRecord | null
}

/**
 * Cut triangles into clusters, the same call at every level. `toMesh` turns the indices used here into the mesh's
 * (null when they already are), and `madeBy` is the group whose triangles these are (null at level 0).
 */
function cutIntoClusters(
    indices: Uint32Array,
    positions: Float32Array,
    toMesh: Uint32Array | null,
    madeBy: GroupRecord | null,
): Cluster[] {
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
        // Nothing was simplified to make level 0: no error, and a cluster's own tight sphere stands in for a group's.
        const own = madeBy ?? {
            errorM: 0,
            x: cull.centerX,
            y: cull.centerY,
            z: cull.centerZ,
            radius: cull.radius,
            level: 0,
        }
        const corners = new Uint32Array(triangles).map((corner) => vertices[corner] ?? 0)
        return { vertices, triangles, corners, cull, own, parent: null }
    })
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

/** A group's error and sphere, from the clusters it consumes and what simplifying them cost. */
function recordGroup(members: readonly Cluster[], stepErrorM: number, level: number): GroupRecord {
    const centers = new Float32Array(members.flatMap(({ own }) => [own.x, own.y, own.z]))
    const radii = new Float32Array(members.map(({ own }) => own.radius))
    const sphere = MeshoptClusterizer.computeSphereBounds(centers, 3, radii, 1)
    // meshoptimizer works in f32 and its sphere can come out a few micrometers short of a member. Grow the radius
    // to the furthest point of any member, then to the next f32 at or above it: the file stores f32.
    let neededM = sphere.radius
    for (const { own } of members) {
        const toCenterM = Math.hypot(own.x - sphere.centerX, own.y - sphere.centerY, own.z - sphere.centerZ)
        neededM = Math.max(neededM, toCenterM + own.radius)
    }
    let radius = Math.fround(neededM)
    while (radius < neededM) {
        radius = nextFloat32(radius)
    }
    const worstM = Math.max(...members.map(({ own }) => own.errorM))
    const errorM = Math.fround(worstM + stepErrorM)
    return { errorM, x: sphere.centerX, y: sphere.centerY, z: sphere.centerZ, radius, level }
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
function pack(clusters: readonly Cluster[]): ClusterHierarchy {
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
    }
}

/** Build the hierarchy over a mesh. The same mesh always gives the same tables. */
export async function buildClusterHierarchy(mesh: SourceMesh): Promise<ClusterHierarchy> {
    await Promise.all([MeshoptClusterizer.ready, MeshoptSimplifier.ready])
    const merge = createGroupMerger(mesh.positions)
    const edges = new EdgeTable(mesh.indices.length / 3)
    const levels = [cutIntoClusters(mesh.indices, mesh.positions, null, null)]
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
            // `ErrorAbsolute`: the error in meters, not as a share of the group's size. Never `Prune`, which deletes
            // small pieces (it left open edges on the spike's moon), nor `Regularize`, whose errors are so much
            // larger that the island drew three to eleven times the triangles.
            const [result, stepErrorM] = MeshoptSimplifier.simplifyWithAttributes(
                group.indices,
                group.positions,
                3,
                NO_ATTRIBUTES,
                0,
                [],
                lock,
                half,
                ANY_ERROR,
                ['ErrorAbsolute'],
            )
            const simplified = withoutFlaps(result, lock.length)
            const stuck = simplified.length === 0 || simplified.length > group.indices.length * STUCK_SHARE
            if (stuck || folds(group, simplified, lock, edges)) {
                // Left as they are: its clusters stay on the surface and are grouped again at the next level.
                continue
            }
            // One record for the whole group: the parent of all it consumed and the own of all it made.
            const record = recordGroup(members, stepErrorM, levels.length)
            for (const member of members) {
                member.parent = record
            }
            made.push(...cutIntoClusters(simplified, group.positions, group.toMesh, record))
        }
        if (made.length === 0) {
            // Nothing would simplify. What is left stays as several roots, which is still a surface.
            break
        }
        levels.push(made)
        surface = [...surface.filter((cluster) => cluster.parent === null), ...made]
    }
    return pack(levels.flat())
}
