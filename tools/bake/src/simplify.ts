/**
 * Mesh simplification for the bake: the meshoptimizer simplifier that ships in three's addons, and the two things
 * the art kit needs done around it.
 *
 * 1. Weld before, split after. The kit is flat-shaded, so every corner of every face has its own vertex with its
 *    own normal, and a simplifier sees a mesh made entirely of seams it may not collapse. So vertices are welded
 *    by position and UV first (normals set aside), simplified, and given normals again afterwards.
 * 2. Keep palette colours whole. The kit's UVs point at swatches of one small palette texture. A collapse across
 *    a colour boundary leaves a triangle whose corners sit in different swatches, and interpolating between two
 *    swatches passes through every colour in between. So after simplifying, each corner is given back the
 *    original vertex at its position that faces most nearly the way the new triangle does (a roof triangle takes
 *    the roof's vertex there, not the wall's), and a triangle whose corners still disagree takes one UV for all.
 */
import { MeshoptSimplifier } from 'three/examples/jsm/libs/meshopt_simplifier.module.js'

import { FLOATS_PER_VERTEX } from '@cutaway/core'
import type { MeshSource } from '@cutaway/core'

/** The palette texture is a grid of swatches this many across and down (`KIT_SWATCH` in core). */
const SWATCH_COLUMNS = 8
const SWATCH_ROWS = 4
/** A corner keeps one of the original normals when it is within this of the new face's normal (cosine). */
const SMOOTH_COS = 0.5
/** A triangle trusts its corners for its colour when at least one of them faced within this of its own way. */
const MATCH_COS = 0.7

/** A mesh with its vertices welded by position and UV. */
export interface WeldedMesh {
    readonly positions: Float32Array
    readonly uvs: Float32Array
    readonly indices: Uint32Array
    /** The normals of the original vertices that met at welded vertex v: `normals[normalStart[v] * 3 ...]`. */
    readonly normalStart: Uint32Array
    readonly normals: Float32Array
    /**
     * The welded vertices that share v's position, v among them: `siblings[siblingStart[v] ..
     * siblingStart[v + 1])`. They differ in UV: one for each colour that meets at that point.
     */
    readonly siblingStart: Uint32Array
    readonly siblings: Uint32Array
    /**
     * The colour most of the original's surface has on each of its six sides (+x, -x, +y, -y, +z, -z), two
     * floats each. For a new triangle that faces a way nothing at its corners ever did.
     */
    readonly sideUvs: Float32Array
}

export function triangleCount(mesh: { readonly indices: { readonly length: number } }): number {
    return mesh.indices.length / 3
}

/** Bytes of a mesh in the mesh table's layout: eight floats a vertex, 16-bit indices. */
export function meshBytes(mesh: MeshSource): number {
    return mesh.vertices.byteLength + mesh.indices.length * 2
}

/**
 * The colour most of the surface facing along `(nx, ny, nz)` has, as a UV: what the box's face on that side
 * should be. Surface is counted per palette swatch, since one colour is a whole swatch of shades, and the answer
 * is the area-weighted middle of the winning swatch's UVs. Falls back to the whole model if nothing faces that way.
 */
export function dominantUv(mesh: MeshSource, nx: number, ny: number, nz: number): [number, number] {
    const bySwatch = new Map<number, { area: number; u: number; v: number }>()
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
            const u = (at(a, 6) + at(b, 6) + at(c, 6)) / 3
            const v = (at(a, 7) + at(b, 7) + at(c, 7)) / 3
            const swatch = Math.floor(u * 8) + Math.floor(v * 4) * 8
            const entry = bySwatch.get(swatch) ?? { area: 0, u: 0, v: 0 }
            entry.area += twiceArea
            entry.u += u * twiceArea
            entry.v += v * twiceArea
            bySwatch.set(swatch, entry)
        }
        if (bySwatch.size > 0) {
            break
        }
    }
    let best = { area: 0, u: 0, v: 0 }
    for (const entry of bySwatch.values()) {
        if (entry.area > best.area) {
            best = entry
        }
    }
    return best.area > 0 ? [best.u / best.area, best.v / best.area] : [0, 0]
}

/** The six directions a box faces: +x, -x, +y, -y, +z, -z. */
const AXES = [
    [1, 0, 0],
    [-1, 0, 0],
    [0, 1, 0],
    [0, -1, 0],
    [0, 0, 1],
    [0, 0, -1],
] as const

/**
 * How much surface faces each of the six sides (+x, -x, +y, -y, +z, -z), in square units: a triangle counts
 * towards a side when its normal is within 60 degrees of it.
 */
export function facingAreas(mesh: MeshSource): number[] {
    const areas = [0, 0, 0, 0, 0, 0]
    const at = (index: number, offset: number): number => mesh.vertices[index * FLOATS_PER_VERTEX + offset] ?? 0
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
        for (const [side, [x, y, z]] of AXES.entries()) {
            if (fx * x + fy * y + fz * z >= twiceArea * 0.5) {
                areas[side] = (areas[side] ?? 0) + twiceArea / 2
            }
        }
    }
    return areas
}

export function weld(mesh: MeshSource): WeldedMesh {
    const vertexCount = mesh.vertices.length / FLOATS_PER_VERTEX
    const idOf = new Map<string, number>()
    const remap = new Uint32Array(vertexCount)
    const positions: number[] = []
    const uvs: number[] = []
    const normalLists: number[][] = []
    /** Welded vertices by position alone. */
    const atPosition = new Map<string, number[]>()
    const groupOf: number[][] = []
    for (let v = 0; v < vertexCount; v++) {
        const at = v * FLOATS_PER_VERTEX
        const [x = 0, y = 0, z = 0, nx = 0, ny = 0, nz = 0, s = 0, t = 0] = mesh.vertices.subarray(at, at + 8)
        const place = `${x.toFixed(5)} ${y.toFixed(5)} ${z.toFixed(5)}`
        const key = `${place} ${s.toFixed(4)} ${t.toFixed(4)}`
        let id = idOf.get(key)
        if (id === undefined) {
            id = normalLists.length
            idOf.set(key, id)
            positions.push(x, y, z)
            uvs.push(s, t)
            normalLists.push([])
            const group = atPosition.get(place) ?? []
            group.push(id)
            atPosition.set(place, group)
            groupOf.push(group)
        }
        normalLists[id]?.push(nx, ny, nz)
        remap[v] = id
    }
    const normalStart = new Uint32Array(normalLists.length + 1)
    const normals: number[] = []
    normalLists.forEach((list, id) => {
        normalStart[id] = normals.length / 3
        normals.push(...list)
    })
    normalStart[normalLists.length] = normals.length / 3
    const siblingStart = new Uint32Array(groupOf.length + 1)
    const siblings: number[] = []
    groupOf.forEach((group, id) => {
        siblingStart[id] = siblings.length
        siblings.push(...group)
    })
    siblingStart[groupOf.length] = siblings.length
    return {
        positions: new Float32Array(positions),
        uvs: new Float32Array(uvs),
        indices: Uint32Array.from(mesh.indices, (index) => remap[index] ?? 0),
        normalStart,
        normals: new Float32Array(normals),
        siblingStart,
        siblings: new Uint32Array(siblings),
        sideUvs: new Float32Array(AXES.flatMap(([x, y, z]) => dominantUv(mesh, x, y, z))),
    }
}

function swatchOf(u: number, v: number): number {
    return Math.floor(u * SWATCH_COLUMNS) + Math.floor(v * SWATCH_ROWS) * SWATCH_COLUMNS
}

/** What `bestFacing` found. One object, reused: the bake calls it for every corner of every triangle. */
const facing = { from: 0, dot: 0, nx: 0, ny: 0, nz: 0 }

/**
 * Of every original vertex that stood where welded vertex `v` stands, the one whose normal is nearest
 * `(fx, fy, fz)`: which welded vertex it belongs to (and so which colour), its normal, and how near that is.
 */
function bestFacing(welded: WeldedMesh, v: number, fx: number, fy: number, fz: number): typeof facing {
    const { normalStart, normals, siblingStart, siblings } = welded
    facing.from = v
    facing.dot = -Infinity
    for (let g = siblingStart[v] ?? 0; g < (siblingStart[v + 1] ?? 0); g++) {
        const sibling = siblings[g] ?? v
        for (let k = normalStart[sibling] ?? 0; k < (normalStart[sibling + 1] ?? 0); k++) {
            const dot = (normals[k * 3] ?? 0) * fx + (normals[k * 3 + 1] ?? 0) * fy + (normals[k * 3 + 2] ?? 0) * fz
            if (dot > facing.dot) {
                facing.from = sibling
                facing.dot = dot
                facing.nx = normals[k * 3] ?? 0
                facing.ny = normals[k * 3 + 1] ?? 0
                facing.nz = normals[k * 3 + 2] ?? 0
            }
        }
    }
    return facing
}

/**
 * Turn an index list over a welded mesh back into a mesh the renderer can draw: every corner gets a normal and
 * a colour that suit the triangle it is now part of, and a triangle that straddles two palette swatches gets
 * one UV.
 */
export function unweld(welded: WeldedMesh, indices: Uint32Array, bounds: MeshSource): MeshSource {
    const { positions, uvs, sideUvs } = welded
    const idOf = new Map<string, number>()
    const vertices: number[] = []
    const out = new Uint32Array(indices.length)
    // Per corner of the triangle in hand: where its UV comes from, its normal, and how well that normal fits.
    const uvFrom = [0, 0, 0]
    const normal = [0, 0, 0, 0, 0, 0, 0, 0, 0]
    const fit = [0, 0, 0]
    /** The side of the original whose colour this triangle borrows, or -1 if its own corners supplied one. */
    let sideUv: number
    for (let t = 0; t < indices.length; t += 3) {
        const a = indices[t] ?? 0
        const b = indices[t + 1] ?? 0
        const c = indices[t + 2] ?? 0
        // The face normal, from the winding.
        const ux = (positions[b * 3] ?? 0) - (positions[a * 3] ?? 0)
        const uy = (positions[b * 3 + 1] ?? 0) - (positions[a * 3 + 1] ?? 0)
        const uz = (positions[b * 3 + 2] ?? 0) - (positions[a * 3 + 2] ?? 0)
        const vx = (positions[c * 3] ?? 0) - (positions[a * 3] ?? 0)
        const vy = (positions[c * 3 + 1] ?? 0) - (positions[a * 3 + 1] ?? 0)
        const vz = (positions[c * 3 + 2] ?? 0) - (positions[a * 3 + 2] ?? 0)
        let fx = uy * vz - uz * vy
        let fy = uz * vx - ux * vz
        let fz = ux * vy - uy * vx
        const length = Math.hypot(fx, fy, fz) || 1
        fx /= length
        fy /= length
        fz /= length

        for (let corner = 0; corner < 3; corner++) {
            const fitted = bestFacing(welded, indices[t + corner] ?? 0, fx, fy, fz)
            uvFrom[corner] = fitted.from
            fit[corner] = fitted.dot
            // Its colour is kept either way; its normal only if it is near enough to the face's own.
            const smooth = fitted.dot > SMOOTH_COS
            normal[corner * 3] = smooth ? fitted.nx : fx
            normal[corner * 3 + 1] = smooth ? fitted.ny : fy
            normal[corner * 3 + 2] = smooth ? fitted.nz : fz
        }

        // A triangle none of whose corners ever faced this way (a roof collapsed onto a ledge, say) takes the
        // colour the original has most of on that side.
        sideUv = -1
        if (Math.max(fit[0] ?? 0, fit[1] ?? 0, fit[2] ?? 0) < MATCH_COS) {
            let most = -Infinity
            for (const [side, [x, y, z]] of AXES.entries()) {
                const dot = x * fx + y * fy + z * fz
                if (dot > most) {
                    most = dot
                    sideUv = side
                }
            }
        }

        // One colour per triangle: where the corners still disagree, the one that fits its face best wins.
        const swatch0 = swatchOf(uvs[(uvFrom[0] ?? 0) * 2] ?? 0, uvs[(uvFrom[0] ?? 0) * 2 + 1] ?? 0)
        const swatch1 = swatchOf(uvs[(uvFrom[1] ?? 0) * 2] ?? 0, uvs[(uvFrom[1] ?? 0) * 2 + 1] ?? 0)
        const swatch2 = swatchOf(uvs[(uvFrom[2] ?? 0) * 2] ?? 0, uvs[(uvFrom[2] ?? 0) * 2 + 1] ?? 0)
        if (swatch0 !== swatch1 || swatch1 !== swatch2) {
            let winner = 0
            for (let corner = 1; corner < 3; corner++) {
                if ((fit[corner] ?? 0) > (fit[winner] ?? 0)) {
                    winner = corner
                }
            }
            uvFrom.fill(uvFrom[winner] ?? 0)
        }

        for (let corner = 0; corner < 3; corner++) {
            const v = indices[t + corner] ?? 0
            const uvAt = uvFrom[corner] ?? v
            const nx = normal[corner * 3] ?? 0
            const ny = normal[corner * 3 + 1] ?? 0
            const nz = normal[corner * 3 + 2] ?? 0
            const key = `${v} ${sideUv < 0 ? uvAt : -1 - sideUv} ${nx.toFixed(3)} ${ny.toFixed(3)} ${nz.toFixed(3)}`
            let id = idOf.get(key)
            if (id === undefined) {
                id = vertices.length / FLOATS_PER_VERTEX
                idOf.set(key, id)
                vertices.push(
                    positions[v * 3] ?? 0,
                    positions[v * 3 + 1] ?? 0,
                    positions[v * 3 + 2] ?? 0,
                    nx,
                    ny,
                    nz,
                    sideUv < 0 ? (uvs[uvAt * 2] ?? 0) : (sideUvs[sideUv * 2] ?? 0),
                    sideUv < 0 ? (uvs[uvAt * 2 + 1] ?? 0) : (sideUvs[sideUv * 2 + 1] ?? 0),
                )
            }
            out[t + corner] = id
        }
    }
    // The bounds stay the original's: a level stands where the model stood, whatever was pruned from it.
    return { vertices: new Float32Array(vertices), indices: out, min: bounds.min, max: bounds.max }
}

export interface Simplified {
    readonly mesh: MeshSource
    /** The furthest the new surface is from the old, in the mesh's own units, as the simplifier reports it. */
    readonly errorM: number
}

/**
 * Simplify towards `targetTriangles` by edge collapse. `Prune` lets it delete small separate parts (a window
 * frame, a door handle) once they are below the error; `Permissive` lets it collapse across a colour boundary,
 * which `unweld` then tidies up.
 */
export function simplifyTo(welded: WeldedMesh, targetTriangles: number, bounds: MeshSource): Simplified {
    const [indices, errorM] = MeshoptSimplifier.simplify(
        welded.indices,
        welded.positions,
        3,
        Math.max(0, Math.floor(targetTriangles)) * 3,
        // No limit on the error: the target count decides, and the error that results is recorded.
        1e9,
        ['ErrorAbsolute', 'Prune', 'Permissive'],
    )
    return { mesh: unweld(welded, indices, bounds), errorM }
}

/** Wait for the simplifier's WebAssembly to compile. Call once before anything else here. */
export async function simplifierReady(): Promise<void> {
    await MeshoptSimplifier.ready
}
