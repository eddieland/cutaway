/**
 * E2.7 Meshlets: culling a mesh one cluster at a time.
 *
 * A mesh of 327,680 triangles is one object to E2.2: it is all in view or none of it is. Cut it into clusters of a
 * few dozen triangles (the bake does, with meshoptimizer's clusterizer), give each its own bounds, and each cluster
 * can be left out on its own. Two questions are asked of every cluster:
 *
 *   1. Is its bounding sphere outside the frustum? E2.2's test, six planes.
 *   2. Is every one of its triangles facing away from the camera? A cone holds every triangle's normal; if the
 *      camera is inside the cone's mirror image behind the cluster, no triangle can face it.
 *
 * Here the test is written for the CPU, one cluster at a time, to be read and to check the GPU against. The GPU
 * runs the same arithmetic in `meshlets.tsl.ts`, one thread per cluster.
 */
import { sphereInFrustum } from '@cutaway/core'

/** Eight floats per cluster, as the bake writes them: sphere center and radius, cone axis and cutoff. */
export const BOUNDS_STRIDE = 8
/** Four u32 per cluster: vertex offset, triangle byte offset, vertex count, triangle count. */
export const CLUSTER_STRIDE = 4

export const DRAWN = 0
export const OUTSIDE = 1
export const FACING_AWAY = 2

/** Which tests are on. Both off is "Cluster culling" off: everything is drawn. */
export interface CullSwitches {
    frustum: boolean
    cone: boolean
}

/**
 * The cone test, from meshoptimizer's documentation, in the form that needs only the bounding sphere: the cluster
 * faces away when the direction from the camera to its center is inside the cone by more than the sphere's radius.
 *
 *   dot(center - eye, axis) >= cutoff * |center - eye| + radius
 *
 * The axis is the triangles' average normal, and the cutoff is the sine of the widest angle between a triangle's
 * normal and it: a cone of normals turned inside out. So a cluster of flat ground (cutoff 0) faces away from any
 * camera below its plane, and a cluster whose normals spread too wide (the bake writes cutoff 1) never does.
 */
export function facesAway(bounds: Float32Array, c: number, eyeX: number, eyeY: number, eyeZ: number): boolean {
    const at = c * BOUNDS_STRIDE
    const dx = (bounds[at] ?? 0) - eyeX
    const dy = (bounds[at + 1] ?? 0) - eyeY
    const dz = (bounds[at + 2] ?? 0) - eyeZ
    const radius = bounds[at + 3] ?? 0
    const along = dx * (bounds[at + 4] ?? 0) + dy * (bounds[at + 5] ?? 0) + dz * (bounds[at + 6] ?? 0)
    return along >= (bounds[at + 7] ?? 1) * Math.hypot(dx, dy, dz) + radius
}

/** One cluster's verdict: `DRAWN`, `OUTSIDE` (the frustum) or `FACING_AWAY` (the cone). Frustum first, as on GPU. */
export function clusterVerdict(
    bounds: Float32Array,
    c: number,
    planes: Float32Array,
    eye: ArrayLike<number>,
    switches: CullSwitches,
): number {
    const at = c * BOUNDS_STRIDE
    const x = bounds[at] ?? 0
    const y = bounds[at + 1] ?? 0
    const z = bounds[at + 2] ?? 0
    if (switches.frustum && !sphereInFrustum(planes, x, y, z, bounds[at + 3] ?? 0)) {
        return OUTSIDE
    }
    if (switches.cone && facesAway(bounds, c, eye[0] ?? 0, eye[1] ?? 0, eye[2] ?? 0)) {
        return FACING_AWAY
    }
    return DRAWN
}

/** What a cull of every cluster found. */
export interface CullCounts {
    drawn: number
    outside: number
    facingAway: number
    /** Real triangles in the drawn clusters, padding not counted. */
    triangles: number
}

/** Test every cluster; returns the counts into `out`, so a per-frame caller allocates nothing. */
export function cullClusters(
    bounds: Float32Array,
    clusters: Uint32Array,
    count: number,
    planes: Float32Array,
    eye: ArrayLike<number>,
    switches: CullSwitches,
    out: CullCounts,
): CullCounts {
    out.drawn = 0
    out.outside = 0
    out.facingAway = 0
    out.triangles = 0
    for (let c = 0; c < count; c++) {
        const verdict = clusterVerdict(bounds, c, planes, eye, switches)
        if (verdict === DRAWN) {
            out.drawn += 1
            out.triangles += clusters[c * CLUSTER_STRIDE + 3] ?? 0
        } else if (verdict === OUTSIDE) {
            out.outside += 1
        } else {
            out.facingAway += 1
        }
    }
    return out
}

/**
 * How much of the draw is padding: each instance draws `maxTriangles` triangles, and a cluster with fewer fills
 * the rest with degenerate ones that cost vertex work and draw nothing. The price of small clusters.
 */
export function paddedTriangles(clusters: Uint32Array, count: number, maxTriangles: number): number {
    let real = 0
    for (let c = 0; c < count; c++) {
        real += clusters[c * CLUSTER_STRIDE + 3] ?? 0
    }
    return count * maxTriangles - real
}
