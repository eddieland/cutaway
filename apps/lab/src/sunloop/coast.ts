import { sand } from './bay.ts'
import { gunwale } from './holiday.ts'
import { Paint, cream, gold, red, ink, hash } from './paint.ts'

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
function tree(p: Paint, x: number, y: number, z: number, h: number) {
    p.drum(0x704137, x, y + h * 0.19, z, h * 0.035, h * 0.07, h * 0.44)
    p.rock(0x126656, x, y + h * 0.6, z, h * 0.25, h * 0.46, h * 0.26)
    p.rock(0x499246, x - h * 0.12, y + h * 0.64, z + h * 0.1, h * 0.26, h * 0.27, h * 0.3)
    p.rock(0x4a993f, x + h * 0.05, y + h * 0.76, z, h * 0.29, h * 0.3, h * 0.27)
}
function house(p: Paint, x: number, y: number, z: number, w: number, h: number) {
    p.box(hash(x) > 0.5 ? cream : 0xffcb83, x, y + h / 2, z, w, h, w * 0.8)
    p.box(hash(z) > 0.4 ? red : 0xc74129, x, y + h, z, w + 0.26, 0.34, w * 0.95)
    p.box(cream, x + w * 0.29, y + h + 0.3, z, 0.45, 0.8, 0.46)
    for (let i = -1; i <= 1; i += 2) {
        p.box(0x13667a, x + (i * w) / 4, y + 0.66 * h, z + w * 0.41, 0.48, 0.84, 0.15)
    }
}
export function coast() {
    const p = new Paint()
    for (let i = 0; i < 36; i++) {
        const a = i * 0.62
        const r = 125 + hash(i) * 42
        if (Math.abs(Math.sin(a)) > 0.69 || Math.cos(a) < 0) {
            p.rock(0x518fa1, r * Math.sin(a), -5, -r * Math.cos(a), 55, 14 + hash(a) * 28, 42)
        }
    }
    for (const side of [-1, 1]) {
        for (let i = 0; i < 25; i++) {
            const z = i * 3 - 41
            const x = side * (39 + Math.sin(i * 0.32) * 5 - 14 * Math.exp(-i * 0.24))
            const h = 2.7 + hash(i + side) * 3.5
            p.rock(0xc88c65, x, -0.7, z, 7, h, 7)
            p.rock(0xffd18a, x - side * 1.5, -0.2, z, 6, h * 0.56, 5.5)
            p.rock(0x6dad46, x + side * 2, h * 0.42, z, 6, h * 0.54, 6)
            p.rock(0x347d5d, x + side * 11, 0, z, 13, h * 1.9, 13)
            tree(p, x, h * 0.62, z, 2 + hash(i * 0.1) * 5)
            if (i > 2 && i % 2 === 0) {
                house(p, x - side * 2, h * 0.74, z, 3 + hash(z) * 2, 2.8 + hash(x) * 2)
            }
            p.rock(0xb08163, x - side * 7, -0.45, z, 2, 1 + hash(i) * 2, 2)
        }
    }
    for (let i = -8; i <= 8; i++) {
        const x = i * 4.8
        p.rock(0xffdd94, x, -0.48, 32, 11, 2.7, 9)
        p.rock(0x63aa54, x, 1, 49, 15, 7 + hash(x) * 12, 12)
        house(p, x, 1, 35, 4.4, 3 + hash(x) * 5)
        tree(p, x + 1, 1, 32, 2 + hash(x) * 4)
        p.rod(ink, x, 0, 27, x, 2.5, 27, 0.06)
        p.drum(i % 2 === 0 ? red : gold, x, 2.4, 27, 0.16, 1.45, 0.58)
    }
    // Long banks of cream above the headlands.
    for (let i = 0; i < 15; i++) {
        const a = i * 2.4 + 0.45
        const x = Math.sin(a) * 146
        const z = Math.cos(a) * 146
        if (z < -80 && Math.abs(x) < 66) {
            continue
        }
        const y = 21 + 43 * hash(i)
        p.ball(0xfff9db, x, y, z, 24, 1.1, 18)
        for (let j = -2; j <= 2; j++) {
            const r = 8 + hash(j + i) * 5
            p.ball(0xfffeed, x + 7 * j, y + 0.8, z, r, (3 - Math.abs(j)) * r * 0.22, r)
        }
    }
    // Beacon above the eastern rocks.
    const x = 23
    p.rock(0xffd999, x, 0, -39, 5, 4, 5)
    for (let i = 0; i < 5; i++) {
        p.drum(i % 2 === 0 ? cream : red, x, 3.4 + i * 1.45, -39, 1.58 - i * 0.12, 1.7 - i * 0.12, 1.47)
        p.box(ink, x, 3.4 + i * 1.45, -37.36 - i * 0.12, 0.29, 0.57, 0.25)
    }
    p.drum(ink, x, 10, -39, 1.46, 1.46, 0.34)
    p.drum(gold, x, 10.85, -39, 0.96, 0.96, 1.4)
    p.drum(red, x, 12, -39, 0.06, 1.43, 1.2)
    p.rod(ink, x, 11, -39, x, 13.2, -39, 0.055)
    p.tri(red, x, 13.2, -39, x, 12.55, -39, x - 1.82, 12.8, -39)
    return p.geometry()
}

export function boat() {
    const p = new Paint()
    gunwale(p)
    p.ball(red, 0, 0, 0, 3.5, 0.74, 1.15)
    p.ball(cream, 0, 0.43, 0, 3.5, 0.23, 1.15)
    p.box(ink, 0.65, 0.72, 0, 1.5, 0.42, 1.36)
    p.rod(ink, 0, 0, 0, 0, 6.7, 0, 0.054)
    p.rod(ink, 0, 1, 0, -2.9, 1, 0, 0.042)
    p.tri(red, 0, 6.7, 0, -1.3, 6.5, 0, 0, 6.24, 0)
    p.tri(cream, 0.13, 6.01, 0, 0.13, 1, 0, 3, 1, 0)
    for (let j = 0; j < 12; j++) {
        const y = 1 + j * 0.44
        const x = -0.1 - (12 - j) * 0.237
        const c = j === 4 || j === 5 ? gold : cream
        const bow = Math.sin(j * 0.262) * 0.29
        const next = Math.sin((j + 1) * 0.262) * 0.29
        p.tri(c, -0.1, y, 0, x, y, bow, x + 0.237, y + 0.44, next)
        p.tri(c, -0.1, y, 0, x + 0.237, y + 0.44, next, -0.1, y + 0.44, 0)
    }
    return p.geometry()
}
export function buoy() {
    const p = new Paint()
    p.drum(gold, 0, 0.1, 0, 0.68, 0.72, 0.27)
    for (let i = 0; i < 3; i++) {
        p.drum(i === 1 ? cream : red, 0, 0.34 + i * 0.2, 0, 0.53 - i * 0.1, 0.63 - i * 0.1, 0.2)
    }
    p.drum(ink, 0, 1, 0, 0.052, 0.052, 0.66)
    p.box(ink, 0, 1.13, 0, 0.55, 0.056, 0.08)
    p.ball(red, 0, 1.42, 0, 0.154)
    return p.geometry()
}
export function kelp() {
    const p = new Paint()
    for (let i = 0; i < 134; i++) {
        const x = hash(i) * 44 - 22
        const z = hash(i + 700) * 31 - 17
        const y = sand(x, z)
        for (let j = -2; j <= 2; j++) {
            const seed = i * 13 + j
            const h = Math.min(-y - 0.54, 0.49 + hash(seed + 72) * 2.25)
            const a = hash(seed) * 6.28
            const c = j === 0 ? 0x0cb797 : j % 2 ? 0x79c550 : 0x2c965e
            for (let k = 0; k <= 5; k++) {
                const u = k * 0.2
                const w = (0.03 + 0.06 * hash(seed + 14)) * (k === 5 ? 0.035 : 0.6 + 0.5 * Math.sin(u * 3.14))
                const xx = x + j * 0.1 + 0.17 * Math.sin(a + u * 5.7) * u + j * 0.12 * u * u
                const zz = z + Math.cos(a) * 0.41 * u
                const yy = y - 0.22 + h * u
                const index = p.positions.length / 3
                const twist = a + 0.96 * u
                for (const side of [-1, 1]) {
                    p.vertex(xx + w * side * Math.sin(twist), yy, zz + w * side * Math.cos(twist), c, 0.62 + 0.44 * u)
                }
                if (k > 0) {
                    p.indices.push(index - 2, index, index + 1, index - 2, index + 1, index - 1)
                }
            }
        }
    }
    return p.geometry()
}
