/**
 * One column of the voxel world, generated and written out ready for the GPU. E3.6 Infinite is the exhibit that
 * teaches it; it moved here when E6.16 Bigger Than a Chunk became the second to generate columns.
 */
import { FLOATS_PER_VERTEX } from './baked.ts'
import { QUAD_STRIDE, QuadList, greedyQuads, writeQuadCorners } from './greedy.ts'
import { BLOCK_UV, CHUNK, PADDED, TERRAIN_GAIN, VOXEL_FACES, blockUvAt, fillChunk } from './voxel.ts'

/** Voxel chunks stacked in one column (E6.3's world is two chunks tall). */
export const COLUMN_CHUNKS = 2
/** Quads in one upload slice. A slice is one mesh, uploaded in one go (D24). */
export const SLICE_QUADS = 512

/** Working memory for one generator. A worker keeps one; nothing is allocated per block. */
export interface ColumnScratch {
    readonly blocks: Uint8Array
    readonly quads: QuadList
    readonly corners: Float32Array
}

export function createColumnScratch(): ColumnScratch {
    return { blocks: new Uint8Array(PADDED ** 3), quads: new QuadList(), corners: new Float32Array(12) }
}

/**
 * What a caller may add to a chunk's blocks after the terrain is in and before the surface is found: E6.16's
 * structures. It is given the padded blocks of voxel chunk (cx, cy, cz), border included, and must write the
 * border as well, from the same function of position, or the chunk's edge faces will be wrong.
 */
export type ColumnBuilder = (blocks: Uint8Array, cx: number, cy: number, cz: number) => void

/** The first number of a column's bytes, so that anything else is refused. */
export const COLUMN_MAGIC = 0x15c01
export const COLUMN_HEADER_INTS = 5

/**
 * Step 1. Generate one column: everything the GPU needs to draw chunk (cx, cz), from nothing
 * but the seed and where the chunk is.
 *
 * This is the whole Worlds wing in one function. The blocks come from the terrain function
 * (E6.1's hash, E6.2's octaves, E6.3's `fillChunk`). The surface is found and merged into
 * rectangles (E6.3, then E6.4's `greedyQuads`). The rectangles are written out as vertices, cut
 * into slices small enough to upload inside a frame's budget.
 *
 * `gain` is the terrain's roughness, one constant of the function. E6.17 changes it to show what a generator
 * update does to a save.
 *
 * It needs nothing from the neighboring chunks, because `fillChunk` computes the border from
 * the same function. So any chunk can be made at any time, in any order, on any thread, and
 * made again later, identically, after it has been thrown away. That property is what lets a
 * streamer treat it like a file.
 *
 * The result is one buffer, so it crosses from a worker to the main thread without a copy:
 *
 *   five whole numbers   a tag, slices, quads, faces before merging, height of the tallest block
 *   one per slice        quads in that slice
 *   per slice            vertices (position, normal, uv: 8 floats), then indices (16-bit)
 */
export function generateColumn(
    seed: number,
    cx: number,
    cz: number,
    scratch: ColumnScratch,
    build?: ColumnBuilder,
    gain = TERRAIN_GAIN,
): ArrayBuffer {
    const { blocks, quads, corners } = scratch
    // The blocks, and their surface as merged rectangles, one voxel chunk at a time going up.
    quads.clear()
    let faces = 0
    const firstQuadOf = [0, 0, 0]
    for (let cy = 0; cy < COLUMN_CHUNKS; cy++) {
        fillChunk(seed, cx, cy, cz, blocks, gain)
        build?.(blocks, cx, cy, cz)
        faces += greedyQuads(blocks, true, false, quads)
        firstQuadOf[cy + 1] = quads.count
    }
    const total = quads.count
    const slices = Math.ceil(total / SLICE_QUADS)

    // How big the buffer has to be: the header, then each slice's vertices and indices.
    const headerBytes = (COLUMN_HEADER_INTS + slices) * 4
    let bytes = headerBytes
    for (let s = 0; s < slices; s++) {
        bytes += columnSliceBytes(Math.min(SLICE_QUADS, total - s * SLICE_QUADS))
    }
    const buffer = new ArrayBuffer(bytes)
    const header = new Int32Array(buffer, 0, COLUMN_HEADER_INTS + slices)
    header[0] = COLUMN_MAGIC
    header[1] = slices
    header[2] = total
    header[3] = faces

    let at = headerBytes
    let highest = 0
    for (let s = 0; s < slices; s++) {
        const count = Math.min(SLICE_QUADS, total - s * SLICE_QUADS)
        header[COLUMN_HEADER_INTS + s] = count
        const vertices = new Float32Array(buffer, at, count * 4 * FLOATS_PER_VERTEX)
        const indices = new Uint16Array(buffer, at + vertices.byteLength, count * 6)
        for (let i = 0; i < count; i++) {
            const q = s * SLICE_QUADS + i
            const face = quads.data[q * QUAD_STRIDE] ?? 0
            const block = quads.data[q * QUAD_STRIDE + 6] ?? 0
            // Positions are relative to the column's corner on the ground: x and z run 0 to 32.
            const baseY = q >= (firstQuadOf[1] ?? 0) ? CHUNK : 0
            writeQuadCorners(quads.data, q, 0, baseY, 0, corners, 0)
            const n = VOXEL_FACES[face]?.n ?? VOXEL_FACES[0].n
            const uv = blockUvAt(block, face)
            for (let c = 0; c < 4; c++) {
                const v = (i * 4 + c) * FLOATS_PER_VERTEX
                vertices[v] = corners[c * 3] ?? 0
                vertices[v + 1] = corners[c * 3 + 1] ?? 0
                vertices[v + 2] = corners[c * 3 + 2] ?? 0
                vertices[v + 3] = n[0]
                vertices[v + 4] = n[1]
                vertices[v + 5] = n[2]
                vertices[v + 6] = BLOCK_UV[uv] ?? 0
                vertices[v + 7] = BLOCK_UV[uv + 1] ?? 0
                highest = Math.max(highest, corners[c * 3 + 1] ?? 0)
            }
            indices.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3], i * 6)
        }
        at += columnSliceBytes(count)
    }
    header[4] = highest
    return buffer
}

/** Bytes one slice of `quads` quads takes: its vertices, then its indices, which are a multiple of four bytes. */
export function columnSliceBytes(quads: number): number {
    return quads * 4 * FLOATS_PER_VERTEX * 4 + quads * 6 * 2
}

/** How many faces a column had before merging: what E6.3 would have drawn. Read from its header. */
export function columnFaces(bytes: ArrayBuffer): number {
    return new Int32Array(bytes, 0, COLUMN_HEADER_INTS)[3] ?? 0
}
