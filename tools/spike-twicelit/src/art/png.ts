/** Just enough PNG to read what comes back and to write what the game loads, with nothing but Node's own zlib. */
import { crc32, deflateSync, inflateSync } from 'node:zlib'

export interface Picture {
    readonly w: number
    readonly h: number
    /** Red, green, blue, alpha, row by row. */
    readonly data: Uint8Array
}

const HEAD = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])
/** Values per pixel for each PNG color type: gray, color, palette, gray with alpha, color with alpha. */
const CHANNELS: Readonly<Record<number, number>> = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }

export function blank(w: number, h: number): Picture {
    return { w, h, data: new Uint8Array(w * h * 4) }
}

/** Copy a part of one picture into another. What falls outside of either is left out. */
export function paste(from: Picture, to: Picture, dx: number, dy: number): void {
    for (let y = Math.max(0, -dy); y < Math.min(from.h, to.h - dy); y++) {
        for (let x = Math.max(0, -dx); x < Math.min(from.w, to.w - dx); x++) {
            const at = (y * from.w + x) * 4
            to.data.set(from.data.subarray(at, at + 4), ((y + dy) * to.w + x + dx) * 4)
        }
    }
}

export function cut(from: Picture, x: number, y: number, w: number, h: number): Picture {
    const to = blank(w, h)
    paste(from, to, -x, -y)
    return to
}

function closest(left: number, up: number, corner: number): number {
    const guess = left + up - corner
    const [a, b, c] = [Math.abs(guess - left), Math.abs(guess - up), Math.abs(guess - corner)]
    return a <= b && a <= c ? left : b <= c ? up : corner
}

function unfilter(raw: Uint8Array, h: number, rowBytes: number, step: number): Uint8Array {
    const out = new Uint8Array(h * rowBytes)
    for (let y = 0; y < h; y++) {
        const kind = raw[y * (rowBytes + 1)] ?? 0
        for (let i = 0; i < rowBytes; i++) {
            const at = y * rowBytes + i
            const left = i >= step ? (out[at - step] ?? 0) : 0
            const up = y > 0 ? (out[at - rowBytes] ?? 0) : 0
            const corner = y > 0 && i >= step ? (out[at - rowBytes - step] ?? 0) : 0
            const add = [0, left, up, (left + up) >> 1].at(kind === 4 ? 0 : kind) ?? 0
            out[at] = (raw[y * (rowBytes + 1) + 1 + i] ?? 0) + (kind === 4 ? closest(left, up, corner) : add)
        }
    }
    return out
}

export function decode(file: Uint8Array): Picture {
    const bytes = Buffer.from(file)
    if (!bytes.subarray(0, 8).equals(HEAD)) {
        throw new Error('Not a PNG.')
    }
    let [w, h, type] = [0, 0, 0]
    let palette = Buffer.alloc(0)
    let clear = Buffer.alloc(0)
    const parts: Buffer[] = []
    for (let at = 8; at < bytes.length;) {
        const size = bytes.readUInt32BE(at)
        const name = bytes.toString('latin1', at + 4, at + 8)
        const body = bytes.subarray(at + 8, at + 8 + size)
        if (name === 'IHDR') {
            ;[w, h, type] = [body.readUInt32BE(0), body.readUInt32BE(4), body[9] ?? 0]
            if (body[8] !== 8 || body[12] !== 0) {
                throw new Error('Only PNGs of 8 bits, not interlaced, are read here.')
            }
        } else if (name === 'PLTE') {
            palette = body
        } else if (name === 'tRNS') {
            clear = body
        } else if (name === 'IDAT') {
            parts.push(body)
        }
        at += size + 12
    }
    const step = CHANNELS[type] ?? 4
    const lines = unfilter(inflateSync(Buffer.concat(parts)), h, w * step, step)
    const out = blank(w, h)
    for (let i = 0; i < w * h; i++) {
        const value = (n: number): number => lines[i * step + n] ?? 0
        const index = value(0)
        const color =
            type === 3
                ? [...palette.subarray(index * 3, index * 3 + 3), clear[index] ?? 255]
                : type === 0 || type === 4
                  ? [index, index, index, type === 4 ? value(1) : 255]
                  : [value(0), value(1), value(2), type === 6 ? value(3) : 255]
        out.data.set(color, i * 4)
    }
    return out
}

function chunk(name: string, body: Uint8Array): Buffer {
    const named = Buffer.concat([Buffer.from(name, 'latin1'), body])
    const [size, sum] = [Buffer.alloc(4), Buffer.alloc(4)]
    size.writeUInt32BE(body.length)
    sum.writeUInt32BE(crc32(named))
    return Buffer.concat([size, named, sum])
}

export function encode({ w, h, data }: Picture): Buffer {
    const head = Buffer.alloc(13)
    head.writeUInt32BE(w, 0)
    head.writeUInt32BE(h, 4)
    head.set([8, 6, 0, 0, 0], 8)
    const lines = Buffer.alloc(h * (w * 4 + 1))
    for (let y = 0; y < h; y++) {
        lines.set(data.subarray(y * w * 4, (y + 1) * w * 4), y * (w * 4 + 1) + 1)
    }
    return Buffer.concat([
        HEAD,
        chunk('IHDR', head),
        chunk('IDAT', deflateSync(lines, { level: 9 })),
        chunk('IEND', Buffer.alloc(0)),
    ])
}
