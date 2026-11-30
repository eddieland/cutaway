/**
 * Chunk coordinates. The world is cut into square chunks on the ground plane; chunk (cx, cz)
 * covers [cx, cx + 1) x [cz, cz + 1) chunk sizes. Coordinates are plain integers and may be
 * negative or far beyond the baked world: a world that wraps maps them back with `wrapIndex`.
 */

const OFFSET = 32768
const SPAN = 65536

/** One number per chunk, for use as a map key. Valid for coordinates within +-32767. */
export function chunkKey(cx: number, cz: number): number {
    return (cx + OFFSET) * SPAN + (cz + OFFSET)
}

/** `c` modulo `size`, always in [0, size). This is what makes a finite world endless. */
export function wrapIndex(c: number, size: number): number {
    return ((c % size) + size) % size
}

/** What the streamer needs to know about the world before any chunk has arrived. */
export interface ChunkCatalog {
    /** Bytes on the wire, from the manifest. 0 means there is no chunk here. */
    wireBytes: (cx: number, cz: number) => number
    /** Bytes the chunk occupies once decoded and uploaded. The memory budget counts these. */
    liveBytes: (cx: number, cz: number) => number
    url: (cx: number, cz: number) => string
}
