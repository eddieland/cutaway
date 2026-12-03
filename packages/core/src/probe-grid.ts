/**
 * A grid of light probes, and the blend between the eight probes round a point. E33 Bounce is the exhibit that
 * teaches it; the bake (tools/bake) fills a grid, and the shader in `gfx/probe-light.tsl.ts` is this file's
 * `sampleProbes` again, per pixel.
 *
 * A probe is a point in the air that remembers the light arriving there, as spherical harmonics (`sh.ts`). Probes
 * stand on a regular grid, so finding the eight round any point is a division and a floor, and a point between them
 * takes a share of each in proportion to how near it is: trilinear weights, the 3D version of blending along a line.
 *
 * That blend has one flaw, and it is the famous one: it does not know about walls. A point just behind a thin wall
 * is still "near" the probes in front of it, and takes their light. So each probe also remembers how far it can see
 * in every direction, and a probe that cannot see the point gets no say (`visibility`). The same test silences a
 * probe that is buried inside a building, which sees nothing at all.
 */
import { SH_FLOATS, shIrradiance } from './sh.ts'

/** A probe's view distances are an 8 x 8 picture of the sphere round it, unfolded as an octahedron. */
export const DEPTH_SIDE = 8
export const DEPTH_TEXELS = DEPTH_SIDE * DEPTH_SIDE
/** Per texel: the mean distance seen through it, and the mean of the squares, which gives the spread. */
export const DEPTH_FLOATS = DEPTH_TEXELS * 2

/** A point is moved this far off its surface, in probe spacings, before it asks: a surface must not hide itself. */
export const NORMAL_BIAS = 0.2
/** A probe never needs to see further than this many spacings: no point it lights is further away. */
export const DEPTH_REACH = 3
/** The least spread a view distance is given, in spacings, so that a flat wall is not a knife edge. */
const MIN_SPREAD = 0.06

export interface ProbeGridShape {
    readonly nx: number
    readonly ny: number
    readonly nz: number
    /** Where probe (0, 0, 0) stands. */
    readonly originX: number
    readonly originY: number
    readonly originZ: number
    /** The same distance between neighbours along every axis. */
    readonly spacingM: number
}

export interface ProbeGrid extends ProbeGridShape {
    readonly count: number
    /** `SH_FLOATS` per probe: the light it holds. */
    readonly sh: Float32Array
    /** `DEPTH_FLOATS` per probe: how far it sees. All zero for a probe inside a wall. */
    readonly depth: Float32Array
    /** 1 for a probe found inside solid geometry. */
    readonly solid: Uint8Array
}

export function createProbeGrid(shape: ProbeGridShape): ProbeGrid {
    const count = shape.nx * shape.ny * shape.nz
    return {
        ...shape,
        count,
        sh: new Float32Array(count * SH_FLOATS),
        depth: new Float32Array(count * DEPTH_FLOATS),
        solid: new Uint8Array(count),
    }
}

/** Probes are numbered along x, then y, then z. */
export function probeIndex(grid: ProbeGridShape, i: number, j: number, k: number): number {
    return i + grid.nx * (j + grid.ny * k)
}

export function probePosition(grid: ProbeGridShape, index: number, out: Float32Array, at = 0): void {
    const i = index % grid.nx
    const j = Math.floor(index / grid.nx) % grid.ny
    const k = Math.floor(index / (grid.nx * grid.ny))
    out[at] = grid.originX + i * grid.spacingM
    out[at + 1] = grid.originY + j * grid.spacingM
    out[at + 2] = grid.originZ + k * grid.spacingM
}

/**
 * A direction as a point in a square: the sphere is squashed onto an octahedron, and the octahedron's lower half is
 * folded outwards. Every texel of the square then covers about the same share of the sphere, with no poles.
 * `out[0..2)` runs 0 to 1 each way; +y is the square's centre.
 */
export function octEncode(x: number, y: number, z: number, out: Float32Array): void {
    const sum = Math.abs(x) + Math.abs(y) + Math.abs(z) || 1
    let u = x / sum
    let v = z / sum
    if (y < 0) {
        const fu = (1 - Math.abs(v)) * (u < 0 ? -1 : 1)
        v = (1 - Math.abs(u)) * (v < 0 ? -1 : 1)
        u = fu
    }
    out[0] = u * 0.5 + 0.5
    out[1] = v * 0.5 + 0.5
}

/** The direction a point of the square stands for: `octEncode` backwards. A unit vector in `out[at .. at + 3)`. */
export function octDecode(u: number, v: number, out: Float32Array, at = 0): void {
    let x = u * 2 - 1
    let z = v * 2 - 1
    const y = 1 - Math.abs(x) - Math.abs(z)
    if (y < 0) {
        const fx = (1 - Math.abs(z)) * (x < 0 ? -1 : 1)
        z = (1 - Math.abs(x)) * (z < 0 ? -1 : 1)
        x = fx
    }
    const length = Math.hypot(x, y, z) || 1
    out[at] = x / length
    out[at + 1] = y / length
    out[at + 2] = z / length
}

/**
 * The texel that lies across an edge of the square. Leaving by one side of the folded octahedron comes back in on
 * the same side, mirrored. The GPU's copy of each tile carries a border of these so it can blend across the fold.
 */
export function octWrap(x: number, y: number): number {
    let tx = x
    let ty = y
    const last = DEPTH_SIDE - 1
    if (tx < 0 || tx > last) {
        tx = Math.min(last, Math.max(0, tx))
        ty = last - ty
    }
    if (ty < 0 || ty > last) {
        ty = Math.min(last, Math.max(0, ty))
        tx = last - tx
    }
    return ty * DEPTH_SIDE + tx
}

const uv = new Float32Array(2)

/**
 * How far probe `index` sees along the unit direction (x, y, z): the mean in `out[0]`, the mean of squares in
 * `out[1]`, blended between the four texels round the direction as a texture sampler would.
 */
export function probeDepth(grid: ProbeGrid, index: number, x: number, y: number, z: number, out: Float32Array): void {
    octEncode(x, y, z, uv)
    const tx = (uv[0] ?? 0) * DEPTH_SIDE - 0.5
    const ty = (uv[1] ?? 0) * DEPTH_SIDE - 0.5
    const x0 = Math.floor(tx)
    const y0 = Math.floor(ty)
    const fx = tx - x0
    const fy = ty - y0
    const base = index * DEPTH_FLOATS
    let mean = 0
    let meanSquare = 0
    for (let corner = 0; corner < 4; corner++) {
        const dx = corner & 1
        const dy = corner >> 1
        const weight = (dx === 1 ? fx : 1 - fx) * (dy === 1 ? fy : 1 - fy)
        const texel = base + octWrap(x0 + dx, y0 + dy) * 2
        mean += (grid.depth[texel] ?? 0) * weight
        meanSquare += (grid.depth[texel + 1] ?? 0) * weight
    }
    out[0] = mean
    out[1] = meanSquare
}

/**
 * Could a probe that sees `mean` far on average (with `meanSquare` the mean of the squares) see something
 * `distance` away? 1 when the thing is nearer than what the probe saw; otherwise the chance that it is still in view,
 * from how much the distances through that texel vary (Chebyshev's inequality, as in variance shadow maps), cubed
 * to cut the tail off.
 */
export function chanceSeen(mean: number, meanSquare: number, distance: number, spacingM: number): number {
    if (distance <= mean) {
        return 1
    }
    const least = MIN_SPREAD * spacingM
    const variance = Math.max(meanSquare - mean * mean, least * least)
    const beyond = distance - mean
    const chance = variance / (variance + beyond * beyond)
    return chance * chance * chance
}

const mixed = new Float32Array(SH_FLOATS)
const depthPair = new Float32Array(2)
const at = new Float32Array(3)

/** What `sampleProbes` did, for tests and the X-ray: the cell's first probe and each corner's final share. */
export interface ProbeBlend {
    /** Index of the cell's corner with the lowest x, y and z. */
    base: number
    /** Each corner's share, summing to 1. Corner c is a step along x if its bit 0 is set, y for bit 1, z for bit 2. */
    readonly weights: Float32Array
}

export function createProbeBlend(): ProbeBlend {
    return { base: 0, weights: new Float32Array(8) }
}

/**
 * The light arriving at the point (px, py, pz) on a surface with unit normal (nx, ny, nz): the eight probes round
 * it, blended. Written to `out[0..3)`.
 *
 * Step 1. Step off the surface a little, along the normal, so the surface does not hide itself from its probes.
 * Step 2. Find the cell: which probe is at its low corner, and how far across the cell the point is on each axis.
 * Step 3. Each corner starts with its trilinear share: near corners count for more.
 * Step 4, with `visibility`. A probe on the wrong side of the surface counts for less, and a probe that cannot see
 *         as far as the point counts for almost nothing.
 * Step 5. Mix the eight probes' spherical harmonics by share, and ask the mixture for its light on this normal.
 */
export function sampleProbes(
    grid: ProbeGrid,
    px: number,
    py: number,
    pz: number,
    nx: number,
    ny: number,
    nz: number,
    visibility: boolean,
    out: Float32Array,
    blend?: ProbeBlend,
): void {
    const s = grid.spacingM
    // Step 1.
    const qx = px + nx * NORMAL_BIAS * s
    const qy = py + ny * NORMAL_BIAS * s
    const qz = pz + nz * NORMAL_BIAS * s
    // Step 2.
    const gx = (qx - grid.originX) / s
    const gy = (qy - grid.originY) / s
    const gz = (qz - grid.originZ) / s
    const i0 = Math.min(grid.nx - 2, Math.max(0, Math.floor(gx)))
    const j0 = Math.min(grid.ny - 2, Math.max(0, Math.floor(gy)))
    const k0 = Math.min(grid.nz - 2, Math.max(0, Math.floor(gz)))
    const fx = Math.min(1, Math.max(0, gx - i0))
    const fy = Math.min(1, Math.max(0, gy - j0))
    const fz = Math.min(1, Math.max(0, gz - k0))

    mixed.fill(0)
    let total = 0
    for (let corner = 0; corner < 8; corner++) {
        const di = corner & 1
        const dj = (corner >> 1) & 1
        const dk = corner >> 2
        const index = probeIndex(grid, i0 + di, j0 + dj, k0 + dk)
        // Step 3.
        const trilinear = (di === 1 ? fx : 1 - fx) * (dj === 1 ? fy : 1 - fy) * (dk === 1 ? fz : 1 - fz)
        let weight = trilinear
        if (visibility) {
            // Step 4. A sliver of the plain share is kept so that a point no probe can see still gets an answer.
            probePosition(grid, index, at)
            const dx = qx - (at[0] ?? 0)
            const dy = qy - (at[1] ?? 0)
            const dz = qz - (at[2] ?? 0)
            const distance = Math.hypot(dx, dy, dz) || 1e-6
            const facing = (-(dx * nx + dy * ny + dz * nz) / distance + 1) * 0.5
            probeDepth(grid, index, dx / distance, dy / distance, dz / distance, depthPair)
            const seen = chanceSeen(depthPair[0] ?? 0, depthPair[1] ?? 0, distance, s)
            weight = trilinear * (facing * facing + 0.2) * seen + trilinear * 1e-4
        }
        // Step 5, first half.
        const from = index * SH_FLOATS
        for (let c = 0; c < SH_FLOATS; c++) {
            mixed[c] = (mixed[c] ?? 0) + (grid.sh[from + c] ?? 0) * weight
        }
        total += weight
        if (blend !== undefined) {
            blend.weights[corner] = weight
        }
    }
    const scale = total > 0 ? 1 / total : 0
    for (let c = 0; c < SH_FLOATS; c++) {
        mixed[c] = (mixed[c] ?? 0) * scale
    }
    shIrradiance(mixed, 0, nx, ny, nz, out)
    if (blend !== undefined) {
        blend.base = probeIndex(grid, i0, j0, k0)
        for (let corner = 0; corner < 8; corner++) {
            blend.weights[corner] = (blend.weights[corner] ?? 0) * scale
        }
    }
}
