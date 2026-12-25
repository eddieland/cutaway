/**
 * What is done to every picture after it comes back, so that things made one at a time belong together: the size that
 * was asked for, hard edges, feet on the same line, and no color that is not in `palette.ts`.
 */
import { rgbOf } from '../show/palette.ts'
import { blank, cut, paste } from './png.ts'
import type { Picture } from './png.ts'

function linear(value: number): number {
    return value <= 10 ? value / 255 / 12.92 : ((value / 255 + 0.055) / 1.055) ** 2.4
}

/** Lightness and two axes of color in which distance is close to what the eye sees (OKLab). */
function labOf(r: number, g: number, b: number): readonly [number, number, number] {
    const [lr, lg, lb] = [linear(r), linear(g), linear(b)]
    const l = Math.cbrt(0.4122 * lr + 0.5363 * lg + 0.0515 * lb)
    const m = Math.cbrt(0.2119 * lr + 0.6807 * lg + 0.1074 * lb)
    const s = Math.cbrt(0.0883 * lr + 0.2817 * lg + 0.63 * lb)
    return [
        0.2105 * l + 0.7936 * m - 0.0041 * s,
        1.978 * l - 2.4286 * m + 0.4506 * s,
        0.0259 * l + 0.7828 * m - 0.8087 * s,
    ]
}

/** Every pixel becomes the nearest of these colors, or nothing. */
export function toPalette(from: Picture, colors: readonly string[]): Picture {
    const to = blank(from.w, from.h)
    const known = colors.map((hex) => {
        const rgb = rgbOf(hex)
        return { rgb, lab: labOf(...rgb) }
    })
    const found = new Map<number, readonly number[]>()
    for (let at = 0; at < from.data.length; at += 4) {
        const [r = 0, g = 0, b = 0, a = 0] = from.data.subarray(at, at + 4)
        if (a < 128) {
            continue
        }
        const key = (r << 16) | (g << 8) | b
        let color = found.get(key)
        if (color === undefined) {
            const lab = labOf(r, g, b)
            const far = known.map((it) => Math.hypot(it.lab[0] - lab[0], it.lab[1] - lab[1], it.lab[2] - lab[2]))
            color = known[far.indexOf(Math.min(...far))]?.rgb ?? [0, 0, 0]
            found.set(key, color)
        }
        to.data.set([...color, 255], at)
    }
    return to
}

export interface Bounds {
    readonly left: number
    readonly top: number
    /** The first column and row after the picture. */
    readonly right: number
    readonly bottom: number
}

/** Where there is something in the picture, or null when it is empty. */
export function boundsOf({ w, h, data }: Picture): Bounds | null {
    let [left, top, right, bottom] = [w, h, 0, 0]
    for (let i = 0; i < w * h; i++) {
        if ((data[i * 4 + 3] ?? 0) >= 128) {
            const [x, y] = [i % w, Math.floor(i / w)]
            left = Math.min(left, x)
            right = Math.max(right, x + 1)
            top = Math.min(top, y)
            bottom = Math.max(bottom, y + 1)
        }
    }
    return right === 0 ? null : { left, top, right, bottom }
}

/** Smaller by a whole number: each pixel takes the color that most of its square had. */
function shrink(from: Picture, by: number): Picture {
    const to = blank(Math.floor(from.w / by), Math.floor(from.h / by))
    for (let i = 0; i < to.w * to.h; i++) {
        const counts = new Map<string, number>()
        const [x, y] = [(i % to.w) * by, Math.floor(i / to.w) * by]
        for (let j = 0; j < by * by; j++) {
            const at = ((y + Math.floor(j / by)) * from.w + x + (j % by)) * 4
            const key = from.data.subarray(at, at + 4).join(',')
            counts.set(key, (counts.get(key) ?? 0) + 1)
        }
        const [most = ['0,0,0,0', 0]] = [...counts].toSorted(([, a], [, b]) => b - a)
        to.data.set(most[0].split(',').map(Number), i * 4)
    }
    return to
}

/**
 * To the size of the list. A picture that came back twice as large is made smaller; any other keeps its pixels, and
 * is only moved or cut.
 */
export function toSize(from: Picture, w: number, h: number): Picture {
    if (from.w === w && from.h === h) {
        return from
    }
    const by = Math.min(Math.floor(from.w / w), Math.floor(from.h / h))
    const near = by > 1 && from.w % by === 0 && from.h % by === 0 ? shrink(from, by) : from
    const x = Math.floor((near.w - w) / 2)
    return cut(near, x, near.h - h, w, h)
}

/** Straight up or down until its lowest pixel stands on `ground`. */
export function toFeet(frame: Picture, ground: number): Picture {
    const bounds = boundsOf(frame)
    return bounds === null ? frame : cut(frame, 0, bounds.bottom - ground, frame.w, frame.h)
}

export function dimmed(from: Picture, light: number): Picture {
    const to = blank(from.w, from.h)
    for (let at = 0; at < from.data.length; at++) {
        to.data[at] = at % 4 === 3 ? 255 : Math.round((from.data[at] ?? 0) * light)
    }
    return to
}

export type Point = readonly [x: number, y: number]

/**
 * Takes the flame off the hero's head, and says where it stood: over the wax that it touches. Where a frame shows no
 * flame on wax, it stood where it did in the frame before.
 */
export function snuff(from: Picture, before: Point = [0, 0]): { picture: Picture; wick: Point } {
    const { w, h } = from
    const to = { w, h, data: new Uint8Array(from.data) }
    const at = (x: number, y: number): readonly number[] =>
        x < 0 || y < 0 || x >= w || y >= h
            ? [0, 0, 0, 0]
            : [...from.data.subarray((y * w + x) * 4, (y * w + x) * 4 + 4)]
    const burns = (x: number, y: number): boolean => {
        const [r = 0, g = 0, b = 0, a = 0] = at(x, y)
        return a >= 128 && r > 170 && r - b > 60 && g > 50 && g > b
    }
    const isWax = (x: number, y: number): boolean => {
        const [r = 0, g = 0, b = 0, a = 0] = at(x, y)
        return a >= 128 && Math.min(r, g, b) > 150 && r - b <= 60
    }
    const roots: Point[] = []
    for (let i = 0; i < w * h; i++) {
        const [x, y] = [i % w, Math.floor(i / w)]
        if (burns(x, y)) {
            to.data.fill(0, i * 4, i * 4 + 4)
            if (isWax(x, y + 1) || isWax(x - 1, y + 1) || isWax(x + 1, y + 1)) {
                roots.push([x, y])
            }
        }
    }
    if (roots.length === 0) {
        return { picture: to, wick: before }
    }
    return { picture: to, wick: [Math.round(mean(roots.map(([x]) => x))), Math.min(...roots.map(([, y]) => y)) + 1] }
}

export function toStrip(frames: readonly Picture[]): Picture {
    const [w, h] = [frames[0]?.w ?? 1, frames[0]?.h ?? 1]
    const to = blank(w * frames.length, h)
    for (const [i, frame] of frames.entries()) {
        paste(frame, to, i * w, 0)
    }
    return to
}

function mean(all: readonly number[]): number {
    return all.reduce((sum, it) => sum + it, 0) / all.length
}

export interface RawTile {
    readonly corners: Readonly<Record<string, string>>
    readonly picture: Picture
}

const CORNERS = [
    ['NW', 0, 0],
    ['NE', 1, 0],
    ['SW', 0, 1],
    ['SE', 1, 1],
] as const

function filled({ w, h, data }: Picture, right: number, down: number): number {
    let count = 0
    for (let y = 0; y < h / 2; y++) {
        for (let x = 0; x < w / 2; x++) {
            count += (data[((y + (down * h) / 2) * w + x + (right * w) / 2) * 4 + 3] ?? 0) >= 128 ? 1 : 0
        }
    }
    return count / ((w * h) / 4)
}

/**
 * The 16 tiles in the order the game wants: tile `n` at column `n % 4`, row `n / 4`, its bits saying which corners
 * are ground (`TILESETS`). Which of the two names of a corner means ground is read off the pictures.
 */
export function toTileSheet(tiles: readonly RawTile[], size: number): { sheet: Picture; missing: number[] } {
    const full = new Map<string, number[]>()
    for (const { corners, picture } of tiles) {
        for (const [name, right, down] of CORNERS) {
            const called = corners[name] ?? ''
            full.set(called, [...(full.get(called) ?? []), filled(picture, right, down)])
        }
    }
    const [ground = ['']] = [...full].toSorted(([, a], [, b]) => mean(b) - mean(a))
    const sheet = blank(size * 4, size * 4)
    const missing = new Set(Array.from({ length: 15 }, (_, i) => i + 1))
    for (const { corners, picture } of tiles) {
        const bits = CORNERS.reduce((sum, [name], i) => sum | (corners[name] === ground[0] ? 1 << i : 0), 0)
        paste(toSize(picture, size, size), sheet, (bits % 4) * size, Math.floor(bits / 4) * size)
        missing.delete(bits)
    }
    return { sheet, missing: [...missing] }
}
