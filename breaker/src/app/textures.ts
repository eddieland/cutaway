/** The two pictures the water is made of, painted once at the start from seeded noise. */
import {
    ClampToEdgeWrapping,
    DataTexture,
    FloatType,
    LinearFilter,
    LinearMipmapLinearFilter,
    NearestFilter,
    RGBAFormat,
    RepeatWrapping,
    UnsignedByteType,
} from 'three'

import { createRng } from '../core/rng.ts'
import { ACROSS, ROWS, SHAPES, SLICES } from '../core/wave.ts'

const SIDE = 512

/** Smooth noise that repeats after `cells` cells. */
function tileNoise(rng: () => number, cells: number): (u: number, v: number) => number {
    const grid = Float32Array.from({ length: cells * cells }, rng)
    const at = (x: number, y: number): number => grid[(y % cells) * cells + (x % cells)] ?? 0
    return (u, v) => {
        const x = u * cells
        const y = v * cells
        const [i, j] = [Math.floor(x), Math.floor(y)]
        const fx = (x - i) ** 2 * (3 - 2 * (x - i))
        const fy = (y - j) ** 2 * (3 - 2 * (y - j))
        const low = at(i, j) + (at(i + 1, j) - at(i, j)) * fx
        const high = at(i, j + 1) + (at(i + 1, j + 1) - at(i, j + 1)) * fx
        return low + (high - low) * fy
    }
}

/** Distance to the edges of a tiling of cells: the web that foam draws on water. */
function tileWeb(rng: () => number, cells: number): (u: number, v: number) => number {
    const px = Float32Array.from({ length: cells * cells }, rng)
    const py = Float32Array.from({ length: cells * cells }, rng)
    return (u, v) => {
        const x = u * cells
        const y = v * cells
        const [i, j] = [Math.floor(x), Math.floor(y)]
        let first = 9
        let second = 9
        for (let b = -1; b <= 1; b++) {
            for (let a = -1; a <= 1; a++) {
                const k = ((j + b + cells) % cells) * cells + ((i + a + cells) % cells)
                const d = Math.hypot(i + a + (px[k] ?? 0) - x, j + b + (py[k] ?? 0) - y)
                if (d < first) {
                    second = first
                    first = d
                } else if (d < second) {
                    second = d
                }
            }
        }
        return Math.max(0, 1 - (second - first) * 2.4)
    }
}

/** Red and green: the slope of ripples. Blue: webs of foam. Alpha: soft clouds. */
export function paintWater(): DataTexture {
    const rng = createRng(77)
    const next = (): number => rng.next()
    const octaves = [6, 13, 27, 55, 111].map((cells) => tileNoise(next, cells))
    const webs = [tileWeb(next, 9), tileWeb(next, 21), tileWeb(next, 47)]
    const height = new Float32Array(SIDE * SIDE)
    const data = new Uint8Array(SIDE * SIDE * 4)
    for (let y = 0; y < SIDE; y++) {
        for (let x = 0; x < SIDE; x++) {
            const [u, v] = [x / SIDE, y / SIDE]
            let sum = 0
            let part = 0.5
            for (const noise of octaves) {
                sum += noise(u, v) * part
                part *= 0.52
            }
            height[y * SIDE + x] = sum
            const [wide = 0, middle = 0, fine = 0] = webs.map((web) => web(u + sum * 0.04, v + sum * 0.03))
            const at = (y * SIDE + x) * 4
            data[at + 2] = Math.min(255, (wide * 0.5 + middle * 0.34 + fine * 0.22) * (0.55 + sum * 0.6) * 255)
            data[at + 3] = Math.min(255, sum * 255)
        }
    }
    for (let y = 0; y < SIDE; y++) {
        for (let x = 0; x < SIDE; x++) {
            const at = (x0: number, y0: number): number =>
                height[((y0 + SIDE) % SIDE) * SIDE + ((x0 + SIDE) % SIDE)] ?? 0
            const i = (y * SIDE + x) * 4
            data[i] = Math.max(0, Math.min(255, 128 + (at(x + 1, y) - at(x - 1, y)) * 1500))
            data[i + 1] = Math.max(0, Math.min(255, 128 + (at(x, y + 1) - at(x, y - 1)) * 1500))
        }
    }
    const texture = new DataTexture(data, SIDE, SIDE, RGBAFormat, UnsignedByteType)
    texture.name = 'water-noise'
    texture.wrapS = RepeatWrapping
    texture.wrapT = RepeatWrapping
    texture.magFilter = LinearFilter
    texture.minFilter = LinearMipmapLinearFilter
    texture.generateMipmaps = true
    texture.anisotropy = 8
    texture.needsUpdate = true
    return texture
}

function floats(name: string, data: Float32Array<ArrayBuffer>, width: number, height: number): DataTexture {
    const texture = new DataTexture(data, width, height, RGBAFormat, FloatType)
    texture.name = name
    texture.wrapS = ClampToEdgeWrapping
    texture.wrapT = ClampToEdgeWrapping
    texture.magFilter = NearestFilter
    texture.minFilter = NearestFilter
    texture.needsUpdate = true
    return texture
}

/** The same table of curves the rider touches. */
export function sliceTexture(): DataTexture {
    return floats('wave-slices', Float32Array.from(SLICES), ACROSS, ROWS * SHAPES.length)
}

/** A few rows of numbers for every column of the sea. */
export function columnTexture(columns: number, rows: number): { texture: DataTexture; data: Float32Array } {
    const data = new Float32Array(columns * rows * 4)
    return { texture: floats('wave-columns', data, columns, rows), data }
}
