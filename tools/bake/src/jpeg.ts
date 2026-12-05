import { readFile } from 'node:fs/promises'

import type { Picture } from './png.ts'

/**
 * A small baseline JPEG decoder, for the CC0 photographs E3.2 streams (D40). Node has no image decoder and the bake
 * may not add a dependency, so this reads what those files are: baseline (sequential, Huffman-coded) JPEG with one
 * or three components, any sampling factors, eight-bit samples, restart intervals allowed. A progressive or
 * arithmetic-coded file is an error, so a new texture cannot be silently misread.
 *
 * The steps are the textbook ones: read the tables, decode each 8 x 8 block's coefficients from the bit stream,
 * multiply by the quantization table, inverse DCT, then upsample chroma and convert YCbCr to RGB.
 */

/** Where the n-th coefficient in the stream sits in the 8 x 8 block. */
const ZIGZAG = Uint8Array.from([
    0, 1, 8, 16, 9, 2, 3, 10, 17, 24, 32, 25, 18, 11, 4, 5, 12, 19, 26, 33, 40, 48, 41, 34, 27, 20, 13, 6, 7, 14, 21,
    28, 35, 42, 49, 56, 57, 50, 43, 36, 29, 22, 15, 23, 30, 37, 44, 51, 58, 59, 52, 45, 38, 31, 39, 46, 53, 60, 61, 54,
    47, 55, 62, 63,
])

/** cos((2x + 1) u pi / 16) * c(u) / 2, for the separable inverse DCT. */
const IDCT = new Float32Array(64)
for (let x = 0; x < 8; x++) {
    for (let u = 0; u < 8; u++) {
        IDCT[x * 8 + u] = ((u === 0 ? Math.SQRT1_2 : 1) * Math.cos(((2 * x + 1) * u * Math.PI) / 16)) / 2
    }
}

/** A value of `length` bits whose top bit is 0 is negative: the JPEG "extend" rule. */
function extend(value: number, length: number): number {
    if (length === 0) {
        return 0
    }
    return value < 1 << (length - 1) ? value - (1 << length) + 1 : value
}

function clampByte(value: number): number {
    return Math.max(0, Math.min(255, Math.round(value)))
}

interface Huffman {
    /** For a code of length l: the largest code, the first code, and where its symbols start. */
    readonly maxCode: Int32Array
    readonly minCode: Int32Array
    readonly first: Int32Array
    readonly symbols: Uint8Array
}

interface Component {
    readonly id: number
    readonly h: number
    readonly v: number
    readonly table: number
    dc: number
    ac: number
    pred: number
    /** Width and height in blocks, padded to whole MCUs. */
    blocksWide: number
    blocksHigh: number
    samples: Uint8Array
}

function buildHuffman(counts: Uint8Array, symbols: Uint8Array): Huffman {
    const maxCode = new Int32Array(18).fill(-1)
    const minCode = new Int32Array(17)
    const first = new Int32Array(17)
    let code = 0
    let k = 0
    for (let length = 1; length <= 16; length++) {
        const n = counts[length - 1] ?? 0
        first[length] = k
        minCode[length] = code
        code += n
        k += n
        maxCode[length] = n > 0 ? code - 1 : -1
        code <<= 1
    }
    // A sentinel past the longest code, so a corrupt stream ends the loop below.
    maxCode[17] = 0x7fffffff
    return { maxCode, minCode, first, symbols }
}

export function decodeJpeg(file: Uint8Array): Picture {
    if (file[0] !== 0xff || file[1] !== 0xd8) {
        throw new Error('not a JPEG file')
    }
    const quant: Float32Array[] = []
    const dcTables: Huffman[] = []
    const acTables: Huffman[] = []
    let components: Component[] = []
    let width = 0
    let height = 0
    let restartInterval = 0
    let hMax = 1
    let vMax = 1
    let at = 2
    const u16 = (i: number): number => ((file[i] ?? 0) << 8) | (file[i + 1] ?? 0)

    for (;;) {
        if (file[at] !== 0xff) {
            throw new Error(`JPEG: expected a marker at byte ${at}`)
        }
        const marker = file[at + 1] ?? 0
        at += 2
        if (marker === 0xd9) {
            break
        }
        const length = u16(at)
        const body = at + 2
        const end = at + length
        if (marker === 0xdb) {
            for (let i = body; i < end;) {
                const precision = (file[i] ?? 0) >> 4
                const table = new Float32Array(64)
                for (let k = 0; k < 64; k++) {
                    table[ZIGZAG[k] ?? 0] = precision === 0 ? (file[i + 1 + k] ?? 0) : u16(i + 1 + 2 * k)
                }
                quant[(file[i] ?? 0) & 15] = table
                i += 1 + 64 * (precision === 0 ? 1 : 2)
            }
        } else if (marker === 0xc4) {
            for (let i = body; i < end;) {
                const kind = (file[i] ?? 0) >> 4
                const slot = (file[i] ?? 0) & 15
                const counts = file.subarray(i + 1, i + 17)
                const total = counts.reduce((sum, n) => sum + n, 0)
                const table = buildHuffman(counts, file.slice(i + 17, i + 17 + total))
                ;(kind === 0 ? dcTables : acTables)[slot] = table
                i += 17 + total
            }
        } else if (marker === 0xc0 || marker === 0xc1) {
            if (file[body] !== 8) {
                throw new Error('JPEG: only 8-bit samples')
            }
            height = u16(body + 1)
            width = u16(body + 3)
            const count = file[body + 5] ?? 0
            components = []
            for (let c = 0; c < count; c++) {
                const p = body + 6 + c * 3
                const sampling = file[p + 1] ?? 0x11
                components.push({
                    id: file[p] ?? 0,
                    h: sampling >> 4,
                    v: sampling & 15,
                    table: file[p + 2] ?? 0,
                    dc: 0,
                    ac: 0,
                    pred: 0,
                    blocksWide: 0,
                    blocksHigh: 0,
                    samples: new Uint8Array(0),
                })
            }
            hMax = Math.max(...components.map((c) => c.h))
            vMax = Math.max(...components.map((c) => c.v))
        } else if (marker >= 0xc2 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
            throw new Error(`JPEG: frame type ${marker.toString(16)} (progressive, lossless or arithmetic) is not read`)
        } else if (marker === 0xdd) {
            restartInterval = u16(body)
        } else if (marker === 0xda) {
            const count = file[body] ?? 0
            const scan: Component[] = []
            for (let c = 0; c < count; c++) {
                const id = file[body + 1 + c * 2]
                const tables = file[body + 2 + c * 2] ?? 0
                const component = components.find((candidate) => candidate.id === id)
                if (component === undefined) {
                    throw new Error('JPEG: scan names an unknown component')
                }
                component.dc = tables >> 4
                component.ac = tables & 15
                scan.push(component)
            }
            at = decodeScan(file, end, scan, components, { width, height, hMax, vMax, restartInterval }, quant, {
                dc: dcTables,
                ac: acTables,
            })
            continue
        }
        at = end
    }
    return toRgba(components, width, height, hMax, vMax)
}

interface Frame {
    readonly width: number
    readonly height: number
    readonly hMax: number
    readonly vMax: number
    readonly restartInterval: number
}

/** Decodes one scan (baseline files have one, holding every component) and returns where the next marker is. */
function decodeScan(
    file: Uint8Array,
    start: number,
    scan: readonly Component[],
    components: readonly Component[],
    frame: Frame,
    quant: readonly Float32Array[],
    tables: { readonly dc: readonly Huffman[]; readonly ac: readonly Huffman[] },
): number {
    const mcusWide = Math.ceil(frame.width / (8 * frame.hMax))
    const mcusHigh = Math.ceil(frame.height / (8 * frame.vMax))
    for (const component of components) {
        component.blocksWide = mcusWide * component.h
        component.blocksHigh = mcusHigh * component.v
        if (component.samples.length === 0) {
            component.samples = new Uint8Array(component.blocksWide * component.blocksHigh * 64)
        }
    }
    let at = start
    let bits = 0
    let bitCount = 0
    const readBit = (): number => {
        if (bitCount === 0) {
            let byte = file[at++] ?? 0
            if (byte === 0xff) {
                const next = file[at] ?? 0
                if (next === 0) {
                    // A stuffed zero: the 0xFF was data.
                    at++
                } else {
                    // A marker inside the data means the stream ran short; pad with ones as decoders do.
                    at--
                    byte = 0xff
                }
            }
            bits = byte
            bitCount = 8
        }
        bitCount--
        return (bits >> bitCount) & 1
    }
    const receive = (length: number): number => {
        let value = 0
        for (let i = 0; i < length; i++) {
            value = (value << 1) | readBit()
        }
        return value
    }
    const decodeSymbol = (table: Huffman): number => {
        let code = readBit()
        let length = 1
        while (code > (table.maxCode[length] ?? -1)) {
            code = (code << 1) | readBit()
            length++
            if (length > 16) {
                throw new Error('JPEG: bad Huffman code')
            }
        }
        return table.symbols[(table.first[length] ?? 0) + code - (table.minCode[length] ?? 0)] ?? 0
    }

    const coefficients = new Float32Array(64)
    const temp = new Float32Array(64)
    const decodeBlock = (component: Component, blockX: number, blockY: number): void => {
        const dcTable = tables.dc[component.dc]
        const acTable = tables.ac[component.ac]
        const q = quant[component.table]
        if (dcTable === undefined || acTable === undefined || q === undefined) {
            throw new Error('JPEG: a scan uses a table that was never defined')
        }
        coefficients.fill(0)
        const dcLength = decodeSymbol(dcTable)
        component.pred += extend(receive(dcLength), dcLength)
        coefficients[0] = component.pred * (q[0] ?? 0)
        for (let k = 1; k < 64;) {
            const symbol = decodeSymbol(acTable)
            const run = symbol >> 4
            const size = symbol & 15
            if (size === 0) {
                if (run !== 15) {
                    // End of block: the rest are zero.
                    break
                }
                k += 16
                continue
            }
            k += run
            const index = ZIGZAG[k] ?? 0
            coefficients[index] = extend(receive(size), size) * (q[index] ?? 0)
            k++
        }
        // Separable inverse DCT: rows, then columns.
        for (let y = 0; y < 8; y++) {
            for (let x = 0; x < 8; x++) {
                let sum = 0
                for (let u = 0; u < 8; u++) {
                    sum += (IDCT[x * 8 + u] ?? 0) * (coefficients[y * 8 + u] ?? 0)
                }
                temp[y * 8 + x] = sum
            }
        }
        const stride = component.blocksWide * 8
        const base = blockY * 8 * stride + blockX * 8
        for (let x = 0; x < 8; x++) {
            for (let y = 0; y < 8; y++) {
                let sum = 0
                for (let v = 0; v < 8; v++) {
                    sum += (IDCT[y * 8 + v] ?? 0) * (temp[v * 8 + x] ?? 0)
                }
                component.samples[base + y * stride + x] = clampByte(sum + 128)
            }
        }
    }

    const single = scan.length === 1 ? scan[0] : undefined
    // A scan of one component is not interleaved: its blocks run in plain raster order over the image itself.
    const units =
        single === undefined
            ? mcusWide * mcusHigh
            : Math.ceil(Math.ceil((frame.width * single.h) / frame.hMax) / 8) *
              Math.ceil(Math.ceil((frame.height * single.v) / frame.vMax) / 8)
    const unitsWide = single === undefined ? mcusWide : Math.ceil(Math.ceil((frame.width * single.h) / frame.hMax) / 8)
    for (let unit = 0; unit < units; unit++) {
        if (frame.restartInterval > 0 && unit > 0 && unit % frame.restartInterval === 0) {
            // Restart: drop the partial byte, step over the RSTn marker, reset the DC predictors.
            bitCount = 0
            if (file[at] === 0xff && (file[at + 1] ?? 0) >= 0xd0 && (file[at + 1] ?? 0) <= 0xd7) {
                at += 2
            }
            for (const component of scan) {
                component.pred = 0
            }
        }
        const unitX = unit % unitsWide
        const unitY = Math.floor(unit / unitsWide)
        if (single !== undefined) {
            decodeBlock(single, unitX, unitY)
            continue
        }
        for (const component of scan) {
            for (let v = 0; v < component.v; v++) {
                for (let h = 0; h < component.h; h++) {
                    decodeBlock(component, unitX * component.h + h, unitY * component.v + v)
                }
            }
        }
    }
    // Find the next marker: skip any padding up to an 0xFF that is not stuffing or a restart.
    while (at < file.length) {
        const next = file[at + 1] ?? 0
        if (file[at] === 0xff && next !== 0 && (next < 0xd0 || next > 0xd7)) {
            break
        }
        at++
    }
    return at
}

/** Upsample each component to full size by repeating samples, then convert YCbCr to RGB (JFIF). */
function toRgba(components: readonly Component[], width: number, height: number, hMax: number, vMax: number): Picture {
    const rgba = new Uint8Array(width * height * 4)
    const sample = (component: Component | undefined, x: number, y: number): number => {
        if (component === undefined) {
            return 128
        }
        const sx = Math.floor((x * component.h) / hMax)
        const sy = Math.floor((y * component.v) / vMax)
        return component.samples[sy * component.blocksWide * 8 + sx] ?? 0
    }
    const [luma, blue, red] = components
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            const p = (y * width + x) * 4
            const lum = sample(luma, x, y)
            if (components.length === 1) {
                rgba[p] = lum
                rgba[p + 1] = lum
                rgba[p + 2] = lum
            } else {
                const cb = sample(blue, x, y) - 128
                const cr = sample(red, x, y) - 128
                rgba[p] = clampByte(lum + 1.402 * cr)
                rgba[p + 1] = clampByte(lum - 0.344136 * cb - 0.714136 * cr)
                rgba[p + 2] = clampByte(lum + 1.772 * cb)
            }
            rgba[p + 3] = 255
        }
    }
    return { width, height, rgba }
}

export async function readJpeg(path: string): Promise<Picture> {
    return decodeJpeg(await readFile(path))
}
