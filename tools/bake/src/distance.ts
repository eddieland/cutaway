/**
 * How far apart two meshes are, measured by sampling: the bake's own check on an error figure, for a level the
 * simplifier did not make (the box) and in the tests for the ones it did.
 */
import { FLOATS_PER_VERTEX } from '@cutaway/core'
import type { MeshSource } from '@cutaway/core'

/** Distance from point p to triangle abc. The closest point is found region by region (Ericson, 5.1.5). */
export function pointTriangleDistance(
    px: number,
    py: number,
    pz: number,
    ax: number,
    ay: number,
    az: number,
    bx: number,
    by: number,
    bz: number,
    cx: number,
    cy: number,
    cz: number,
): number {
    const abx = bx - ax
    const aby = by - ay
    const abz = bz - az
    const acx = cx - ax
    const acy = cy - ay
    const acz = cz - az
    const apx = px - ax
    const apy = py - ay
    const apz = pz - az
    const d1 = abx * apx + aby * apy + abz * apz
    const d2 = acx * apx + acy * apy + acz * apz
    if (d1 <= 0 && d2 <= 0) {
        return Math.hypot(apx, apy, apz)
    }
    const bpx = px - bx
    const bpy = py - by
    const bpz = pz - bz
    const d3 = abx * bpx + aby * bpy + abz * bpz
    const d4 = acx * bpx + acy * bpy + acz * bpz
    if (d3 >= 0 && d4 <= d3) {
        return Math.hypot(bpx, bpy, bpz)
    }
    const vc = d1 * d4 - d3 * d2
    if (vc <= 0 && d1 >= 0 && d3 <= 0) {
        const v = d1 / (d1 - d3)
        return Math.hypot(apx - abx * v, apy - aby * v, apz - abz * v)
    }
    const cpx = px - cx
    const cpy = py - cy
    const cpz = pz - cz
    const d5 = abx * cpx + aby * cpy + abz * cpz
    const d6 = acx * cpx + acy * cpy + acz * cpz
    if (d6 >= 0 && d5 <= d6) {
        return Math.hypot(cpx, cpy, cpz)
    }
    const vb = d5 * d2 - d1 * d6
    if (vb <= 0 && d2 >= 0 && d6 <= 0) {
        const w = d2 / (d2 - d6)
        return Math.hypot(apx - acx * w, apy - acy * w, apz - acz * w)
    }
    const va = d3 * d6 - d5 * d4
    if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) {
        const w = (d4 - d3) / (d4 - d3 + (d5 - d6))
        return Math.hypot(bpx - (cx - bx) * w, bpy - (cy - by) * w, bpz - (cz - bz) * w)
    }
    const denominator = 1 / (va + vb + vc)
    const v = vb * denominator
    const w = vc * denominator
    return Math.hypot(apx - abx * v - acx * w, apy - aby * v - acy * w, apz - abz * v - acz * w)
}

function position(mesh: MeshSource, index: number, axis: number): number {
    return mesh.vertices[index * FLOATS_PER_VERTEX + axis] ?? 0
}

function distanceToMesh(px: number, py: number, pz: number, mesh: MeshSource): number {
    let nearest = Infinity
    for (let t = 0; t < mesh.indices.length; t += 3) {
        const a = mesh.indices[t] ?? 0
        const b = mesh.indices[t + 1] ?? 0
        const c = mesh.indices[t + 2] ?? 0
        const d = pointTriangleDistance(
            px,
            py,
            pz,
            position(mesh, a, 0),
            position(mesh, a, 1),
            position(mesh, a, 2),
            position(mesh, b, 0),
            position(mesh, b, 1),
            position(mesh, b, 2),
            position(mesh, c, 0),
            position(mesh, c, 1),
            position(mesh, c, 2),
        )
        if (d < nearest) {
            nearest = d
        }
    }
    return nearest
}

/**
 * The furthest any sampled point of `from` is from the surface of `to`. Samples are each triangle's corners and
 * a grid of `perEdge` points across it, so a large flat face is not judged by its corners alone.
 */
export function oneSidedDistance(from: MeshSource, to: MeshSource, perEdge = 1): number {
    if (to.indices.length === 0) {
        return Infinity
    }
    let furthest = 0
    for (let t = 0; t < from.indices.length; t += 3) {
        const a = from.indices[t] ?? 0
        const b = from.indices[t + 1] ?? 0
        const c = from.indices[t + 2] ?? 0
        for (let i = 0; i <= perEdge; i++) {
            for (let j = 0; j <= perEdge - i; j++) {
                const u = i / perEdge
                const v = j / perEdge
                const w = 1 - u - v
                const d = distanceToMesh(
                    position(from, a, 0) * w + position(from, b, 0) * u + position(from, c, 0) * v,
                    position(from, a, 1) * w + position(from, b, 1) * u + position(from, c, 1) * v,
                    position(from, a, 2) * w + position(from, b, 2) * u + position(from, c, 2) * v,
                    to,
                )
                if (d > furthest) {
                    furthest = d
                }
            }
        }
    }
    return furthest
}

/** The larger of the two one-sided distances: how wrong one mesh is as a stand-in for the other. */
export function sampledDistance(a: MeshSource, b: MeshSource, perEdgeA = 1, perEdgeB = 1): number {
    return Math.max(oneSidedDistance(a, b, perEdgeA), oneSidedDistance(b, a, perEdgeB))
}
