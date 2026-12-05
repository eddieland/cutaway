/**
 * E2.7 Meshlets, the bake half: one large, detailed model, cut into clusters ("meshlets") of a few dozen triangles
 * with the meshopt clusterizer in three's addons, and a bounding sphere and a normal cone for each (D62).
 *
 * The model is a moon: an icosphere subdivided seven times (327,680 triangles), its surface lifted by 3D noise from
 * `core` and pocked with seeded craters. It is made here, not loaded, so nothing new is committed and the same seed
 * always gives the same moon.
 *
 * Files, beside the other baked assets:
 *   meshlets.json             the manifest: counts, and one entry per cluster size
 *   meshlets-<hash>/moon.bin  the vertices: three f32 each, in meters
 *   meshlets-<hash>/c<N>.bin  clusters of at most N triangles, in four runs:
 *                             clusters  four u32 each: vertex offset, triangle byte offset, vertex count,
 *                                       triangle count
 *                             bounds    eight f32 each: sphere center and radius, cone axis and cutoff
 *                             vertices  u32 each: the clusters' vertices, as indices into moon.bin
 *                             triangles three u8 each: a cluster's triangles, as indices into its vertices; padded
 *                                       to a multiple of four bytes so the GPU can read it as u32 words
 */
import { createHash } from 'node:crypto'

import { MeshoptClusterizer } from 'three/examples/jsm/libs/meshopt_clusterizer.module.js'

import { createRng, fractalNoise3 } from '@cutaway/core'
import type { MeshletManifest, MeshletSizeEntry } from '@cutaway/core'

export const MOON_SEED = 7
export const MOON_SUBDIVISIONS = 7
export const MOON_RADIUS_M = 24
/** The cluster sizes baked, in triangles. 64 is the default; the exhibit's slider picks among them. */
export const CLUSTER_SIZES = [32, 64, 124] as const
/** meshoptimizer's recommendation for a cluster's vertices, at most 256 (the u8 indices). */
const MAX_CLUSTER_VERTICES = 64
/**
 * How much the clusterizer favors clusters whose normals agree (0 to 1). Tighter cones cull more clusters as
 * facing away, at the price of rounder clusters; meshoptimizer suggests 0.25 when cone culling is used.
 */
const CONE_WEIGHT = 0.25

export interface MoonMesh {
    readonly positions: Float32Array
    readonly indices: Uint32Array
}

/** An icosphere: twenty triangles, each split in four `subdivisions` times, every vertex pushed out to radius 1. */
export function icosphere(subdivisions: number): MoonMesh {
    const t = (1 + Math.sqrt(5)) / 2
    const corners = [
        [-1, t, 0],
        [1, t, 0],
        [-1, -t, 0],
        [1, -t, 0],
        [0, -1, t],
        [0, 1, t],
        [0, -1, -t],
        [0, 1, -t],
        [t, 0, -1],
        [t, 0, 1],
        [-t, 0, -1],
        [-t, 0, 1],
    ]
    const positions: number[] = []
    const push = (x: number, y: number, z: number): number => {
        const length = Math.hypot(x, y, z)
        positions.push(x / length, y / length, z / length)
        return positions.length / 3 - 1
    }
    for (const [x = 0, y = 0, z = 0] of corners) {
        push(x, y, z)
    }
    // prettier-ignore
    let faces = [
        0, 11, 5, 0, 5, 1, 0, 1, 7, 0, 7, 10, 0, 10, 11, 1, 5, 9, 5, 11, 4, 11, 10, 2, 10, 7, 6, 7, 1, 8,
        3, 9, 4, 3, 4, 2, 3, 2, 6, 3, 6, 8, 3, 8, 9, 4, 9, 5, 2, 4, 11, 6, 2, 10, 8, 6, 7, 9, 8, 1,
    ]
    for (let level = 0; level < subdivisions; level++) {
        // Each edge's midpoint is made once and shared by the two triangles on either side of it.
        const midpoints = new Map<number, number>()
        const midpoint = (a: number, b: number): number => {
            const key = a < b ? a * 4_194_304 + b : b * 4_194_304 + a
            const known = midpoints.get(key)
            if (known !== undefined) {
                return known
            }
            const made = push(
                (positions[a * 3] ?? 0) + (positions[b * 3] ?? 0),
                (positions[a * 3 + 1] ?? 0) + (positions[b * 3 + 1] ?? 0),
                (positions[a * 3 + 2] ?? 0) + (positions[b * 3 + 2] ?? 0),
            )
            midpoints.set(key, made)
            return made
        }
        const next: number[] = []
        for (let f = 0; f < faces.length; f += 3) {
            const a = faces[f] ?? 0
            const b = faces[f + 1] ?? 0
            const c = faces[f + 2] ?? 0
            const ab = midpoint(a, b)
            const bc = midpoint(b, c)
            const ca = midpoint(c, a)
            next.push(a, ab, ca, b, bc, ab, c, ca, bc, ab, bc, ca)
        }
        faces = next
    }
    return { positions: new Float32Array(positions), indices: new Uint32Array(faces) }
}

/** The moon: an icosphere lifted by noise, with craters. Positions in meters; the same seed, the same moon. */
export function moonMesh(seed = MOON_SEED, subdivisions = MOON_SUBDIVISIONS, radiusM = MOON_RADIUS_M): MoonMesh {
    const sphere = icosphere(subdivisions)
    const rng = createRng(seed)
    const craters: { x: number; y: number; z: number; cosRadius: number; depth: number }[] = []
    for (let i = 0; i < 40; i++) {
        // A uniform direction: z uniform in [-1, 1], angle uniform around it.
        const z = rng.next() * 2 - 1
        const angle = rng.next() * Math.PI * 2
        const ring = Math.sqrt(1 - z * z)
        const radiusRad = 0.06 + rng.next() ** 2 * 0.3
        craters.push({
            x: ring * Math.cos(angle),
            y: ring * Math.sin(angle),
            z,
            cosRadius: Math.cos(radiusRad),
            depth: radiusRad * 0.12,
        })
    }
    const { positions } = sphere
    for (let v = 0; v < positions.length; v += 3) {
        const x = positions[v] ?? 0
        const y = positions[v + 1] ?? 0
        const z = positions[v + 2] ?? 0
        let lift = fractalNoise3(seed, x * 2.2 + 9, y * 2.2, z * 2.2, 5, 0.45) * 0.05
        for (const crater of craters) {
            const cos = x * crater.x + y * crater.y + z * crater.z
            if (cos > crater.cosRadius - 0.02) {
                // 0 at the crater's center, 1 at its rim: a smooth bowl, then a low lip that fades just outside.
                const u = Math.acos(Math.min(1, cos)) / Math.acos(crater.cosRadius)
                const bowl = (1 - u * u) ** 2
                lift +=
                    u < 1
                        ? -crater.depth * bowl + crater.depth * 0.3 * u ** 4
                        : crater.depth * 0.3 * Math.max(0, 1 - (u - 1) * 8)
            }
        }
        const r = radiusM * (1 + lift)
        positions[v] = x * r
        positions[v + 1] = y * r
        positions[v + 2] = z * r
    }
    return sphere
}

export interface BakedMeshletSet {
    readonly maxTriangles: number
    readonly clusterCount: number
    /** Four u32 per cluster: vertex offset, offset into `triangles` in bytes, vertex count, triangle count. */
    readonly clusters: Uint32Array
    /** Eight f32 per cluster: center x, y, z, radius, cone axis x, y, z, cone cutoff. */
    readonly bounds: Float32Array
    readonly vertices: Uint32Array
    /** Three u8 per triangle, padded with zeros to a multiple of four bytes. */
    readonly triangles: Uint8Array
}

export const BOUNDS_STRIDE = 8

/** Cut the mesh into clusters of at most `maxTriangles` triangles, and bound each one. */
export async function buildMeshletSet(mesh: MoonMesh, maxTriangles: number): Promise<BakedMeshletSet> {
    await MeshoptClusterizer.ready
    const built = MeshoptClusterizer.buildMeshlets(
        mesh.indices,
        mesh.positions,
        3,
        MAX_CLUSTER_VERTICES,
        maxTriangles,
        CONE_WEIGHT,
    )
    const count = built.meshletCount
    const bounds = MeshoptClusterizer.computeMeshletBounds(built, mesh.positions, 3)
    const clusters = new Uint32Array(count * 4)
    const boundData = new Float32Array(count * BOUNDS_STRIDE)
    for (let c = 0; c < count; c++) {
        clusters[c * 4] = built.meshlets[c * 4] ?? 0
        // In bytes of `triangles`, not in triangles: meshoptimizer may pad each cluster's run to four bytes.
        clusters[c * 4 + 1] = built.meshlets[c * 4 + 1] ?? 0
        clusters[c * 4 + 2] = built.meshlets[c * 4 + 2] ?? 0
        clusters[c * 4 + 3] = built.meshlets[c * 4 + 3] ?? 0
        const b = bounds[c]
        if (b === undefined) {
            throw new Error(`no bounds for cluster ${c}`)
        }
        boundData.set(
            [b.centerX, b.centerY, b.centerZ, b.radius, b.coneAxisX, b.coneAxisY, b.coneAxisZ, b.coneCutoff],
            c * BOUNDS_STRIDE,
        )
    }
    const triangles = new Uint8Array(Math.ceil(built.triangles.length / 4) * 4)
    triangles.set(built.triangles)
    return { maxTriangles, clusterCount: count, clusters, bounds: boundData, vertices: built.vertices, triangles }
}

/** Every file of the bake, by name, and the manifest that describes them. */
export async function bakeMeshlets(): Promise<{ manifest: MeshletManifest; files: Map<string, Uint8Array> }> {
    const mesh = moonMesh()
    const files = new Map<string, Uint8Array>([['moon.bin', new Uint8Array(mesh.positions.buffer)]])
    const sizes: MeshletSizeEntry[] = []
    for (const maxTriangles of CLUSTER_SIZES) {
        // oxlint-disable-next-line no-await-in-loop -- the clusterizer has one heap; one size at a time
        const set = await buildMeshletSet(mesh, maxTriangles)
        const parts = [set.clusters, set.bounds, set.vertices, set.triangles].map(
            (part) => new Uint8Array(part.buffer, part.byteOffset, part.byteLength),
        )
        const bytes = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0))
        let at = 0
        for (const part of parts) {
            bytes.set(part, at)
            at += part.length
        }
        const file = `c${maxTriangles}.bin`
        files.set(file, bytes)
        sizes.push({
            maxTriangles,
            file,
            clusterCount: set.clusterCount,
            vertexRefs: set.vertices.length,
            triangleBytes: set.triangles.length,
            bytes: bytes.length,
        })
    }
    const hash = createHash('sha256')
    for (const bytes of files.values()) {
        hash.update(bytes)
    }
    const manifest: MeshletManifest = {
        version: 1,
        dir: `meshlets-${hash.digest('hex').slice(0, 8)}/`,
        radiusM: MOON_RADIUS_M,
        vertexCount: mesh.positions.length / 3,
        triangleCount: mesh.indices.length / 3,
        sizes,
    }
    return { manifest, files }
}
