/**
 * LOD chains for the art kit: for each model, a short list of simpler and simpler versions, each with the error
 * it introduces. The runtime never asks "how far away is it?"; it asks "how many pixels is this level's error
 * from here?", and that needs the error as a distance (E06 Far Enough, `packages/core/src/lod.ts`).
 *
 * A chain is built in three moves:
 *
 *   1. Halve. Simplify the original to a half, a quarter, an eighth... of its triangles, and note the error
 *      the simplifier reports for each. Every level is made from the original, so errors do not pile up.
 *   2. Box. Add the model's bounding box, coloured face by face, as a last level of ten triangles. Its error is
 *      measured, since no simplifier made it.
 *   3. Tidy. A level stays only if it is both simpler and worse than the one before. A level with more
 *      triangles and more error than a later one has nothing to offer.
 */
import { FLOATS_PER_VERTEX } from '@cutaway/core'
import type { MeshSource } from '@cutaway/core'

import { sampledDistance } from './distance.ts'
import { meshBytes, simplifyTo, triangleCount, weld } from './simplify.ts'

export interface LodLevel {
    readonly mesh: MeshSource
    readonly triangles: number
    /** The furthest this level's surface is from the original's, in the model's own units. 0 for the original. */
    readonly errorM: number
    readonly bytes: number
    readonly kind: 'original' | 'simplified' | 'box'
}

/** A simplified level must have at most this share of the triangles of the level before it. */
const MIN_STEP = 0.7
/** Below this a mesh is not worth a level of its own: the box does the job. */
const MIN_TRIANGLES = 12
/** Samples across each box face when measuring its error against the model. */
const BOX_SAMPLES_PER_EDGE = 6

/** The four sides and the top of a box, as corner indices into `corners` below, wound to face outwards. */
const BOX_FACES: readonly (readonly [number, number, number, number, number, number, number])[] = [
    // corner a, b, c, d, then the normal
    [1, 5, 7, 3, 1, 0, 0],
    [2, 6, 4, 0, -1, 0, 0],
    [3, 7, 6, 2, 0, 0, 1],
    [0, 4, 5, 1, 0, 0, -1],
    [4, 6, 7, 5, 0, 1, 0],
]

/**
 * The UV that covers the most surface among the triangles facing along `(nx, ny, nz)`: the colour the box's
 * face on that side should be. Falls back to the most common UV overall.
 */
export function dominantUv(mesh: MeshSource, nx: number, ny: number, nz: number): [number, number] {
    const area = new Map<string, { area: number; u: number; v: number }>()
    const at = (index: number, offset: number): number => mesh.vertices[index * FLOATS_PER_VERTEX + offset] ?? 0
    for (const facing of [true, false]) {
        for (let t = 0; t < mesh.indices.length; t += 3) {
            const a = mesh.indices[t] ?? 0
            const b = mesh.indices[t + 1] ?? 0
            const c = mesh.indices[t + 2] ?? 0
            const ux = at(b, 0) - at(a, 0)
            const uy = at(b, 1) - at(a, 1)
            const uz = at(b, 2) - at(a, 2)
            const vx = at(c, 0) - at(a, 0)
            const vy = at(c, 1) - at(a, 1)
            const vz = at(c, 2) - at(a, 2)
            const fx = uy * vz - uz * vy
            const fy = uz * vx - ux * vz
            const fz = ux * vy - uy * vx
            const twiceArea = Math.hypot(fx, fy, fz)
            if (facing && fx * nx + fy * ny + fz * nz < twiceArea * 0.5) {
                continue
            }
            const key = `${at(a, 6).toFixed(3)} ${at(a, 7).toFixed(3)}`
            const entry = area.get(key) ?? { area: 0, u: at(a, 6), v: at(a, 7) }
            entry.area += twiceArea
            area.set(key, entry)
        }
        if (area.size > 0) {
            break
        }
    }
    let best = { area: -1, u: 0, v: 0 }
    for (const entry of area.values()) {
        if (entry.area > best.area) {
            best = entry
        }
    }
    return [best.u, best.v]
}

/** The model's bounding box as a mesh: four sides and a top, each in the colour most of that side has. */
export function boxOf(mesh: MeshSource): MeshSource {
    const [x0 = 0, y0 = 0, z0 = 0] = mesh.min
    const [x1 = 0, y1 = 0, z1 = 0] = mesh.max
    const corners = [
        [x0, y0, z0],
        [x1, y0, z0],
        [x0, y0, z1],
        [x1, y0, z1],
        [x0, y1, z0],
        [x1, y1, z0],
        [x0, y1, z1],
        [x1, y1, z1],
    ]
    const vertices: number[] = []
    const indices: number[] = []
    for (const [a, b, c, d, nx, ny, nz] of BOX_FACES) {
        const [u, v] = dominantUv(mesh, nx, ny, nz)
        const first = vertices.length / FLOATS_PER_VERTEX
        for (const corner of [a, b, c, d]) {
            const [x = 0, y = 0, z = 0] = corners[corner] ?? []
            vertices.push(x, y, z, nx, ny, nz, u, v)
        }
        indices.push(first, first + 1, first + 2, first, first + 2, first + 3)
    }
    return { vertices: new Float32Array(vertices), indices: new Uint32Array(indices), min: mesh.min, max: mesh.max }
}

/** Build the chain for one model. Level 0 is the model itself. */
export function bakeLodChain(original: MeshSource): LodLevel[] {
    const full = triangleCount(original)
    const levels: LodLevel[] = [
        { mesh: original, triangles: full, errorM: 0, bytes: meshBytes(original), kind: 'original' },
    ]
    const candidates: LodLevel[] = []
    const welded = weld(original)
    for (let target = Math.floor(full / 2); target >= MIN_TRIANGLES; target = Math.floor(target / 2)) {
        const { mesh, errorM } = simplifyTo(welded, target, original)
        const triangles = triangleCount(mesh)
        if (triangles >= MIN_TRIANGLES) {
            candidates.push({ mesh, triangles, errorM, bytes: meshBytes(mesh), kind: 'simplified' })
        }
    }
    const box = boxOf(original)
    candidates.push({
        mesh: box,
        triangles: triangleCount(box),
        // The box's faces are large and flat, so they are sampled finely; the model's own corners are enough.
        errorM: sampledDistance(original, box, 1, BOX_SAMPLES_PER_EDGE),
        bytes: meshBytes(box),
        kind: 'box',
    })

    for (const candidate of candidates) {
        let last = levels.at(-1)
        // Anything kept so far that is no better than this simpler candidate goes.
        while (last !== undefined && last.kind !== 'original' && last.errorM >= candidate.errorM) {
            levels.pop()
            last = levels.at(-1)
        }
        if (last !== undefined && candidate.triangles <= last.triangles * MIN_STEP && candidate.errorM > 0) {
            levels.push(candidate)
        }
    }
    return levels
}
