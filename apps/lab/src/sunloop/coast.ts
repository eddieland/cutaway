import { sand, tau } from './bay.ts'
import { pine as tree, crag } from './hills.ts'
import { Paint, cream, gold, red, ink, hash } from './paint.ts'
import { promenade } from './strand.ts'

function scallop(p: Paint, x: number, y: number, z: number, r: number, a: number) {
    for (let i = 0; i <= 24; i++) {
        const u = i / 24
        const angle = a + 2.43 * (u - 0.5)
        const spread = r * (0.67 + Math.sin(Math.PI * u) * 0.38) * (i % 2 ? 1 : 0.94)
        for (let j = 0; j <= 4; j++) {
            const t = j / 4
            const height = spread * Math.sin(t * 2.71) * 0.31 * Math.sin(Math.PI * u) + 0.023
            const k = p.positions.length / 3
            const c = j === 4 ? 0xffefe1 : i % 2 ? 0xff9769 : 0xd77249
            p.vertex(x + spread * t * Math.sin(angle), y + height, z + spread * t * Math.cos(angle), c)
            if (i * j > 0) {
                p.indices.push(k - 6, k - 1, k, k - 6, k, k - 5)
            }
        }
    }
}

export function shelf() {
    const p = new Paint()
    const width = 92
    for (let j = 0; j <= 90; j++) {
        for (let i = 0; i <= width; i++) {
            const x = i - 46
            const z = j - 57
            p.vertex(x, sand(x, z), z, 0xffe4a2, 0.98 + hash(i + j * 193) * 0.045)
            const k = j * (width + 1) + i
            if (i < width && j < 90) {
                p.indices.push(k, k + width + 1, k + 1, k + 1, k + width + 1, k + width + 2)
            }
        }
    }
    // Tiny things stay sharp while the far bank dissolves.
    for (let i = 0; i < 124; i++) {
        const x = hash(i - 73) * 38 - 19
        const z = hash(i * 1.38) * 32 - 18
        const y = sand(x, z)
        if (i % 4 !== 1) {
            scallop(p, x + 0.27, sand(x + 0.27, z), z, 0.16 + 0.12 * hash(i), i * 1.76)
        }
        const r = 0.07 + 0.34 * hash(233 + i)
        p.rock(0xb99562, x + 0.07, y + 0.013, z + 0.04, r * 1.19, 0.032, r)
        if (i % 3) {
            p.rock(i % 2 ? 0xcda16f : 0xf9d798, x, y + 0.02, z, r, r * 0.49, r * 0.84)
        } else {
            for (let j = 0; j < 5; j++) {
                const a = j * 1.257
                const u = Math.cos(a) * 0.21
                const v = Math.sin(a) * 0.21
                p.tri(
                    red,
                    x + v * 0.27,
                    y + 0.036,
                    z - u * 0.27,
                    x - v * 0.27,
                    y + 0.036,
                    z + u * 0.27,
                    x + u,
                    y + 0.058,
                    z + v,
                )
            }
        }
    }
    return p.geometry()
}
// Shells, roofs and the main trees lead the index buffer. The short
// range for simple water omits only small fittings and extra foliage.
class Bank extends Paint {
    readonly detail: number[] = []
    defer(start: number) {
        for (let j = start; j < this.indices.length; j++) {
            this.detail.push(this.indices[j] ?? 0)
        }
        this.indices.length = start
    }
    finish() {
        const simple = this.indices.length
        for (const k of this.detail) {
            this.indices.push(k)
        }
        return { geometry: this.geometry(), simple }
    }
}
function house(p: Bank, x: number, y: number, z: number, w: number, h: number) {
    const stucco = hash(x) < 0.45 ? cream : hash(z) > 0.41 ? 0xffcd80 : 0xff966d
    const tile = hash(z) > 0.4 ? 0xdb562c : 0xc74129
    const shutters = hash(x * 2) > 0.36 ? 0x10736c : 0x4589b5
    const floor = y + h
    p.box(stucco, x, y + h / 2, z, w, h, w * 0.8)
    p.box(0xd99960, x, floor - 0.18, z, w + 0.09, 0.13, w * 0.8 + 0.12)
    for (const sign of [-1, 1]) {
        const eave = z + sign * w * 0.4
        p.tri(stucco, x - w * 0.5, floor, eave, x + w * 0.5, floor, eave, x, floor + 0.88, eave)
        const angle = -sign * Math.atan(1.76 / w)
        p.box(tile, x + sign * w * 0.25, floor + 0.44, z, Math.hypot(w / 2, 0.88) + 0.42, 0.16, w * 0.8 + 0.42, angle)
        const tiles = p.indices.length
        for (let i = -7; i <= 7; i++) {
            const a = z + (i * (w * 0.8 + 0.38)) / 14
            p.rod(i % 3 === 0 ? 0xff9848 : 0xf47736, x, floor + 1, a, x + sign * (w / 2 + 0.2), floor + 0.04, a, 0.062)
        }
        p.defer(tiles)
    }
    p.rod(tile, x, floor + 1.06, z - w * 0.4 - 0.24, x, floor + 1.06, z + w * 0.4 + 0.24, 0.117)
    p.box(cream, x + w * 0.29, floor + 0.74, z, 0.45, 1.36, 0.46)
    p.box(tile, x + w * 0.29, floor + 1.41, z, 0.57, 0.15, 0.58)
    for (const front of [-1, 0, 1]) {
        if (x * front > 0 && z !== 35) {
            continue
        }
        const trim = (c: number, u: number, v: number, d: number, a: number, b: number, r: number) => {
            if (front === 0) {
                p.box(c, x + u, v, z - w * 0.4 - d, a, b, r)
            } else {
                p.box(c, x + front * (w * 0.5 + d), v, z + u, r, b, a)
            }
        }
        trim(0xffe5bf, 0, y + 1, 0.024, 1.21, 2.23, 0.12)
        trim(0x163649, 0, y + 1, 0.108, 0.97, 2.03, 0.068)
        trim(shutters, 0, y + 0.93, 0.146, 0.85, 1.84, 0.038)
        const step = p.indices.length
        trim(0x785039, 0, y + 0.069, 0.19, 1.31, 0.174, 0.41)
        trim(0xffefbc, 0, y + 0.164, 0.19, 1.33, 0.061, 0.42)
        trim(0x18495b, 0, y + 1.48, 0.172, 0.58, 0.51, 0.023)
        trim(cream, 0, y + 1.48, 0.195, 0.044, 0.51, 0.021)
        trim(cream, 0, y + 1.48, 0.195, 0.58, 0.041, 0.021)
        trim(0xe69926, -0.32, y + 0.91, 0.213, 0.077, 0.112, 0.076)
        trim(0xa55931, 0, y + 2.19, 0.131, 1.43, 0.094, 0.25)
        for (const side of [-1, 1]) {
            trim(0x18495b, side * 0.159, y + 0.669, 0.169, 0.251, 0.623, 0.027)
            trim(shutters, side * 0.159, y + 0.669, 0.182, 0.18, 0.58, 0.024)
        }
        p.defer(step)
        for (let v = floor - 0.99; v > y + 2.26; v -= 1.85) {
            for (const u of [-0.85, 0.85]) {
                trim(0x915544, u, v, 0.026, 0.91, 1.28, 0.064)
                trim(0x15425a, u, v, 0.069, 0.78, 1.14, 0.042)
                const glazing = p.indices.length
                const sky = hash(x + u * v) > 0.55 ? 0x408594 : 0x30637b
                trim(sky, u, v + 0.36, 0.089, 0.74, 0.361, 0.009)
                trim(0x934521, u, v + 0.649, 0.128, 1.01, 0.081, 0.247)
                trim(cream, u, v, 0.092, 0.037, 1.14, 0.018)
                trim(cream, u, v + 0.18, 0.093, 0.78, 0.046, 0.018)
                p.defer(glazing)
                trim(cream, u, v - 0.64, 0.094, 1, 0.109, 0.26)
                for (const sign of [-1, 1]) {
                    const at = u + sign * 0.595
                    trim(shutters, at, v, 0.1, 0.336, 1.18, 0.11)
                    const hinges = p.indices.length
                    trim(0x164b56, at, v - 0.43, 0.17, 0.307, 0.058, 0.034)
                    trim(0x164b56, at, v + 0.43, 0.17, 0.307, 0.058, 0.034)
                    p.defer(hinges)
                }
            }
        }
    }
}
export function coast() {
    const p = new Bank()
    for (const side of [-1, 1]) {
        for (let i = 0; i < 25; i++) {
            const z = i * 3 - 41
            const x = side * (39 + Math.sin(i * 0.32) * 5 - 14 * Math.exp(-i * 0.24))
            const h = 2.7 + hash(i + side) * 3.5
            crag(p, x, -0.6, z, 7, h, 6.2, 0xd18d4a)
            crag(p, x - side * 2.4, 0, z, 4.7, h * 0.42, 4.5, 0xffbe7c)
            crag(p, x + side * 4.3, 0, z, 6.35, h * 1.05, 6, 0x89a32f)
            crag(p, x + side * 16, 0, z, 12, 5.96 + hash(z) * 2.89, 11, 0x658c31)
            for (let j = 0; j < 6; j++) {
                const grove = p.indices.length
                const k = i + 7 * j + side * 1.67
                tree(p, x + side * (hash(k) * 4), h * 0.62, z + hash(k * 6.45) * 3, 2.57 + hash(k + 1) * 4.3)
                crag(
                    p,
                    x - side * (4 + 3 * hash(k)),
                    0.04,
                    z + 2 * hash(k + 8),
                    1.6,
                    0.33 + hash(k + 3),
                    1.47,
                    j % 2 === 0 ? 0xf2b375 : 0xce8351,
                )
                if (j < 5) {
                    const r = 0.67 + hash(k + 0.6) * 0.92
                    p.rock(0x457433, x - side * 4.48, h * 0.445, z + j * 0.55, r, r * 0.71, r)
                    p.rock(
                        j % 2 ? 0x81a537 : 0x9eaf38,
                        x - side * 4.56,
                        h * 0.54,
                        z + j * 0.55,
                        r * 0.81,
                        r * 0.67,
                        r * 0.85,
                    )
                }
                if (j > 1) {
                    p.defer(grove)
                }
            }
            if (i % 2 === 0) {
                const base = h * 0.515
                house(p, x - side * 2.37, base, z, 3.72, 3.63 + hash(z) * 1.78)
                tree(p, x - side * 3.36, base, z + 2.11, 4.3 + hash(i + 3.7) * 4)
            }
        }
    }
    for (let i = -8; i <= 8; i++) {
        const x = i * 4.8
        promenade(p, x, i)
        house(p, x, 1.73, 35, 4.4, 3.89 + hash(x) * 4)
    }
    return p.finish()
}

export function buoy() {
    const p = new Paint()
    // Stamped float, two bands of enamel and the bell in its iron cage.
    const brass = 0xc08a39
    const brassLight = 0xffc66b
    const sections = [
        [-0.49, 0.071, ink],
        [-0.31, 0.42, ink],
        [-0.15, 0.637, 0x395655],
        [-0.058, 0.656, 0x7f5b2d],
        [0.016, 0.691, red],
        [0.086, 0.714, gold],
        [0.209, 0.714, gold],
        [0.24, 0.671, 0xe8870f],
        [0.264, 0.588, red],
        [0.29, 0.552, red],
        [0.509, 0.51, red],
        [0.525, 0.506, cream],
        [0.674, 0.483, cream],
        [0.702, 0.483, 0xd34228],
        [0.811, 0.413, red],
        [0.836, 0.331, red],
        [0.86, 0.104, ink],
    ] as const
    for (const [y, r, c] of sections) {
        for (let i = 0; i < 64; i++) {
            const a = (tau * i) / 64
            const k = p.positions.length / 3
            const m = i === 63 ? k - 63 : k + 1
            p.vertex(r * Math.sin(a), y, r * Math.cos(a), c, 0.973 + hash(i) * 0.047)
            if (k >= 64) {
                p.indices.push(k - 64, m - 64, k, k, m - 64, m)
            }
        }
    }
    for (let i = 0; i < 60; i++) {
        const a = (tau * i) / 60
        const x = Math.sin(a)
        const z = Math.cos(a)
        if (i % 5 === 0) {
            p.rod(ink, x * 0.66, 0.21, z * 0.66, x * 0.799, 0.27, z * 0.799, 0.016)
            p.ball(brass, x * 0.65, 0.245, z * 0.65, 0.023)
        }
        const b = (tau * (i + 1)) / 60
        const h = 0.258 - 0.098 * Math.sin(a * 6) ** 2
        const j = 0.258 - 0.098 * Math.sin(b * 6) ** 2
        p.rod(0xe5c994, 0.79 * x, h, 0.79 * z, 0.79 * Math.sin(b), j, 0.79 * Math.cos(b), 0.021)
        p.rock(i % 2 ? 0x928671 : 0x4f6642, 0.682 * x, hash(i) * 0.131 - 0.11, 0.682 * z, 0.039, 0.026, 0.034)
    }
    for (const side of [-1, 1]) {
        const x = side * 0.263
        p.drum(brass, x, 0.864, 0, 0.071, 0.091, 0.095)
        p.rod(ink, x, 0.86, 0, x, 1.43, 0, 0.023)
        p.rod(ink, x, 1.43, 0, 0, 1.56, 0, 0.026)
    }
    p.rod(ink, 0, 0.95, 0, 0, 1.6, 0, 0.027)
    p.ball(brass, 0, 0.995, 0, 0.046)
    p.drum(brass, 0, 1.304, 0, 0.085, 0.134, 0.21)
    p.drum(brassLight, 0, 1.15, 0, 0.133, 0.223, 0.103)
    p.drum(0x905128, 0, 1.088, 0, 0.223, 0.227, 0.029)
    p.drum(brassLight, 0, 1.426, 0, 0.052, 0.09, 0.032)
    p.ball(red, 0, 1.627, 0, 0.087)
    return p.geometry()
}

export function kelp() {
    const p = new Paint()
    for (let i = 0; i < 134; i++) {
        const x = hash(i) * 44 - 22
        const z = hash(i + 700) * 31 - 17
        if (x < -18.5 && Math.abs(z - 8) < 1.63) {
            continue
        }
        const y = sand(x, z)
        const span = 0.39 + hash(i + 215) * 0.69
        const count = 1 + Math.floor(hash(18 * i + 331) * 4)
        for (let m = 0; m < 6; m++) {
            const u = x + 0.45 * (hash(m + i * 23) - 0.5)
            const v = z + 0.68 * (hash(m + i * 17) - 0.5)
            const pebble = 0.018 + 0.074 * hash(31 * m + i)
            p.rock(m % 2 ? 0x907850 : 0xc2a774, u, sand(u, v) + pebble * 0.31, v, pebble, 0.71 * pebble, 1.32 * pebble)
        }
        for (let j = -count; j <= count; j++) {
            const seed = i * 13 + j
            const h = Math.min(-y - 0.54, 0.54 + hash(seed + 72) * 2.36 * span)
            const a = hash(seed) * 6.28
            const c = j === 0 ? 0x0cb797 : j % 2 ? 0x79c550 : 0x2c965e
            for (let k = 0; k <= 12; k++) {
                const u = k / 12
                const w = (0.03 + 0.06 * hash(seed + 14)) * (k === 12 ? 0.035 : 0.6 + 0.5 * Math.sin(u * 3.14))
                const xx = x + j * 0.061 + 0.23 * Math.sin(a + u * 5.7) * u + j * 0.123 * u * u + span * u * u * 0.39
                const zz = z + Math.cos(a) * 0.64 * (0.13 + u)
                const yy = y - 0.22 + h * u - 0.203 * Math.abs(j) * u ** 4 * span
                const index = p.positions.length / 3
                const twist = a + 1.7 * u + Math.sin(u * 12.75 + a) * 0.34
                for (const side of [-1, 0, 1]) {
                    const ridge = side === 0 ? w * 0.39 : 0
                    p.vertex(
                        xx + w * side * Math.sin(twist) + ridge * Math.cos(twist),
                        yy,
                        zz + w * side * Math.cos(twist) - ridge * Math.sin(twist),
                        c,
                        (side === 0 ? 0.78 : 0.51) + 0.69 * u,
                    )
                }
                if (k > 0) {
                    const d = index
                    p.indices.push(d - 3, d, d + 1, d - 3, d + 1, d - 2, d - 2, d + 1, d + 2, d - 2, d + 2, d - 1)
                }
            }
        }
    }
    return p.geometry()
}
