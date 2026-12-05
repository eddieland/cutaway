/**
 * E6.18 Round the Corners: surface nets.
 *
 * E6.8 made a hill from a density field and drew it as blocks: a block is solid if the density at its center is
 * above a threshold. That throws most of the field away. The numbers do not only say "solid" or "air"; they say how
 * solid, and between a sample of +0.3 and a neighbor of -0.1 the surface is three quarters of the way along.
 *
 * Surface nets use that, in two steps:
 *
 *   1. Look at the grid's cells: the little cubes with a sample at each of their eight corners. A cell with corners
 *      on both sides of the surface is crossed by it, and gets ONE vertex. On each of the cell's edges that has one
 *      end solid and one end air, find where the surface crosses (by the two densities, as above). The vertex is the
 *      average of those crossings.
 *   2. Look at the grid's edges: the lines from a sample to its neighbor. An edge with one end solid and one end air
 *      pierces the surface, and gets ONE quad, joining the vertices of the four cells that share the edge.
 *
 * That is all. There is no table of cases, which is why this and not marching cubes. Leave out the averaging and put
 * every vertex in the middle of its cell, and the same quads draw the blocks again: the break-it switch.
 *
 * Here `field` is density minus the threshold, so the surface is where it is zero: positive is solid.
 */
import { HILL_X, HILL_Y, HILL_Z, hillIndex, writeKitSwatchUv } from '@cutaway/core'

/** Samples along each axis: E6.8's hill, one sample a block. */
export const SIZE_X = HILL_X
export const SIZE_Y = HILL_Y
export const SIZE_Z = HILL_Z
export const SAMPLES = SIZE_X * SIZE_Y * SIZE_Z
export const sampleIndex = hillIndex

export const THRESHOLD_STEPS = [-0.4, -0.3, -0.2, -0.1, 0, 0.1, 0.2, 0.3] as const
export const DEFAULT_THRESHOLD = 0

/** A cell's eight corners, as offsets from its lowest corner: x, y, z each 0 or 1. Corner c is bit 0 x, 1 y, 2 z. */
const CORNER_X = [0, 1, 0, 1, 0, 1, 0, 1] as const
const CORNER_Y = [0, 0, 1, 1, 0, 0, 1, 1] as const
const CORNER_Z = [0, 0, 0, 0, 1, 1, 1, 1] as const
/** A cell's twelve edges, as pairs of corners. */
const EDGES = [0, 1, 2, 3, 4, 5, 6, 7, 0, 2, 1, 3, 4, 6, 5, 7, 0, 4, 1, 5, 2, 6, 3, 7] as const

/**
 * The field the mesh is made from: density minus the threshold, and air all round the outside, so that the surface
 * closes at the diorama's sides instead of stopping there. Only the box of samples from (x0, y0, z0) up to but not
 * including (x1, y1, z1) is written.
 */
export function fillField(
    density: Float32Array,
    threshold: number,
    out: Float32Array,
    x0 = 0,
    y0 = 0,
    z0 = 0,
    x1 = SIZE_X,
    y1 = SIZE_Y,
    z1 = SIZE_Z,
): void {
    for (let y = y0; y < y1; y++) {
        for (let z = z0; z < z1; z++) {
            for (let x = x0; x < x1; x++) {
                const at = sampleIndex(x, y, z)
                const shell = x === 0 || y === 0 || z === 0 || x === SIZE_X - 1 || y === SIZE_Y - 1 || z === SIZE_Z - 1
                out[at] = shell ? -1 : density[at]! - threshold
            }
        }
    }
}

/** What one call of `surfaceNets` makes: vertices, and quads as four vertex numbers each. */
export interface NetMesh {
    vertexCount: number
    readonly positions: Float32Array
    quadCount: number
    readonly quads: Uint32Array
    /** Vertices of cells inside the box itself, leaving out the row of neighbors a box needs to finish its quads. */
    ownVertices: number
    /** How far those vertices are from the true surface, in blocks, added up: divide by `ownVertices` for the mean. */
    gapSum: number
    /** Which vertex each cell of the box (and the row before it) got, or -1. Scratch. */
    readonly cellVertex: Int32Array
}

/** Room for the mesh of a box of `nx` by `ny` by `nz` samples. */
export function createNetMesh(nx: number, ny: number, nz: number): NetMesh {
    const cells = (nx + 1) * (ny + 1) * (nz + 1)
    return {
        vertexCount: 0,
        positions: new Float32Array(cells * 3),
        quadCount: 0,
        quads: new Uint32Array(nx * ny * nz * 3 * 4),
        ownVertices: 0,
        gapSum: 0,
        cellVertex: new Int32Array(cells),
    }
}

const corner = new Float32Array(8)

/**
 * Step 1 for one cell, whose lowest corner is sample (cx, cy, cz). Returns false if the surface does not cross it.
 * Otherwise writes the cell's vertex to `out` at `at`, and returns how far that vertex is from the surface through
 * `gap`.
 */
export function cellVertex(
    field: Float32Array,
    cx: number,
    cy: number,
    cz: number,
    slide: boolean,
    out: Float32Array,
    at: number,
    gap: Float32Array,
): boolean {
    let solid = 0
    for (let c = 0; c < 8; c++) {
        const value = field[sampleIndex(cx + CORNER_X[c]!, cy + CORNER_Y[c]!, cz + CORNER_Z[c]!)]!
        corner[c] = value
        solid += value > 0 ? 1 : 0
    }
    if (solid === 0 || solid === 8) {
        return false
    }
    // The average of the crossings on the cell's edges. With `slide` off, the middle of the cell.
    let x = 0.5
    let y = 0.5
    let z = 0.5
    if (slide) {
        x = 0
        y = 0
        z = 0
        let crossings = 0
        for (let e = 0; e < 12; e++) {
            const a = EDGES[e * 2]!
            const b = EDGES[e * 2 + 1]!
            const va = corner[a]!
            const vb = corner[b]!
            if (va > 0 === vb > 0) {
                continue
            }
            // Where the density would be zero if it changed steadily from one end to the other.
            const t = va / (va - vb)
            x += CORNER_X[a] + (CORNER_X[b] - CORNER_X[a]) * t
            y += CORNER_Y[a] + (CORNER_Y[b] - CORNER_Y[a]) * t
            z += CORNER_Z[a] + (CORNER_Z[b] - CORNER_Z[a]) * t
            crossings += 1
        }
        x /= crossings
        y /= crossings
        z /= crossings
    }
    out[at] = cx + x
    out[at + 1] = cy + y
    out[at + 2] = cz + z

    // How far off is it? The field at the vertex, blended from the eight corners, over how fast the field changes
    // across the cell: a density turned into a distance.
    let value = 0
    let gx = 0
    let gy = 0
    let gz = 0
    for (let c = 0; c < 8; c++) {
        const wx = CORNER_X[c] === 1 ? x : 1 - x
        const wy = CORNER_Y[c] === 1 ? y : 1 - y
        const wz = CORNER_Z[c] === 1 ? z : 1 - z
        value += corner[c]! * wx * wy * wz
        gx += (corner[c]! * (CORNER_X[c] === 1 ? 1 : -1)) / 4
        gy += (corner[c]! * (CORNER_Y[c] === 1 ? 1 : -1)) / 4
        gz += (corner[c]! * (CORNER_Z[c] === 1 ? 1 : -1)) / 4
    }
    gap[0] = Math.abs(value) / (Math.hypot(gx, gy, gz) || 1)
    return true
}

const gapOut = new Float32Array(1)
/** For an edge along x, y or z: the other two axes, in the order that turns counterclockwise seen from its far end. */
const SIDE_B = [1, 2, 0] as const
const SIDE_C = [2, 0, 1] as const
const step = new Int32Array(3)

/**
 * Mesh the box of samples from (x0, y0, z0) up to but not including (x1, y1, z1). A box makes the quads of the
 * edges that start in it, and for those it needs the vertices of its own cells and of the row of cells before it
 * on each axis. Two boxes side by side compute those shared vertices alike, so their meshes meet.
 */
export function surfaceNets(
    field: Float32Array,
    x0: number,
    y0: number,
    z0: number,
    x1: number,
    y1: number,
    z1: number,
    slide: boolean,
    out: NetMesh,
): void {
    const nx = x1 - x0 + 1
    const ny = y1 - y0 + 1
    out.vertexCount = 0
    out.quadCount = 0
    out.ownVertices = 0
    out.gapSum = 0
    const local = (x: number, y: number, z: number): number => ((z - z0 + 1) * ny + (y - y0 + 1)) * nx + (x - x0 + 1)

    // Step 1: a vertex for every crossed cell.
    for (let cz = z0 - 1; cz < z1; cz++) {
        for (let cy = y0 - 1; cy < y1; cy++) {
            for (let cx = x0 - 1; cx < x1; cx++) {
                const at = local(cx, cy, cz)
                out.cellVertex[at] = -1
                const inside = cx >= 0 && cy >= 0 && cz >= 0 && cx < SIZE_X - 1 && cy < SIZE_Y - 1 && cz < SIZE_Z - 1
                if (!inside || !cellVertex(field, cx, cy, cz, slide, out.positions, out.vertexCount * 3, gapOut)) {
                    continue
                }
                out.cellVertex[at] = out.vertexCount
                out.vertexCount += 1
                if (cx >= x0 && cy >= y0 && cz >= z0) {
                    out.ownVertices += 1
                    out.gapSum += gapOut[0]!
                }
            }
        }
    }

    // Step 2: a quad for every edge with one end solid and one end air.
    for (let z = z0; z < z1; z++) {
        for (let y = y0; y < y1; y++) {
            for (let x = x0; x < x1; x++) {
                const here = field[sampleIndex(x, y, z)]! > 0
                // The three edges that start here: to the next sample along x, along y and along z.
                if (x + 1 < SIZE_X && field[sampleIndex(x + 1, y, z)]! > 0 !== here) {
                    writeQuad(out, local, x, y, z, 0, here)
                }
                if (y + 1 < SIZE_Y && field[sampleIndex(x, y + 1, z)]! > 0 !== here) {
                    writeQuad(out, local, x, y, z, 1, here)
                }
                if (z + 1 < SIZE_Z && field[sampleIndex(x, y, z + 1)]! > 0 !== here) {
                    writeQuad(out, local, x, y, z, 2, here)
                }
            }
        }
    }
}

/** The quad of the edge that leaves sample (x, y, z) along `axis`: the four cells round the edge, in order. */
function writeQuad(
    out: NetMesh,
    local: (x: number, y: number, z: number) => number,
    x: number,
    y: number,
    z: number,
    axis: number,
    solidHere: boolean,
): void {
    const b = SIDE_B[axis]!
    const c = SIDE_C[axis]!
    const at = out.quadCount * 4
    for (let k = 0; k < 4; k++) {
        // Round the edge: back on both other axes, forward on one, on neither, forward on the other.
        step.fill(0)
        step[b] = k === 0 || k === 3 ? -1 : 0
        step[c] = k === 0 || k === 1 ? -1 : 0
        // The quad faces from solid to air: counterclockwise as written if the solid end is this one.
        const slot = solidHere ? k : 3 - k
        out.quads[at + slot] = out.cellVertex[local(x + step[0]!, y + step[1]!, z + step[2]!)]!
    }
    out.quadCount += 1
}

/** A net's quads as loose triangles, three vertices each, so that every facet is flat-shaded and one color. */
export interface Facets {
    vertices: number
    readonly position: Float32Array
    readonly normal: Float32Array
    readonly uv: Float32Array
}

export function createFacets(quadCapacity: number): Facets {
    return {
        vertices: 0,
        position: new Float32Array(quadCapacity * 18),
        normal: new Float32Array(quadCapacity * 18),
        uv: new Float32Array(quadCapacity * 12),
    }
}

const TRIANGLES = [0, 1, 2, 0, 2, 3] as const

/** Two triangles a quad. A facet that faces up is grass, one that faces down is moss, and the rest is rock. */
export function writeFacets(net: NetMesh, out: Facets): void {
    const p = net.positions
    let v = 0
    for (let q = 0; q < net.quadCount; q++) {
        for (let t = 0; t < 2; t++) {
            for (let k = 0; k < 3; k++) {
                const from = net.quads[q * 4 + TRIANGLES[t * 3 + k]!]! * 3
                out.position[(v + k) * 3] = p[from]!
                out.position[(v + k) * 3 + 1] = p[from + 1]!
                out.position[(v + k) * 3 + 2] = p[from + 2]!
            }
            const a = v * 3
            const o = out.position
            const ux = o[a + 3]! - o[a]!
            const uy = o[a + 4]! - o[a + 1]!
            const uz = o[a + 5]! - o[a + 2]!
            const wx = o[a + 6]! - o[a]!
            const wy = o[a + 7]! - o[a + 1]!
            const wz = o[a + 8]! - o[a + 2]!
            const nx = uy * wz - uz * wy
            const ny = uz * wx - ux * wz
            const nz = ux * wy - uy * wx
            const length = Math.hypot(nx, ny, nz) || 1
            const up = ny / length
            const heightShade = 0.25 + 0.4 * (1 - o[a + 1]! / SIZE_Y)
            for (let k = 0; k < 3; k++) {
                out.normal[(v + k) * 3] = nx / length
                out.normal[(v + k) * 3 + 1] = up
                out.normal[(v + k) * 3 + 2] = nz / length
                if (up > 0.6) {
                    writeKitSwatchUv(out.uv, (v + k) * 2, 'grass', 0.3)
                } else if (up < -0.35) {
                    writeKitSwatchUv(out.uv, (v + k) * 2, 'olive', 0.7)
                } else {
                    writeKitSwatchUv(out.uv, (v + k) * 2, 'rock', heightShade)
                }
            }
            v += 3
        }
    }
    out.vertices = v
}

/** The field between samples: the eight round the point, blended. Outside the grid it is air. */
export function sampleField(field: Float32Array, x: number, y: number, z: number): number {
    const x0 = Math.floor(x)
    const y0 = Math.floor(y)
    const z0 = Math.floor(z)
    if (x0 < 0 || y0 < 0 || z0 < 0 || x0 >= SIZE_X - 1 || y0 >= SIZE_Y - 1 || z0 >= SIZE_Z - 1) {
        return -1
    }
    let value = 0
    for (let c = 0; c < 8; c++) {
        const wx = CORNER_X[c] === 1 ? x - x0 : 1 - (x - x0)
        const wy = CORNER_Y[c] === 1 ? y - y0 : 1 - (y - y0)
        const wz = CORNER_Z[c] === 1 ? z - z0 : 1 - (z - z0)
        value += field[sampleIndex(x0 + CORNER_X[c]!, y0 + CORNER_Y[c]!, z0 + CORNER_Z[c]!)]! * wx * wy * wz
    }
    return value
}

/**
 * Where a line of sight (origin then direction, six numbers) first enters the rock: three numbers into `out`.
 * Walks along the line a third of a block at a time. Returns false if it never does.
 */
export function pickSurface(field: Float32Array, sight: Float32Array, reachM: number, out: Float32Array): boolean {
    for (let t = 0; t < reachM; t += 0.33) {
        const x = sight[0]! + sight[3]! * t
        const y = sight[1]! + sight[4]! * t
        const z = sight[2]! + sight[5]! * t
        if (sampleField(field, x, y, z) > 0) {
            out[0] = x
            out[1] = y
            out[2] = z
            return true
        }
    }
    return false
}

/**
 * The brush: add `amount` of density at (x, y, z), fading to nothing `radius` blocks away. A negative amount digs.
 * Density, not blocks: the surface moves a little with each touch. Writes the box of samples it changed to `box`
 * as x0, y0, z0, x1, y1, z1.
 */
export function brush(
    density: Float32Array,
    x: number,
    y: number,
    z: number,
    radius: number,
    amount: number,
    box: Int32Array,
): void {
    box[0] = Math.max(0, Math.floor(x - radius))
    box[1] = Math.max(0, Math.floor(y - radius))
    box[2] = Math.max(0, Math.floor(z - radius))
    box[3] = Math.min(SIZE_X, Math.ceil(x + radius) + 1)
    box[4] = Math.min(SIZE_Y, Math.ceil(y + radius) + 1)
    box[5] = Math.min(SIZE_Z, Math.ceil(z + radius) + 1)
    for (let sy = box[1]; sy < box[4]; sy++) {
        for (let sz = box[2]; sz < box[5]; sz++) {
            for (let sx = box[0]; sx < box[3]; sx++) {
                const near = 1 - Math.hypot(sx - x, sy - y, sz - z) / radius
                if (near > 0) {
                    density[sampleIndex(sx, sy, sz)]! += amount * near * near
                }
            }
        }
    }
}
