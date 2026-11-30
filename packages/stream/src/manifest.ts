import { wrapIndex } from './grid.ts'
import type { ChunkCatalog } from './grid.ts'

/** `world.json`, as tools/bake writes it. The streamer plans from this alone. */
export interface WorldManifest {
    readonly version: number
    readonly seed: number
    /** The world is `sizeChunks` square and wraps at its edges. */
    readonly sizeChunks: number
    readonly chunkSizeM: number
    /** Directory of the chunk files, relative to the manifest. Named after their content. */
    readonly dir: string
    readonly districts: readonly string[]
    /** Per chunk, row by row (index = cz * sizeChunks + cx). */
    readonly wireBytes: readonly number[]
    readonly liveBytes: readonly number[]
    readonly triangles: readonly number[]
    readonly district: readonly number[]
}

function isNumberList(value: unknown, length: number): value is number[] {
    return Array.isArray(value) && value.length === length && value.every((n) => typeof n === 'number')
}

export function isWorldManifest(value: unknown): value is WorldManifest {
    if (typeof value !== 'object' || value === null) {
        return false
    }
    if (!('sizeChunks' in value) || typeof value.sizeChunks !== 'number') {
        return false
    }
    if (!('chunkSizeM' in value) || typeof value.chunkSizeM !== 'number') {
        return false
    }
    if (!('dir' in value) || typeof value.dir !== 'string') {
        return false
    }
    const count = value.sizeChunks * value.sizeChunks
    return (
        'wireBytes' in value &&
        isNumberList(value.wireBytes, count) &&
        'liveBytes' in value &&
        isNumberList(value.liveBytes, count) &&
        'triangles' in value &&
        isNumberList(value.triangles, count) &&
        'district' in value &&
        isNumberList(value.district, count) &&
        'districts' in value &&
        Array.isArray(value.districts)
    )
}

export interface WorldCatalog extends ChunkCatalog {
    readonly manifest: WorldManifest
    /** Index of chunk (cx, cz) in the manifest's per-chunk lists, after wrapping. */
    indexOf: (cx: number, cz: number) => number
    /** Bytes on the wire for a URL this catalogue produced. 0 for anything else. */
    sizeOfUrl: (url: string) => number
    totalWireBytes: number
}

/** The baked world as the streamer sees it: endless, because coordinates wrap. */
export function createWorldCatalog(manifest: WorldManifest): WorldCatalog {
    const n = manifest.sizeChunks
    const indexOf = (cx: number, cz: number): number => wrapIndex(cz, n) * n + wrapIndex(cx, n)
    const sizes = new Map<string, number>()
    let totalWireBytes = 0
    for (let i = 0; i < n * n; i++) {
        sizes.set(`${manifest.dir}${i % n}_${Math.floor(i / n)}.bin`, manifest.wireBytes[i] ?? 0)
        totalWireBytes += manifest.wireBytes[i] ?? 0
    }
    return {
        manifest,
        indexOf,
        totalWireBytes,
        wireBytes: (cx, cz) => manifest.wireBytes[indexOf(cx, cz)] ?? 0,
        liveBytes: (cx, cz) => manifest.liveBytes[indexOf(cx, cz)] ?? 0,
        url: (cx, cz) => `${manifest.dir}${wrapIndex(cx, n)}_${wrapIndex(cz, n)}.bin`,
        sizeOfUrl: (url) => sizes.get(url) ?? 0,
    }
}
