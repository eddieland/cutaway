/**
 * E15 Infinite: a world with no edge, generated chunk by chunk as you travel.
 *
 * Streaming is scheduling and budgets, whatever the source. E12 The Conveyor streams a world
 * that was baked into files: its streamer asks a *transport* for a chunk and gets bytes back
 * some time later. The streamer never asks where the bytes came from. So here a function that
 * makes the chunk stands where the network stood, and nothing else changes: the same
 * priorities, the same two radii, the same concurrency cap, the same cancellation, the same
 * memory budget and least-recently-used eviction, the same sliced upload.
 *
 * The rules are E12's and live in packages/stream/src/policy.ts. The swap is twenty lines in
 * packages/stream/src/generator.ts: a transport whose `fetch` calls a generator. This file is
 * the generator, and the numbers this exhibit picks:
 *
 *   generateColumn   make one chunk of the world from nothing but the seed and its position
 *   parseColumn      read the result back as upload slices
 *   applySettings    what the break-it switch changes
 *
 * A note on `!`: TypeScript cannot prove a typed-array index is in range, so reads are marked
 * with `!`. It means "this index exists" and costs nothing at run time.
 */
import {
    BLOCK_UV,
    CHUNK,
    FLOATS_PER_VERTEX,
    PADDED,
    QUAD_STRIDE,
    QuadList,
    VOXEL_FACES,
    blockUvAt,
    fillChunk,
    greedyQuads,
    writeQuadCorners,
} from '@cutaway/core'
import type { ChunkPart, DecodedChunk, StreamPolicy } from '@cutaway/stream'

/** A streamed chunk is a column of the voxel world: 32 x 32 blocks of ground, 64 blocks tall. */
export const COLUMN_M = CHUNK
/** Voxel chunks stacked in one column (E52's world is two chunks tall). */
export const COLUMN_CHUNKS = 2
/** Quads in one upload slice. A slice is one mesh, uploaded in one go (D24). */
export const SLICE_QUADS = 512

/** Chunks nearer than this (by effective distance) are generated. Fog ends well inside it. */
export const LOAD_RADIUS_M = 96
/** Chunks nearer than this are kept: 1.5 times the load radius, as in E12, so the load region fits at full lean. */
export const KEEP_RADIUS_M = 144
export const HEADING_LEAN = 0.3
/**
 * What the memory budget charges for a chunk. A generated chunk's size is not known until it
 * has been made, and the budget has to plan before that, so every chunk is charged the same:
 * what the heaviest weighs on this terrain. A typical one is two thirds of that.
 */
export const COLUMN_BUDGET_BYTES = 96 * 1024

/** Working memory for one generator. A worker keeps one; nothing is allocated per block. */
export interface ColumnScratch {
    readonly blocks: Uint8Array
    readonly quads: QuadList
    readonly corners: Float32Array
}

export function createColumnScratch(): ColumnScratch {
    return { blocks: new Uint8Array(PADDED ** 3), quads: new QuadList(), corners: new Float32Array(12) }
}

/** The first number of a column's bytes, so that anything else is refused. */
const MAGIC = 0x15c01
const HEADER_INTS = 5

/**
 * Step 1. Generate one column: everything the GPU needs to draw chunk (cx, cz), from nothing
 * but the seed and where the chunk is.
 *
 * This is the whole Worlds wing in one function. The blocks come from the terrain function
 * (E50's hash, E51's octaves, E52's `fillChunk`). The surface is found and merged into
 * rectangles (E52, then E53's `greedyQuads`). The rectangles are written out as vertices, cut
 * into slices small enough to upload inside a frame's budget.
 *
 * It needs nothing from the neighbouring chunks, because `fillChunk` computes the border from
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
export function generateColumn(seed: number, cx: number, cz: number, scratch: ColumnScratch): ArrayBuffer {
    const { blocks, quads, corners } = scratch
    // The blocks, and their surface as merged rectangles, one voxel chunk at a time going up.
    quads.clear()
    let faces = 0
    const firstQuadOf = [0, 0, 0]
    for (let cy = 0; cy < COLUMN_CHUNKS; cy++) {
        fillChunk(seed, cx, cy, cz, blocks)
        faces += greedyQuads(blocks, true, false, quads)
        firstQuadOf[cy + 1] = quads.count
    }
    const total = quads.count
    const slices = Math.ceil(total / SLICE_QUADS)

    // How big the buffer has to be: the header, then each slice's vertices and indices.
    const headerBytes = (HEADER_INTS + slices) * 4
    let bytes = headerBytes
    for (let s = 0; s < slices; s++) {
        bytes += sliceBytes(Math.min(SLICE_QUADS, total - s * SLICE_QUADS))
    }
    const buffer = new ArrayBuffer(bytes)
    const header = new Int32Array(buffer, 0, HEADER_INTS + slices)
    header[0] = MAGIC
    header[1] = slices
    header[2] = total
    header[3] = faces

    let at = headerBytes
    let highest = 0
    for (let s = 0; s < slices; s++) {
        const count = Math.min(SLICE_QUADS, total - s * SLICE_QUADS)
        header[HEADER_INTS + s] = count
        const vertices = new Float32Array(buffer, at, count * 4 * FLOATS_PER_VERTEX)
        const indices = new Uint16Array(buffer, at + vertices.byteLength, count * 6)
        for (let i = 0; i < count; i++) {
            const q = s * SLICE_QUADS + i
            const face = quads.data[q * QUAD_STRIDE]!
            const block = quads.data[q * QUAD_STRIDE + 6]!
            // Positions are relative to the column's corner on the ground: x and z run 0 to 32.
            const baseY = q >= firstQuadOf[1]! ? CHUNK : 0
            writeQuadCorners(quads.data, q, 0, baseY, 0, corners, 0)
            const n = VOXEL_FACES[face]!.n
            const uv = blockUvAt(block, face)
            for (let c = 0; c < 4; c++) {
                const v = (i * 4 + c) * FLOATS_PER_VERTEX
                vertices[v] = corners[c * 3]!
                vertices[v + 1] = corners[c * 3 + 1]!
                vertices[v + 2] = corners[c * 3 + 2]!
                vertices[v + 3] = n[0]
                vertices[v + 4] = n[1]
                vertices[v + 5] = n[2]
                vertices[v + 6] = BLOCK_UV[uv]!
                vertices[v + 7] = BLOCK_UV[uv + 1]!
                highest = Math.max(highest, corners[c * 3 + 1]!)
            }
            indices.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3], i * 6)
        }
        at += sliceBytes(count)
    }
    header[4] = highest
    return buffer
}

/** Bytes one slice of `quads` quads takes: its vertices, then its indices, which are a multiple of four bytes. */
function sliceBytes(quads: number): number {
    return quads * 4 * FLOATS_PER_VERTEX * 4 + quads * 6 * 2
}

/**
 * Step 2. Read a column back: this is the streamer's "decode" stage, and there is nothing to
 * decode. The slices are views into the buffer the generator filled, so it takes no time and
 * can run on the main thread. (E12's decode expands a recipe and bakes shadows: real work,
 * and it has a worker pool of its own.)
 */
export function parseColumn(bytes: ArrayBuffer, cx: number, cz: number): DecodedChunk {
    const tag = new Int32Array(bytes, 0, HEADER_INTS)
    if (tag[0] !== MAGIC) {
        throw new Error(`chunk ${cx},${cz} is not a generated column`)
    }
    const slices = tag[1]!
    const header = new Int32Array(bytes, 0, HEADER_INTS + slices)
    const parts: ChunkPart[] = []
    let at = header.byteLength
    for (let s = 0; s < slices; s++) {
        const count = header[HEADER_INTS + s]!
        const vertices = new Float32Array(bytes, at, count * 4 * FLOATS_PER_VERTEX)
        const indices = new Uint16Array(bytes, at + vertices.byteLength, count * 6)
        parts.push({ vertices, indices })
        at += sliceBytes(count)
    }
    return {
        cx,
        cz,
        district: 0,
        parts,
        vertexCount: header[2]! * 4,
        triangleCount: header[2]! * 2,
        bytes: bytes.byteLength - header.byteLength,
        heightM: header[4]!,
    }
}

/** How many faces a column had before merging: what E52 would have drawn. Read from its header. */
export function columnFaces(bytes: ArrayBuffer): number {
    return new Int32Array(bytes, 0, HEADER_INTS)[3]!
}

export interface InfiniteSettings {
    /** The break-it switch. Off: chunks are generated on the main thread, inside the frame. */
    readonly workerGeneration: boolean
    /** Workers in the pool. */
    readonly workers: number
    readonly memoryBudgetMb: number
}

/** Write the exhibit's settings into the streamer's policy. Called every frame. */
export function applySettings(policy: StreamPolicy, settings: InfiniteSettings): void {
    policy.chunkSizeM = COLUMN_M
    policy.loadRadiusM = LOAD_RADIUS_M
    policy.keepRadiusM = KEEP_RADIUS_M
    policy.headingWeight = HEADING_LEAN
    // The concurrency cap was the number of requests on the network. Here it is the number of
    // chunks being generated at once, so it is the number of workers: one more would only wait
    // in the pool's queue, where the streamer can no longer put a nearer chunk ahead of it.
    //
    // Break it: the same schedule with no workers. The cap still lets that many chunks start in
    // one tick, and now each is generated there and then, in the middle of the frame.
    policy.maxConcurrent = settings.workers
    policy.memoryBudgetBytes = settings.memoryBudgetMb * 1024 * 1024
}
