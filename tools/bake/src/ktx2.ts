import { zstdCompressSync, constants } from 'node:zlib'

import {
    KHR_DF_CHANNEL_RGBSDA_ALPHA,
    KHR_DF_CHANNEL_RGBSDA_BLUE,
    KHR_DF_CHANNEL_RGBSDA_GREEN,
    KHR_DF_CHANNEL_RGBSDA_RED,
    KHR_DF_MODEL_RGBSDA,
    KHR_DF_PRIMARIES_BT709,
    KHR_DF_SAMPLE_DATATYPE_LINEAR,
    KHR_DF_TRANSFER_SRGB,
    KHR_SUPERCOMPRESSION_ZSTD,
    createDefaultContainer,
    write,
} from 'three/examples/jsm/libs/ktx-parse.module.js'

import { VK_FORMAT_R8G8B8A8_SRGB, fullMipCount } from '@cutaway/core'

import type { Picture } from './png.ts'

/**
 * A KTX2 file from a picture, with what three and Node already ship (decision D40): a full mip chain made by box
 * filter, each level RGBA8 in sRGB and compressed on its own with Zstandard, written by three's `ktx-parse`.
 *
 * Each level is compressed alone so that a streamer can fetch one level by HTTP range and decompress it without
 * the others. That is what the KTX2 level index is for.
 */

/** Zstandard's level. 19 saves a few per cent more and takes ten times as long; this runs on every build. */
const ZSTD_LEVEL = 9

const toLinear = new Float32Array(256)
for (let i = 0; i < 256; i++) {
    const c = i / 255
    toLinear[i] = c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
}

function toSrgbByte(linear: number): number {
    const c = linear <= 0.0031308 ? linear * 12.92 : 1.055 * linear ** (1 / 2.4) - 0.055
    return Math.max(0, Math.min(255, Math.round(c * 255)))
}

/** The mean of one channel over a block, as light (or as coverage, for alpha). */
function blockMean(picture: Picture, x0: number, y0: number, w: number, h: number, channel: number): number {
    let sum = 0
    for (let y = y0; y < y0 + h; y++) {
        for (let x = x0; x < x0 + w; x++) {
            const value = picture.rgba[(y * picture.width + x) * 4 + channel] ?? 0
            sum += channel === 3 ? value / 255 : (toLinear[value] ?? 0)
        }
    }
    return sum / (w * h)
}

/**
 * Halves a picture by averaging each 2 x 2 block. Colour is averaged as light, not as sRGB numbers, or every level
 * comes out a little darker than the one before.
 */
export function halve(picture: Picture): Picture {
    const width = Math.max(1, picture.width >> 1)
    const height = Math.max(1, picture.height >> 1)
    const rgba = new Uint8Array(width * height * 4)
    const stepX = picture.width > 1 ? 2 : 1
    const stepY = picture.height > 1 ? 2 : 1
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            for (let c = 0; c < 4; c++) {
                const mean = blockMean(picture, x * stepX, y * stepY, stepX, stepY, c)
                rgba[(y * width + x) * 4 + c] = c === 3 ? Math.round(mean * 255) : toSrgbByte(mean)
            }
        }
    }
    return { width, height, rgba }
}

export interface BakedKtx2 {
    readonly bytes: Uint8Array
    /** Finest first, as in the file's level index. */
    readonly levels: readonly { readonly width: number; readonly wireBytes: number; readonly liveBytes: number }[]
}

export function writeKtx2(picture: Picture): BakedKtx2 {
    if (picture.width !== picture.height || (picture.width & (picture.width - 1)) !== 0) {
        throw new Error(`a streamed texture is square and a power of two, not ${picture.width} x ${picture.height}`)
    }
    const chain: Picture[] = [picture]
    for (let l = 1; l < fullMipCount(picture.width, picture.height); l++) {
        const previous = chain[l - 1]
        if (previous !== undefined) {
            chain.push(halve(previous))
        }
    }
    const container = createDefaultContainer()
    container.vkFormat = VK_FORMAT_R8G8B8A8_SRGB
    container.typeSize = 1
    container.pixelWidth = picture.width
    container.pixelHeight = picture.height
    container.levelCount = chain.length
    container.supercompressionScheme = KHR_SUPERCOMPRESSION_ZSTD
    container.levels = chain.map((level) => ({
        levelData: zstdCompressSync(level.rgba, { params: { [constants.ZSTD_c_compressionLevel]: ZSTD_LEVEL } }),
        uncompressedByteLength: level.rgba.byteLength,
    }))
    const descriptor = container.dataFormatDescriptor[0]
    if (descriptor === undefined) {
        throw new Error('ktx-parse made a container with no data format descriptor')
    }
    descriptor.colorModel = KHR_DF_MODEL_RGBSDA
    descriptor.colorPrimaries = KHR_DF_PRIMARIES_BT709
    descriptor.transferFunction = KHR_DF_TRANSFER_SRGB
    // A supercompressed file says nothing of its planes' sizes: they are known only once decompressed.
    descriptor.bytesPlane = [0, 0, 0, 0, 0, 0, 0, 0]
    const channels = [KHR_DF_CHANNEL_RGBSDA_RED, KHR_DF_CHANNEL_RGBSDA_GREEN, KHR_DF_CHANNEL_RGBSDA_BLUE]
    descriptor.samples = [...channels, KHR_DF_CHANNEL_RGBSDA_ALPHA].map((channel, i) => ({
        bitOffset: i * 8,
        bitLength: 7,
        // Alpha is never sRGB-encoded, and says so.
        channelType: i === 3 ? channel | KHR_DF_SAMPLE_DATATYPE_LINEAR : channel,
        samplePosition: [0, 0, 0, 0],
        sampleLower: 0,
        sampleUpper: 255,
    }))
    const bytes = write(container)
    return {
        bytes,
        levels: chain.map((level, l) => ({
            width: level.width,
            wireBytes: container.levels[l]?.levelData.byteLength ?? 0,
            liveBytes: level.rgba.byteLength,
        })),
    }
}
