import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping } from 'three'

import { clamp } from './bay.ts'
import { hash } from './paint.ts'

const curve = (x: number) => x * x * (3 - 2 * x)

// One continuous patch of tissue. The channels carry height, marbling, cells
// and the fine scatter of points that catch the last light.
function band(n: number, size: number) {
    const knots = Float32Array.from({ length: n * n }, (_, i) => hash(i * 0.46 + n))
    const value = (x: number, y: number) => knots[(x % n) + (y % n) * n] ?? 0

    return (x: number, y: number) => {
        const u = ((x / size + 2) * n) % n
        const v = ((y / size + 2) * n) % n
        const i = Math.floor(u)
        const j = Math.floor(v)
        const s = curve(u - i)
        const t = curve(v - j)
        const a = value(i, j) * (1 - s) + value(i + 1, j) * s
        const b = value(i, j + 1) * (1 - s) + value(i + 1, j + 1) * s
        return a + (b - a) * t
    }
}
export function tissue() {
    const size = 512
    const data = new Uint8Array(size * size * 4)
    const low = band(5, size)
    const mid = band(17, size)
    const cobble = band(37, size)
    const grain = band(117, size)
    for (let j = 0; j < size; j++) {
        for (let i = 0; i < size; i++) {
            const k = (j * size + i) * 4
            const sea = low(i, j)
            const curl = mid(i, j)
            const x = i + 57 * sea + 8 * curl
            const y = j + 31 * low(j, i)
            const rough = grain(x, y)
            const cell = cobble(x + rough * 1.3, y)
            const crease = Math.abs(mid(x, y) + cell * 0.16 - 0.51)
            const pores = Math.abs(rough - 0.58)
            data[k] = 255 * clamp(sea * 0.39 + curl * 0.27 + cell * 0.23 + rough * 0.13)
            data[k + 1] = 255 * Math.exp(-crease * 43)
            data[k + 2] = 255 * clamp(cell + 0.17 * (rough - 0.5))
            data[k + 3] = 255 * clamp((hash(k) * 0.37 + cell * 0.69 + pores * 0.5 - 0.89) * 5)
        }
    }
    const map = new DataTexture(data, size, size)
    map.name = 'sunloop-membrane'
    map.magFilter = LinearFilter
    map.minFilter = LinearMipmapLinearFilter
    map.generateMipmaps = true
    map.wrapS = RepeatWrapping
    map.wrapT = RepeatWrapping
    map.needsUpdate = true
    return map
}
