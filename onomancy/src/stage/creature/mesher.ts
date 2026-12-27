import { Vector3 } from 'three'

import type { Lump, Sculpt } from './sdf.ts'
import { rawDistance } from './sdf.ts'

/** A skin of triangles over the clay. */
export interface Skin {
    position: number[]
    normal: number[]
    index: number[]
}

export interface GridSpec {
    min: Vector3
    max: Vector3
    /** Cell size around the head, and everywhere else. */
    fineM: number
    coarseM: number
    fineMin: Vector3
    fineMax: Vector3
}

const BLOCK = 4

type Triple = readonly [number, number, number]

/** The twelve edges of a cell, as pairs of corners. Bit 0 of a corner is x, bit 1 is y and bit 2 is z. */
const EDGES: readonly (readonly [number, number])[] = [
    [0, 1],
    [0, 2],
    [0, 4],
    [1, 3],
    [1, 5],
    [2, 3],
    [2, 6],
    [3, 7],
    [4, 5],
    [4, 6],
    [5, 7],
    [6, 7],
]

/** Whether a lump can change the distance anywhere in a block, from its distance at the middle. */
const reaches = (l: Lump, x: number, y: number, z: number, d: number, half: number): boolean => {
    const e = rawDistance(l, x, y, z)
    return l.carve ? e < half * 2 + l.k : e < d + half * 3 + l.k * 1.5
}

/** Grid lines along one axis: close together over [lo, hi], and widening smoothly on both sides. */
function lines(min: number, max: number, lo: number, hi: number, fine: number, coarse: number): number[] {
    const out = [min]
    let at = min
    while (at < max || (out.length - 1) % BLOCK !== 0) {
        const away = Math.max(lo - at, at - hi, 0)
        at += Math.min(coarse, fine + away * 0.35)
        out.push(at)
    }
    return out
}

/** Surface nets on a grid whose lines are closer around the head, so that most of the triangles are in the face. */
export function skinOver(sculpt: Sculpt, spec: GridSpec): Skin {
    const { min, max, fineM, coarseM, fineMin, fineMax } = spec
    const xs = lines(min.x, max.x, fineMin.x, fineMax.x, fineM, coarseM)
    const ys = lines(min.y, max.y, fineMin.y, fineMax.y, fineM, coarseM)
    const zs = lines(min.z, max.z, fineMin.z, fineMax.z, fineM, coarseM)
    const nx = xs.length
    const ny = ys.length
    const nz = zs.length
    const slab = nx * ny
    const field = new Float32Array(slab * nz).fill(1)
    const at = (i: number, j: number, k: number): number => i + nx * (j + ny * k)

    // Distances, only in the blocks the skin can pass through, and there only from the lumps that can reach.
    const blocksX = (nx - 1) / BLOCK
    const blocksY = (ny - 1) / BLOCK
    const blocksZ = (nz - 1) / BLOCK
    /** Distances for the grid points of one block, or -1 in all of them if it is wholly inside. */
    const fill = (from: Triple, to: Triple, near: Lump[] | null): void => {
        for (let k = from[2]; k < to[2]; k++) {
            for (let j = from[1]; j < to[1]; j++) {
                for (let i = from[0]; i < to[0]; i++) {
                    field[at(i, j, k)] = near ? sculpt.distance(xs[i], ys[j], zs[k], near) : -1
                }
            }
        }
    }
    const nearOf: (Lump[] | null)[] = Array.from({ length: blocksX * blocksY * blocksZ }, () => null)
    for (let bz = 0; bz < blocksZ; bz++) {
        for (let by = 0; by < blocksY; by++) {
            for (let bx = 0; bx < blocksX; bx++) {
                const i0 = bx * BLOCK
                const j0 = by * BLOCK
                const k0 = bz * BLOCK
                const wx = xs[i0 + BLOCK] - xs[i0]
                const wy = ys[j0 + BLOCK] - ys[j0]
                const wz = zs[k0 + BLOCK] - zs[k0]
                const x = xs[i0] + wx / 2
                const y = ys[j0] + wy / 2
                const z = zs[k0] + wz / 2
                const half = 0.5 * Math.hypot(wx, wy, wz)
                const d = sculpt.distance(x, y, z)
                const iEnd = i0 + BLOCK + (bx === blocksX - 1 ? 1 : 0)
                const jEnd = j0 + BLOCK + (by === blocksY - 1 ? 1 : 0)
                const kEnd = k0 + BLOCK + (bz === blocksZ - 1 ? 1 : 0)
                const far = Math.abs(d) > half * 2 + 0.02
                if (far && d > 0) {
                    continue
                }
                const near = far ? [] : sculpt.lumps.filter((l) => reaches(l, x, y, z, d, half))
                nearOf[bx + blocksX * (by + blocksY * bz)] = far ? null : near
                fill([i0, j0, k0], [iEnd, jEnd, kEnd], far ? null : near)
            }
        }
    }

    // One vertex in every cell the skin crosses, pulled onto it.
    const vertexOf = new Int32Array(slab * nz).fill(-1)
    const position: number[] = []
    const normal: number[] = []
    const n = new Vector3()
    const fleshOf: (Lump[] | undefined)[] = []
    const corner = Array.from({ length: 8 }, (_, c) => (c & 1) + (c & 2 ? nx : 0) + (c & 4 ? slab : 0))
    /** Where in a cell the skin passes, 0 to 1 along each side: the middle of the crossings on its edges. */
    const crossing = [0, 0, 0]
    const middleOf = (base: number): void => {
        crossing.fill(0)
        let hits = 0
        for (const [low, high] of EDGES) {
            const from = field[base + corner[low]]
            const to = field[base + corner[high]]
            if (from < 0 === to < 0) {
                continue
            }
            const t = from / (from - to)
            for (let axis = 0; axis < 3; axis++) {
                const bit = 1 << axis
                crossing[axis] += (low & bit) === (high & bit) ? (low >> axis) & 1 : t
            }
            hits++
        }
        for (let axis = 0; axis < 3; axis++) {
            crossing[axis] /= hits
        }
    }
    for (let k = 0; k < nz - 1; k++) {
        for (let j = 0; j < ny - 1; j++) {
            for (let i = 0; i < nx - 1; i++) {
                const base = at(i, j, k)
                let inside = 0
                for (let c = 0; c < 8; c++) {
                    inside += field[base + corner[c]] < 0 ? 1 : 0
                }
                if (inside === 0 || inside === 8) {
                    continue
                }
                middleOf(base)
                let x = xs[i] + crossing[0] * (xs[i + 1] - xs[i])
                let y = ys[j] + crossing[1] * (ys[j + 1] - ys[j])
                let z = zs[k] + crossing[2] * (zs[k + 1] - zs[k])
                const block = (i >> 2) + blocksX * ((j >> 2) + blocksY * (k >> 2))
                const near = nearOf[block] ?? sculpt.lumps
                sculpt.normal(x, y, z, n, fineM * 0.3, near)
                const d = sculpt.distance(x, y, z, near) * 0.8
                x -= n.x * d
                y -= n.y * d
                z -= n.z * d
                // Shaded as if no sockets were cut: their edge is finer than this mesh, and a rim covers it.
                fleshOf[block] ??= near.filter((l) => !(l.carve && l.ball))
                sculpt.normal(x, y, z, n, fineM * 0.3, fleshOf[block])
                // Feet are flat where they stand.
                y = Math.max(y, 0.003)
                vertexOf[base] = position.length / 3
                position.push(x, y, z)
                normal.push(n.x, n.y, n.z)
            }
        }
    }

    // A quad around every grid edge that changes sign, split along its shorter diagonal.
    const index: number[] = []
    const apart = (a: number, b: number): number =>
        Math.hypot(
            position[a * 3] - position[b * 3],
            position[a * 3 + 1] - position[b * 3 + 1],
            position[a * 3 + 2] - position[b * 3 + 2],
        )
    const quad = (a: number, b: number, c: number, d: number, flip: boolean): void => {
        if (a < 0 || b < 0 || c < 0 || d < 0) {
            return
        }
        const [u, v, w, s] = apart(a, c) < apart(b, d) ? [a, b, c, d] : [b, c, d, a]
        if (flip) {
            index.push(u, w, v, u, s, w)
        } else {
            index.push(u, v, w, u, w, s)
        }
    }
    const v = vertexOf
    for (let k = 1; k < nz - 1; k++) {
        for (let j = 1; j < ny - 1; j++) {
            for (let i = 1; i < nx - 1; i++) {
                const base = at(i, j, k)
                const here = field[base] < 0
                if (here !== field[base + 1] < 0) {
                    quad(v[base - nx - slab], v[base - slab], v[base], v[base - nx], !here)
                }
                if (here !== field[base + nx] < 0) {
                    quad(v[base - 1 - slab], v[base - 1], v[base], v[base - slab], !here)
                }
                if (here !== field[base + slab] < 0) {
                    quad(v[base - 1 - nx], v[base - nx], v[base], v[base - 1], !here)
                }
            }
        }
    }
    return { position, normal, index }
}
