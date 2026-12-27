import { tau, clamp } from './bay.ts'
import { Paint, cream, ink, gold, red, hash } from './paint.ts'

// Sloping limestone ledges, fractured into slabs with a darker tidal band.
export function crag(p: Paint, x: number, y: number, z: number, w: number, h: number, d: number, c: number) {
    const n = 11
    const tilt = 0.6 * hash(x + z) - 0.3
    const spin = x * 5.12 + z
    for (let j = 0; j <= 4; j++) {
        const radius = [0.74, 1, 0.944, 0.71, 0.015][j] ?? 0
        for (let i = 0; i < n; i++) {
            const a = spin + (i * tau) / n
            const k = p.positions.length / 3
            const m = i < n - 1 ? k + 1 : k + 1 - n
            const r = radius * (0.77 + 0.37 * hash(i + spin))
            const dy = j === 0 ? -1 : j === 1 ? -0.35 : j === 2 ? 0.25 : j === 3 ? 0.72 : 0.93
            const l = dy + (hash(i * 11 + j + spin) - 0.5) * 0.23
            const dx = Math.sin(a) * r
            const yy = y + h * (l + dx * tilt)
            const wet = clamp((yy + 0.21) * 2.31)
            const warm = 0.67 + 0.31 * wet + 0.13 * hash(i * 3 + j + spin)
            p.vertex(x + w * (dx + tilt * l), yy, z + d * Math.cos(a) * r, c, warm)
            if (j > 0) {
                p.indices.push(k - n, m - n, k, k, m - n, m)
            }
        }
    }
}
export function pine(p: Paint, x: number, y: number, z: number, h: number) {
    const seed = hash(x + z)
    p.rod(0x5c3926, x, y - 0.31, z, x + 0.137, y + h * 0.77, z, 0.038 * h)
    const top = seed > 0.58
    const span = h * (top ? 0.34 : 0.094)
    const base = top ? 0.79 : 0.54
    p.rock(0x124a43, x, y + h * base, z, span, h * (top ? 0.29 : 0.57), span)
    for (let i = 0; i < 11; i++) {
        const a = i * 2.4
        const v = i / 10
        const t = top ? Math.sin(v * 2.91) * 0.28 + 0.71 : 0.25 + v * 0.75
        const r = span * (top ? 0.57 : 0.77 - 0.41 * v)
        const tone = top ? (i % 2 === 0 ? 0x66923a : 0x8fa744) : i % 2 === 0 ? 0x407a32 : 0x216341
        p.rock(tone, x + r * Math.sin(a), y + h * t, z + r * Math.cos(a), r, h * (top ? 0.171 : 0.19), r)
    }
}

export function ridges() {
    const p = new Paint()
    for (let layer = 0; layer < 3; layer++) {
        for (const side of [-1, 1]) {
            const seed = side * 1.85 + layer * 2.49
            for (let j = 0; j <= 21; j++) {
                for (let i = 0; i <= 126; i++) {
                    const x = side * (6 + 4.96 * j + 0.64 * i + 1.52 * Math.sin(0.2 * i))
                    const z = -74 - layer * 23 + i * 1.1 - 2.33 * j + 4 * Math.sin(j * 0.3 + seed)
                    const profile =
                        0.46 + 0.31 * Math.sin(i * 0.16 + seed * 2) + 0.23 * Math.sin(i * 0.49 + seed * 3 + j * 0.32)
                    const h = 3.2 + layer * 5.9 + 7 * profile + 0.61 * Math.min(i, 13)
                    const bank = Math.sin(j * 0.149) ** 0.76
                    const y = -2 + h * bank + 1.64 * hash(i * 1.7 + seed + j)
                    const k = p.positions.length / 3
                    const c = layer === 2 ? 0x336595 : layer === 1 ? 0x2c746e : y > h * 0.77 ? 0x628e3c : 0x2c633f
                    p.vertex(x, y, z, c, 0.69 + hash(k) * 0.55)
                    if (i * j > 0) {
                        const a = k - 128
                        if (side === 1) {
                            p.indices.push(a, k, k - 1, a, k - 127, k)
                        } else {
                            p.indices.push(a, k - 1, k, a, k, k - 127)
                        }
                    }
                }
            }
        }
    }
    return p.geometry()
}
function balcony(p: Paint, x: number, y: number, z: number, r: number, h: number) {
    for (let i = 0; i < 28; i++) {
        const a = (i * tau) / 28
        const b = ((i + 1) * tau) / 28
        const dx = x + Math.sin(a) * r
        const dz = z + Math.cos(a) * r
        if (i % 2 === 0) {
            p.rod(ink, dx, y, dz, dx, y + h, dz, 0.034)
        }
        for (const f of [0.5, 1]) {
            p.rod(ink, dx, y + h * f, dz, x + Math.sin(b) * r, y + h * f, z + Math.cos(b) * r, 0.036)
        }
    }
}
function beacon(p: Paint) {
    const x = 21.3,
        z = -39
    const tile = 0xc03820
    p.drum(0xe3b373, x, 2.31, z, 2.08, 2.35, 0.37)
    for (let i = 0; i < 5; i++) {
        const y = 3.25 + i * 1.64
        const r = 1.99 - i * 0.158
        p.drum(i % 2 === 0 ? cream : 0xf14120, x, y, z, r - 0.158, r, 1.64)
        const a = Math.cos(i * 2.63) * 0.39 - 0.41
        const dx = x + Math.sin(a) * (r - 0.072)
        const dz = z + Math.cos(a) * (r - 0.072)
        p.box(ink, dx, y, dz, 0.304, 0.606, 0.166)
        p.box(cream, dx, y - 0.352, dz, 0.47, 0.101, 0.25)
        p.box(gold, dx - 0.053, y + 0.04, dz + 0.092, 0.082, 0.39, 0.03)
    }
    p.drum(ink, x, 10.63, z, 1.68, 1.21, 0.31)
    p.drum(cream, x, 10.86, z, 1.86, 1.74, 0.16)
    balcony(p, x, 10.91, z, 1.746, 0.86)
    p.drum(tile, x, 11.29, z, 1.04, 1.06, 0.77)
    p.drum(ink, x, 11.73, z, 1.13, 1.15, 0.16)
    p.drum(0xffc556, x, 12.47, z, 0.94, 0.94, 1.38)
    for (let i = 0; i < 11; i++) {
        const a = (i * tau) / 11
        p.drum(ink, x + 0.94 * Math.sin(a), 12.41, z + 0.94 * Math.cos(a), 0.061, 0.061, 1.38)
    }
    p.drum(ink, x, 13.07, z, 1.23, 1.23, 0.157)
    p.drum(tile, x, 13.57, z, 0.069, 1.34, 0.935)
    p.ball(gold, x, 14.02, z, 0.19)
    p.rod(ink, x, 14, z, x, 15.39, z, 0.043)
    p.tri(red, x, 15.35, z, x, 14.59, z, x - 1.87, 15.11, z + 0.14)
}
export function cape() {
    const p = new Paint()
    beacon(p)
    for (let i = 0; i < 56; i++) {
        const a = i * 2.4
        const r = 2.9 + hash(i + 16) * 4.2
        const x = 21.3 + Math.sin(a) * r
        const z = -39 + Math.cos(a) * r
        crag(p, x, -0.17, z, 1.5 + hash(i) * 1.4, 3.9 - r * 0.49, 1.2 + hash(i + 12), i % 3 === 0 ? 0xd3793f : 0xfbb974)
    }
    crag(p, 21.3, 0, -39, 5.1, 3, 4.3, 0xf7b771)
    for (let i = 0; i < 22; i++) {
        const x = 23.85 + hash(i + 3) * 10
        const z = -41 - hash(i) * 5
        pine(p, x, 1, z, 3 + hash(43 + i) * 6)
    }
    return p.geometry()
}
