import { sand } from './bay.ts'
import { pine as tree, crag } from './hills.ts'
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
        p.rock(0xffdd94, x, -0.48, 32, 11, 2.7, 9)
        p.rock(0x63aa54, x, 1, 49, 15, 7 + hash(x) * 12, 12)
        house(p, x, 1, 35, 4.4, 3 + hash(x) * 5)
        tree(p, x + 1, 1, 32, 2 + hash(x) * 4)
        p.rod(ink, x, 0, 27, x, 2.5, 27, 0.06)
        p.drum(i % 2 === 0 ? red : gold, x, 2.4, 27, 0.16, 1.45, 0.58)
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
