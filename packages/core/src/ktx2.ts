/**
 * The part of a KTX2 file a streamer needs before any pixels: the header and the level index (decision D40).
 *
 *     12 bytes   identifier  «KTX 20»\r\n\x1A\n
 *     u32 x 9    vkFormat, typeSize, pixelWidth, pixelHeight, pixelDepth, layerCount, faceCount, levelCount,
 *                supercompressionScheme
 *     u32 x 4    data format descriptor offset and length, key/value data offset and length
 *     u64 x 2    supercompression global data offset and length
 *     per level, 24 bytes: u64 byteOffset, u64 byteLength, u64 uncompressedByteLength
 *
 * Level 0 is the full-size image; each level after it is half the size. Where the levels' bytes sit in the file is
 * up to the writer, and three's writer puts the smallest first, so the tail of tiny levels is one contiguous range.
 * Everything here is little-endian and fits in the first `ktx2IndexBytes(levelCount)` bytes of the file.
 */

const IDENTIFIER = [0xab, 0x4b, 0x54, 0x58, 0x20, 0x32, 0x30, 0xbb, 0x0d, 0x0a, 0x1a, 0x0a]
const HEADER_BYTES = 80
const LEVEL_ENTRY_BYTES = 24

export const VK_FORMAT_R8G8B8A8_SRGB = 43
export const KTX2_SUPERCOMPRESSION_NONE = 0
export const KTX2_SUPERCOMPRESSION_ZSTD = 2

export interface Ktx2Level {
    /** Where the level's bytes start in the file, and how many there are on the wire. */
    readonly byteOffset: number
    readonly byteLength: number
    /** Its size once decompressed: what it costs in memory. */
    readonly uncompressedByteLength: number
    readonly width: number
    readonly height: number
}

export interface Ktx2Index {
    readonly vkFormat: number
    readonly width: number
    readonly height: number
    readonly supercompression: number
    /** Finest first: `levels[0]` is the full-size image. */
    readonly levels: readonly Ktx2Level[]
}

/** How many bytes from the start of a file hold its header and a level index of `levelCount` entries. */
export function ktx2IndexBytes(levelCount: number): number {
    return HEADER_BYTES + LEVEL_ENTRY_BYTES * levelCount
}

/** A u64 as a number. File offsets here are far below 2^53, so nothing is lost. */
function u64(view: DataView, at: number): number {
    return view.getUint32(at, true) + view.getUint32(at + 4, true) * 2 ** 32
}

/**
 * Reads the header and level index from the first bytes of a file. Returns the number of bytes it still needs if
 * `bytes` stops short of the index, so a caller that guessed too small a range knows exactly what to ask for.
 */
export function readKtx2Index(bytes: Uint8Array): Ktx2Index | { readonly needBytes: number } {
    if (bytes.byteLength < HEADER_BYTES) {
        return { needBytes: HEADER_BYTES }
    }
    for (const [i, byte] of IDENTIFIER.entries()) {
        if (bytes[i] !== byte) {
            throw new Error('not a KTX2 file')
        }
    }
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
    const vkFormat = view.getUint32(12, true)
    const width = view.getUint32(20, true)
    const height = view.getUint32(24, true)
    const levelCount = Math.max(1, view.getUint32(40, true))
    const supercompression = view.getUint32(44, true)
    const needBytes = ktx2IndexBytes(levelCount)
    if (bytes.byteLength < needBytes) {
        return { needBytes }
    }
    const levels: Ktx2Level[] = []
    for (let l = 0; l < levelCount; l++) {
        const at = HEADER_BYTES + l * LEVEL_ENTRY_BYTES
        levels.push({
            byteOffset: u64(view, at),
            byteLength: u64(view, at + 8),
            uncompressedByteLength: u64(view, at + 16),
            width: Math.max(1, width >> l),
            height: Math.max(1, height >> l),
        })
    }
    return { vkFormat, width, height, supercompression, levels }
}

/** The number of levels in a full chain down to one texel: 12 for 2,048. */
export function fullMipCount(width: number, height: number): number {
    return Math.floor(Math.log2(Math.max(width, height))) + 1
}

/** `textures.json`, written by the bake: which streamed textures exist and where. Their levels are in the files. */
export interface TextureManifest {
    readonly version: 1
    readonly source: string
    /** The directory holding the files, named after a hash of their content. */
    readonly dir: string
    readonly textures: readonly {
        readonly name: string
        readonly file: string
        /** The KTX2 file's size, and the JPEG it was made from. */
        readonly bytes: number
        readonly sourceBytes: number
        readonly width: number
    }[]
}

export function isTextureManifest(value: unknown): value is TextureManifest {
    if (typeof value !== 'object' || value === null) {
        return false
    }
    if (!('dir' in value) || typeof value.dir !== 'string' || !('textures' in value)) {
        return false
    }
    const textures: unknown = value.textures
    return (
        Array.isArray(textures) &&
        textures.every(
            (texture: unknown) =>
                typeof texture === 'object' &&
                texture !== null &&
                ['name', 'file'].every((key) => typeof Reflect.get(texture, key) === 'string') &&
                ['bytes', 'sourceBytes', 'width'].every((key) => typeof Reflect.get(texture, key) === 'number'),
        )
    )
}
