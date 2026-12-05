import { COLUMN_HEADER_INTS, COLUMN_MAGIC, FLOATS_PER_VERTEX, columnSliceBytes } from '@cutaway/core'

import type { ChunkPart, DecodedChunk } from './expand.ts'

/**
 * Read a generated column back, as `generateColumn` in core wrote it. This is the streamer's "decode" stage, and
 * there is nothing to decode. The slices are views into the buffer the generator filled, so it takes no time and
 * can run on the main thread. (E3.3's decode expands a recipe and bakes shadows: real work,
 * and it has a worker pool of its own.)
 */
export function parseColumn(bytes: ArrayBuffer, cx: number, cz: number): DecodedChunk {
    const tag = new Int32Array(bytes, 0, COLUMN_HEADER_INTS)
    if (tag[0] !== COLUMN_MAGIC) {
        throw new Error(`chunk ${cx},${cz} is not a generated column`)
    }
    const slices = tag[1] ?? 0
    const header = new Int32Array(bytes, 0, COLUMN_HEADER_INTS + slices)
    const parts: ChunkPart[] = []
    let at = header.byteLength
    for (let s = 0; s < slices; s++) {
        const count = header[COLUMN_HEADER_INTS + s] ?? 0
        const vertices = new Float32Array(bytes, at, count * 4 * FLOATS_PER_VERTEX)
        const indices = new Uint16Array(bytes, at + vertices.byteLength, count * 6)
        parts.push({ vertices, indices })
        at += columnSliceBytes(count)
    }
    return {
        cx,
        cz,
        district: 0,
        parts,
        vertexCount: (header[2] ?? 0) * 4,
        triangleCount: (header[2] ?? 0) * 2,
        bytes: bytes.byteLength - header.byteLength,
        heightM: header[4] ?? 0,
    }
}
