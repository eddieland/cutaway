/**
 * Mesh simplification for the bake: the meshoptimizer simplifier that ships in three's addons, and the two things
 * the art kit needs done around it.
 *
 * 1. Weld before, split after. The kit is flat-shaded, so every corner of every face has its own vertex with its
 *    own normal, and a simplifier sees a mesh made entirely of seams it may not collapse. So vertices are welded
 *    by position and UV first (normals set aside), simplified, and given normals again afterwards.
 * 2. Keep palette colours whole. The kit's UVs point at swatches of one small palette texture. A collapse across
 *    a colour boundary leaves a triangle whose corners sit in different swatches, and interpolating between two
 *    swatches passes through every colour in between. Such a triangle is given one corner's UV for all three.
 */
import { MeshoptSimplifier } from 'three/examples/jsm/libs/meshopt_simplifier.module.js'

import { FLOATS_PER_VERTEX } from '@cutaway/core'
import type { MeshSource } from '@cutaway/core'

/** The palette texture is a grid of swatches this many across and down (`KIT_SWATCH` in core). */
const SWATCH_COLUMNS = 8
const SWATCH_ROWS = 4
/** A corner keeps one of the original normals when it is within this of the new face's normal (cosine). */
const SMOOTH_COS = 0.5

/** A mesh with its vertices welded by position and UV. */
export interface WeldedMesh {
    readonly positions: Float32Array
    readonly uvs: Float32Array
    readonly indices: Uint32Array
    /** The normals of the original vertices that met at welded vertex v: `normals[normalStart[v] * 3 ...]`. */
    readonly normalStart: Uint32Array
    readonly normals: Float32Array
}

export function triangleCount(mesh: { readonly indices: { readonly length: number } }): number {
    return mesh.indices.length / 3
}

/** Bytes of a mesh in the mesh table's layout: eight floats a vertex, 16-bit indices. */
export function meshBytes(mesh: MeshSource): number {
    return mesh.vertices.byteLength + mesh.indices.length * 2
}

export function weld(mesh: MeshSource): WeldedMesh {
    const vertexCount = mesh.vertices.length / FLOATS_PER_VERTEX
    const idOf = new Map<string, number>()
    const remap = new Uint32Array(vertexCount)
    const positions: number[] = []
    const uvs: number[] = []
    const normalLists: number[][] = []
    for (let v = 0; v < vertexCount; v++) {
        const at = v * FLOATS_PER_VERTEX
        const [x = 0, y = 0, z = 0, nx = 0, ny = 0, nz = 0, s = 0, t = 0] = mesh.vertices.subarray(at, at + 8)
        const key = `${x.toFixed(5)} ${y.toFixed(5)} ${z.toFixed(5)} ${s.toFixed(4)} ${t.toFixed(4)}`
        let id = idOf.get(key)
        if (id === undefined) {
            id = normalLists.length
            idOf.set(key, id)
            positions.push(x, y, z)
            uvs.push(s, t)
            normalLists.push([])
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
    return {
        positions: new Float32Array(positions),
        uvs: new Float32Array(uvs),
        indices: Uint32Array.from(mesh.indices, (index) => remap[index] ?? 0),
        normalStart,
        normals: new Float32Array(normals),
    }
}

function swatchOf(u: number, v: number): number {
    return Math.floor(u * SWATCH_COLUMNS) + Math.floor(v * SWATCH_ROWS) * SWATCH_COLUMNS
}

/**
 * Turn an index list over a welded mesh back into a mesh the renderer can draw: every corner gets a normal, and
 * a triangle that straddles two palette swatches gets one UV.
 */
export function unweld(welded: WeldedMesh, indices: Uint32Array, bounds: MeshSource): MeshSource {
    const { positions, uvs, normalStart, normals } = welded
    const idOf = new Map<string, number>()
    const vertices: number[] = []
    const out = new Uint32Array(indices.length)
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

        const swatchA = swatchOf(uvs[a * 2] ?? 0, uvs[a * 2 + 1] ?? 0)
        const swatchB = swatchOf(uvs[b * 2] ?? 0, uvs[b * 2 + 1] ?? 0)
        const swatchC = swatchOf(uvs[c * 2] ?? 0, uvs[c * 2 + 1] ?? 0)
        // One colour per triangle: where the corners disagree, the two that agree win, else the first.
        const oneSwatch = swatchA === swatchB && swatchB === swatchC
        const uvFrom = swatchB === swatchC && swatchA !== swatchB ? b : a

        for (let corner = 0; corner < 3; corner++) {
            const v = indices[t + corner] ?? 0
            const uvAt = oneSwatch ? v : uvFrom
            // The original normal nearest the new face, if any is near enough; else the face's own.
            let nx = fx
            let ny = fy
            let nz = fz
            let best = SMOOTH_COS
            for (let k = normalStart[v] ?? 0; k < (normalStart[v + 1] ?? 0); k++) {
                const dot = (normals[k * 3] ?? 0) * fx + (normals[k * 3 + 1] ?? 0) * fy + (normals[k * 3 + 2] ?? 0) * fz
                if (dot > best) {
                    best = dot
                    nx = normals[k * 3] ?? 0
                    ny = normals[k * 3 + 1] ?? 0
                    nz = normals[k * 3 + 2] ?? 0
                }
            }
            const key = `${v} ${uvAt} ${nx.toFixed(3)} ${ny.toFixed(3)} ${nz.toFixed(3)}`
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
                    uvs[uvAt * 2] ?? 0,
                    uvs[uvAt * 2 + 1] ?? 0,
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
