import assert from 'node:assert/strict'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { zstdDecompressSync } from 'node:zlib'

import { read } from 'three/examples/jsm/libs/ktx-parse.module.js'
import { ZSTDDecoder } from 'three/examples/jsm/libs/zstddec.module.js'

import { VK_FORMAT_R8G8B8A8_SRGB, KTX2_SUPERCOMPRESSION_ZSTD, readKtx2Index } from '@cutaway/core'
import type { Ktx2Level } from '@cutaway/core'

import { readJpeg } from './jpeg.ts'
import { halve, writeKtx2 } from './ktx2.ts'
import type { Picture } from './png.ts'

const root = fileURLToPath(new URL('../../../', import.meta.url))

/** A 64-pixel test card: a gradient with a checker, so every level differs from the next. */
function card(size: number): Picture {
    const rgba = new Uint8Array(size * size * 4)
    for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
            const p = (y * size + x) * 4
            rgba[p] = (x * 255) / (size - 1)
            rgba[p + 1] = (y * 255) / (size - 1)
            rgba[p + 2] = ((x >> 3) + (y >> 3)) % 2 === 0 ? 255 : 0
            rgba[p + 3] = 255
        }
    }
    return { width: size, height: size, rgba }
}

test('a KTX2 file has a full chain, each level found by its index and decompressed alone', async () => {
    const picture = card(64)
    const baked = writeKtx2(picture)
    assert.deepEqual(
        baked.levels.map((level) => level.width),
        [64, 32, 16, 8, 4, 2, 1],
    )
    const index = readKtx2Index(baked.bytes)
    assert.ok('levels' in index)
    assert.equal(index.vkFormat, VK_FORMAT_R8G8B8A8_SRGB)
    assert.equal(index.supercompression, KTX2_SUPERCOMPRESSION_ZSTD)
    assert.equal(index.levels.length, 7)

    // three's own reader agrees with ours on every level's place in the file.
    const container = read(baked.bytes)
    assert.equal(container.levels.length, 7)

    const zstd = new ZSTDDecoder()
    await zstd.init()
    let expected = picture
    for (const [l, level] of index.levels.entries()) {
        const slice = baked.bytes.subarray(level.byteOffset, level.byteOffset + level.byteLength)
        assert.deepEqual(slice, container.levels[l]?.levelData)
        // Node's Zstandard and the decoder three ships for the browser give the same pixels.
        const pixels = zstdDecompressSync(slice)
        assert.deepEqual(new Uint8Array(pixels), expected.rgba)
        assert.deepEqual(zstd.decode(slice, level.uncompressedByteLength), expected.rgba)
        assert.equal(level.uncompressedByteLength, level.width * level.height * 4)
        expected = halve(expected)
    }
})

test('the smallest levels come first in the file, so the tail is one range', () => {
    const index = readKtx2Index(writeKtx2(card(64)).bytes)
    assert.ok('levels' in index)
    for (let l = 1; l < index.levels.length; l++) {
        const finer: Ktx2Level | undefined = index.levels[l - 1]
        const coarser: Ktx2Level | undefined = index.levels[l]
        assert.ok(finer !== undefined && coarser !== undefined)
        assert.equal(coarser.byteOffset + coarser.byteLength <= finer.byteOffset, true)
    }
})

test('a prefix too short for the index says how many bytes it needs', () => {
    const bytes = writeKtx2(card(64)).bytes
    assert.deepEqual(readKtx2Index(bytes.subarray(0, 40)), { needBytes: 80 })
    assert.deepEqual(readKtx2Index(bytes.subarray(0, 100)), { needBytes: 80 + 24 * 7 })
    assert.ok('levels' in readKtx2Index(bytes.subarray(0, 80 + 24 * 7)))
})

test('halving averages light, not sRGB numbers', () => {
    // Black and white side by side average to 50% light, which is 188 in sRGB, not 128.
    const rgba = Uint8Array.from([0, 0, 0, 255, 255, 255, 255, 255])
    const half = halve({ width: 2, height: 1, rgba })
    assert.deepEqual([...half.rgba], [188, 188, 188, 255])
})

test('the JPEG reader matches a reference decoder on a CC0 texture', async () => {
    const picture = await readJpeg(`${root}assets/polyhaven-textures/floor_tiles_08_diff_2k.jpg`)
    assert.equal(picture.width, 2048)
    assert.equal(picture.height, 2048)
    // Pixels as Pillow 13 (libjpeg-turbo) decodes them. Decoders may differ by a level or two after rounding.
    const reference = [
        [0, 97, 138, 118, 94],
        [331, 674, 126, 107, 92],
        [662, 1251, 143, 125, 103],
        [993, 1828, 142, 125, 107],
        [1324, 357, 127, 110, 92],
        [1655, 934, 119, 105, 94],
        [1986, 1511, 144, 129, 110],
        [269, 40, 135, 113, 92],
        [600, 617, 135, 119, 103],
        [931, 1194, 127, 108, 93],
        [1262, 1771, 136, 118, 98],
        [1593, 300, 143, 127, 111],
    ]
    for (const [x = 0, y = 0, ...rgb] of reference) {
        const p = (y * 2048 + x) * 4
        for (const [c, value] of rgb.entries()) {
            assert.ok(Math.abs((picture.rgba[p + c] ?? 0) - value) <= 3, `pixel ${x}, ${y} channel ${c}`)
        }
    }
})
