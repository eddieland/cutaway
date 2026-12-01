import { readFile } from 'node:fs/promises'
import { inflateSync } from 'node:zlib'

/**
 * A deliberately small PNG reader, for the kit's one palette texture: eight bits a channel, RGB or RGBA, not
 * interlaced. Node inflates the data; what is left is undoing the five scanline filters. Anything else is an
 * error, so a new texture cannot be silently misread.
 */
export interface Picture {
    readonly width: number
    readonly height: number
    /** Four bytes a pixel, rows from the top. */
    readonly rgba: Uint8Array
}

const SIGNATURE = [137, 80, 78, 71, 13, 10, 26, 10]

/** The Paeth predictor: whichever of left, up and up-left is nearest to left + up - upLeft. */
function paeth(left: number, up: number, upLeft: number): number {
    const estimate = left + up - upLeft
    const toLeft = Math.abs(estimate - left)
    const toUp = Math.abs(estimate - up)
    const toUpLeft = Math.abs(estimate - upLeft)
    if (toLeft <= toUp && toLeft <= toUpLeft) {
        return left
    }
    return toUp <= toUpLeft ? up : upLeft
}

export function decodePng(file: Uint8Array): Picture {
    if (SIGNATURE.some((byte, i) => file[i] !== byte)) {
        throw new Error('not a PNG file')
    }
    const view = new DataView(file.buffer, file.byteOffset, file.byteLength)
    let width = 0
    let height = 0
    let channels = 0
    const data: Uint8Array[] = []
    for (let at = 8; at < file.length;) {
        const length = view.getUint32(at)
        const type = String.fromCodePoint(...file.subarray(at + 4, at + 8))
        const body = file.subarray(at + 8, at + 8 + length)
        if (type === 'IHDR') {
            width = view.getUint32(at + 8)
            height = view.getUint32(at + 12)
            const [depth, colourType, , , interlace] = body.subarray(8)
            channels = colourType === 6 ? 4 : colourType === 2 ? 3 : 0
            if (depth !== 8 || channels === 0 || interlace !== 0) {
                throw new Error('only 8-bit RGB or RGBA PNGs that are not interlaced')
            }
        } else if (type === 'IDAT') {
            data.push(body)
        }
        // Length, type, body and a checksum.
        at += 12 + length
    }
    const raw = inflateSync(Buffer.concat(data))
    const stride = width * channels
    const pixels = new Uint8Array(height * stride)
    for (let y = 0; y < height; y++) {
        const filter = raw[y * (stride + 1)] ?? 0
        const from = y * (stride + 1) + 1
        const row = y * stride
        for (let x = 0; x < stride; x++) {
            const left = x >= channels ? (pixels[row + x - channels] ?? 0) : 0
            const up = y > 0 ? (pixels[row - stride + x] ?? 0) : 0
            const upLeft = y > 0 && x >= channels ? (pixels[row - stride + x - channels] ?? 0) : 0
            const predicted = [0, left, up, (left + up) >> 1, paeth(left, up, upLeft)][filter]
            if (predicted === undefined) {
                throw new Error(`PNG filter ${filter}`)
            }
            pixels[row + x] = ((raw[from + x] ?? 0) + predicted) & 255
        }
    }
    if (channels === 4) {
        return { width, height, rgba: pixels }
    }
    const rgba = new Uint8Array(width * height * 4).fill(255)
    for (let i = 0; i < width * height; i++) {
        rgba.set(pixels.subarray(i * 3, i * 3 + 3), i * 4)
    }
    return { width, height, rgba }
}

export async function readPng(path: string): Promise<Picture> {
    return decodePng(await readFile(path))
}
