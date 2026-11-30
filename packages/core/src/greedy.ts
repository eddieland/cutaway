import { AIR, CHUNK, PADDED } from './voxel.ts'

/**
 * Greedy meshing: neighbouring faces that look the same merge into one large rectangle.
 * E53 Bigger Quads is the exhibit that teaches it; E15 Infinite builds every chunk with it.
 *
 * E52 builds one square per visible face. On flat ground that is a grid of identical squares,
 * and a grid of identical squares is one rectangle that has been cut up for no reason. So:
 *
 *   1. Take one direction, say "up", and one layer of the chunk. Write down, for each of its
 *      32 x 32 cells, whether a face looking up is visible there and what it looks like. That
 *      sheet is the *mask* (`buildFaceMask`).
 *   2. Cover the mask with as few rectangles as a simple rule finds: start at the first cell
 *      not yet covered, grow right while the cells look the same, then grow down while the
 *      whole row still matches. Cross those cells off and go again (`mergeMask`).
 *   3. Do that for all 32 layers in all six directions (`greedyQuads`).
 *
 * "Greedy" is the rule in step 2: each rectangle takes all it can at once and never gives any
 * back. It does not find the fewest rectangles possible, only few, quickly.
 *
 * A quad is seven small numbers: face, layer, u, v, w, h, block. `face` is the direction, in
 * `VOXEL_FACES` order. The face looks along axis d = face >> 1 (x, y or z); u and v are the
 * two other axes, in the order that keeps (u, v, d) right-handed.
 */

/** Numbers per quad in a `QuadList`. */
export const QUAD_STRIDE = 7

/** A growing list of quads, kept flat so a worker can hand it over without copying. */
export class QuadList {
    data = new Uint8Array(QUAD_STRIDE * 1024)
    count = 0

    clear(): void {
        this.count = 0
    }

    push(face: number, layer: number, u: number, v: number, w: number, h: number, block: number): void {
        const at = this.count * QUAD_STRIDE
        if (at + QUAD_STRIDE > this.data.length) {
            const grown = new Uint8Array(this.data.length * 2)
            grown.set(this.data)
            this.data = grown
        }
        const data = this.data
        data[at] = face
        data[at + 1] = layer
        data[at + 2] = u
        data[at + 3] = v
        data[at + 4] = w
        data[at + 5] = h
        data[at + 6] = block
        this.count += 1
    }
}

/** How far apart neighbours along x, y and z sit in a padded chunk array (see `paddedIndex`). */
const STRIDE = [1, PADDED * PADDED, PADDED] as const
/** The array index of block (0, 0, 0). */
const ORIGIN = PADDED * PADDED + PADDED + 1

/**
 * Step 1. The mask for one direction and one layer: for each cell, the kind of the block
 * whose face is visible there, or AIR where no face is.
 *
 * A face is visible exactly when E52 says so: the block is solid and the block beyond it, in
 * the direction the face looks, is air. Returns how many faces the mask holds.
 */
export function buildFaceMask(blocks: Uint8Array, face: number, layer: number, mask: Uint8Array): number {
    const d = face >> 1
    const beyond = (face & 1) === 0 ? (STRIDE[d] ?? 0) : -(STRIDE[d] ?? 0)
    const stepU = STRIDE[(d + 1) % 3] ?? 0
    const stepV = STRIDE[(d + 2) % 3] ?? 0
    const first = ORIGIN + layer * (STRIDE[d] ?? 0)
    let faces = 0
    for (let v = 0; v < CHUNK; v++) {
        for (let u = 0; u < CHUNK; u++) {
            const at = first + u * stepU + v * stepV
            const block = blocks[at] ?? AIR
            const visible = block !== AIR && blocks[at + beyond] === AIR
            mask[v * CHUNK + u] = visible ? block : AIR
            faces += visible ? 1 : 0
        }
    }
    return faces
}

/**
 * Step 2. Cover a mask with rectangles, and add each to `out` as a quad.
 *
 * `mergeColours` is the question of what "looks the same" means. Off, two faces merge only
 * if their blocks are the same kind. On, any two faces merge, and the rectangle takes the
 * colour of its first cell: fewer quads, and the wrong picture.
 *
 * With `greedy` off nothing grows: every face is its own 1 x 1 quad, which is E52's mesh.
 * The mask is used up: every cell is AIR afterwards.
 */
export function mergeMask(
    mask: Uint8Array,
    face: number,
    layer: number,
    greedy: boolean,
    mergeColours: boolean,
    out: QuadList,
): void {
    for (let v = 0; v < CHUNK; v++) {
        for (let u = 0; u < CHUNK; u++) {
            const block = mask[v * CHUNK + u] ?? AIR
            if (block === AIR) {
                continue
            }
            let w = 1
            let h = 1
            if (greedy) {
                // Grow right while the next cell looks the same.
                while (u + w < CHUNK && matches(mask[v * CHUNK + u + w] ?? AIR, block, mergeColours)) {
                    w += 1
                }
                // Grow down while every cell of the next row does.
                while (v + h < CHUNK && rowMatches(mask, u, v + h, w, block, mergeColours)) {
                    h += 1
                }
            }
            // Cross the rectangle off, so no later one covers it again.
            for (let row = v; row < v + h; row++) {
                mask.fill(AIR, row * CHUNK + u, row * CHUNK + u + w)
            }
            out.push(face, layer, u, v, w, h, block)
        }
    }
}

function matches(cell: number, block: number, mergeColours: boolean): boolean {
    return mergeColours ? cell !== AIR : cell === block
}

function rowMatches(mask: Uint8Array, u: number, v: number, w: number, block: number, mergeColours: boolean): boolean {
    for (let i = 0; i < w; i++) {
        if (!matches(mask[v * CHUNK + u + i] ?? AIR, block, mergeColours)) {
            return false
        }
    }
    return true
}

const scratchMask = new Uint8Array(CHUNK * CHUNK)

/**
 * Step 3. Every layer, in every direction. `blocks` is a padded chunk, as `fillChunk` leaves
 * it. The quads are added to `out`. Returns how many faces they cover between them: what E52
 * would have built.
 */
export function greedyQuads(blocks: Uint8Array, greedy: boolean, mergeColours: boolean, out: QuadList): number {
    let faces = 0
    for (let face = 0; face < 6; face++) {
        for (let layer = 0; layer < CHUNK; layer++) {
            const inLayer = buildFaceMask(blocks, face, layer, scratchMask)
            if (inLayer > 0) {
                mergeMask(scratchMask, face, layer, greedy, mergeColours, out)
                faces += inLayer
            }
        }
    }
    return faces
}

/**
 * The four corners of quad `q`, anticlockwise seen from outside, as twelve numbers written to
 * `out` at `at`. (ox, oy, oz) is added to each: the chunk's corner in whatever space the
 * caller wants.
 */
export function writeQuadCorners(
    quads: Uint8Array,
    q: number,
    ox: number,
    oy: number,
    oz: number,
    out: Float32Array,
    at: number,
): void {
    const i = q * QUAD_STRIDE
    const face = quads[i] ?? 0
    const d = face >> 1
    const outward = (face & 1) === 0
    const u = quads[i + 2] ?? 0
    const v = quads[i + 3] ?? 0
    const w = quads[i + 4] ?? 0
    const h = quads[i + 5] ?? 0
    // A face that looks along +d sits on the far side of its layer of blocks.
    const depth = (quads[i + 1] ?? 0) + (outward ? 1 : 0)
    const axisU = (d + 1) % 3
    const axisV = (d + 2) % 3
    for (let corner = 0; corner < 4; corner++) {
        // Round the rectangle: (0,0) (w,0) (w,h) (0,h). Looking the other way, the other way round.
        const far = corner === 1 || corner === 2
        const high = corner >= 2
        const alongU = (outward ? far : corner === 2 || corner === 3) ? w : 0
        const alongV = (outward ? high : corner === 1 || corner === 2) ? h : 0
        const base = at + corner * 3
        out[base] = ox
        out[base + 1] = oy
        out[base + 2] = oz
        out[base + d] = (out[base + d] ?? 0) + depth
        out[base + axisU] = (out[base + axisU] ?? 0) + u + alongU
        out[base + axisV] = (out[base + axisV] ?? 0) + v + alongV
    }
}

/** Corners along one side of a chunk: one more than its blocks. */
const POINTS = CHUNK + 1
const cornerMarks = new Uint8Array(POINTS ** 3)
const cornerScratch = new Float32Array(12)

/**
 * Count the T-junctions in a chunk's quads: places where a corner of one quad sits part-way
 * along an edge of another.
 *
 * This is greedy meshing's failure mode. Two triangles that share a whole edge are filled
 * without a gap, because the GPU rounds both the same way. Where one long edge runs beside two
 * short ones, the long edge has no vertex at the join, and rounding may leave a pixel of
 * background showing through: a crack. E52's mesh has none, since every face's corners are
 * its neighbours' corners.
 */
export function countTJunctions(quads: Uint8Array, count: number): number {
    cornerMarks.fill(0)
    for (let q = 0; q < count; q++) {
        writeQuadCorners(quads, q, 0, 0, 0, cornerScratch, 0)
        for (let c = 0; c < 12; c += 3) {
            cornerMarks[pointIndex(cornerScratch[c] ?? 0, cornerScratch[c + 1] ?? 0, cornerScratch[c + 2] ?? 0)] = 1
        }
    }
    let junctions = 0
    for (let q = 0; q < count; q++) {
        writeQuadCorners(quads, q, 0, 0, 0, cornerScratch, 0)
        for (let c = 0; c < 4; c++) {
            const a = c * 3
            const b = ((c + 1) % 4) * 3
            const ax = cornerScratch[a] ?? 0
            const ay = cornerScratch[a + 1] ?? 0
            const az = cornerScratch[a + 2] ?? 0
            const dx = Math.sign((cornerScratch[b] ?? 0) - ax)
            const dy = Math.sign((cornerScratch[b + 1] ?? 0) - ay)
            const dz = Math.sign((cornerScratch[b + 2] ?? 0) - az)
            const length =
                Math.abs((cornerScratch[b] ?? 0) - ax) +
                Math.abs((cornerScratch[b + 1] ?? 0) - ay) +
                Math.abs((cornerScratch[b + 2] ?? 0) - az)
            // Every whole-number point strictly between the edge's two ends.
            for (let step = 1; step < length; step++) {
                junctions += cornerMarks[pointIndex(ax + dx * step, ay + dy * step, az + dz * step)] ?? 0
            }
        }
    }
    return junctions
}

function pointIndex(x: number, y: number, z: number): number {
    return (y * POINTS + z) * POINTS + x
}
