/**
 * LOD chains for the art kit: for each model, a short list of simpler and simpler versions, each with the error
 * it introduces. The runtime never asks "how far away is it?"; it asks "how many pixels is this level's error
 * from here?", and that needs the error as a distance (E06 Far Enough, `packages/core/src/lod.ts`).
 *
 * A chain is built in three moves:
 *
 *   1. Halve. Simplify the original to a half, a quarter, an eighth... of its triangles, and note the error
 *      the simplifier reports for each. Every level is made from the original, so errors do not pile up.
 *   2. Box. Add the model's bounding box as a last level of ten triangles, each face in the average colour of
 *      the side it replaces (colour.ts). Its error is measured, since no simplifier made it.
 *   3. Tidy. A level stays only if it is both simpler and worse than the one before. A level with more
 *      triangles and more error than a later one has nothing to offer. And a level that has lost a whole side
 *      is thrown out whatever its error: pushed far enough, the simplifier deletes a building's roof, which is
 *      "near" the walls as distances go and a hole as pictures go.
 */
import { FLOATS_PER_VERTEX } from '@cutaway/core'
import type { MeshSource } from '@cutaway/core'

import { averageUv } from './colour.ts'
import type { Palette } from './colour.ts'
import { sampledDistance } from './distance.ts'
import { facingAreas, meshBytes, simplifyTo, triangleCount, weld } from './simplify.ts'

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
/** A side counts as closed when the surface facing it is at least this share of the box's face on that side... */
const SIDE_SHARE = 0.5
/** ...and a level has lost that side when what it has facing it is under this share of the box's face. */
const SIDE_KEPT = 0.25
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

/** The model's bounding box as a mesh: four sides and a top, each in the average colour of that side. */
export function boxOf(mesh: MeshSource, palette: Palette): MeshSource {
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
        // What faces within 60 degrees of this side is what the face stands in for.
        const [u, v] = averageUv(mesh, palette, (fx, fy, fz) => fx * nx + fy * ny + fz * nz >= 0.5)
        const first = vertices.length / FLOATS_PER_VERTEX
        for (const corner of [a, b, c, d]) {
            const [x = 0, y = 0, z = 0] = corners[corner] ?? []
            vertices.push(x, y, z, nx, ny, nz, u, v)
        }
        indices.push(first, first + 1, first + 2, first, first + 2, first + 3)
    }
    return { vertices: new Float32Array(vertices), indices: new Uint32Array(indices), min: mesh.min, max: mesh.max }
}

/** Build the chain for one model. Level 0 is the model itself. `palette` is the texture its UVs point into. */
export function bakeLodChain(original: MeshSource, palette: Palette): LodLevel[] {
    const full = triangleCount(original)
    const levels: LodLevel[] = [
        { mesh: original, triangles: full, errorM: 0, bytes: meshBytes(original), kind: 'original' },
    ]
    const candidates: LodLevel[] = []
    const welded = weld(original)
    const box = boxOf(original, palette)
    // The sides the original closes off: those where its surface is at least half the box's face.
    const boxAreas = facingAreas(box)
    const closed = facingAreas(original).map((area, side) => area >= (boxAreas[side] ?? 0) * SIDE_SHARE)
    for (let target = Math.floor(full / 2); target >= MIN_TRIANGLES; target = Math.floor(target / 2)) {
        const { mesh, errorM } = simplifyTo(welded, target, original)
        const triangles = triangleCount(mesh)
        const areas = facingAreas(mesh)
        const whole = closed.every((was, side) => !was || (areas[side] ?? 0) >= (boxAreas[side] ?? 0) * SIDE_KEPT)
        if (triangles >= MIN_TRIANGLES && whole) {
            candidates.push({ mesh, triangles, errorM, bytes: meshBytes(mesh), kind: 'simplified' })
        }
    }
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
