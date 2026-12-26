import { fabric } from './materials.ts'
import type { Point } from './mesh.ts'
import { Mesh, dice, TAU, shade, blue, gold, iron, linen, oak, red, timber } from './mesh.ts'
import { banner } from './town.ts'

export function tree(kind: number, close: boolean) {
    const m = new Mesh()
    m.surface = fabric.bark
    const pine = kind === 1
    m.tube([0, -0.36, 0], [0.39, 1.47, -0.11], 0.43, 0.237, timber, 5)
    m.tube([0.39, 1.44, -0.11], [-0.22, 2.94, 0.13], 0.28, 0.187, oak, 5)
    m.tube([-0.22, 2.92, 0.13], [0.29, 4.27, 0.19], 0.19, 0.093, timber, 4)
    for (const s of [-1, 1]) {
        m.tube([0.26, 1.56, 0], [1.32 * s, 2.54, 0.42 * s], 0.157, 0.114, timber, 4)
        m.tube([1.32 * s, 2.53, 0.42 * s], [1.65 * s, 3.46, 0.55 * s], 0.134, 0.02, timber, 4)
        m.tube([1.32 * s, 2.54, 0.42 * s], [1.81 * s, 2.91, 0.17 * s], 0.087, 0.014, timber, 4)
    }
    if (kind === 4) {
        return m
    }
    m.surface = fabric.plain
    m.part = 12
    const random = dice(624 + kind)
    if (pine) {
        for (let tier = 0; tier < 4; tier++) {
            const y = 1 + tier
            const r = 1.71 - tier * 0.31
            const count = close ? 11 : 6
            for (let j = 0; j < count; j++) {
                const a = ((j + tier * 0.34) * TAU) / count
                const b = a + TAU / count
                const x = Math.cos(a)

                const z = Math.sin(a)

                const u = Math.cos(b)

                const v = Math.sin(b)
                const t = r * (0.9 + random() * 0.13)
                const top: Point = [0.1, y + 1.6 + r * 0.61, 0]
                const c = shade(0x285341, 0.78 + random() * 0.5)
                m.tri([x * r, y, z * r], [u * r, y, v * r], top, c)
                m.tri(
                    [x * t, y + 0.36, z * t],
                    [u * t, y + 0.18 + random() * 0.42, v * t],
                    [0.1, top[1] + 0.09, 0],
                    shade(0xc3cfd4, 0.92 + 0.12 * Math.cos(a * 5 + tier)),
                )
                if (close) {
                    m.tri([x * r, y, z * r], [u * r, y, v * r], [(x + u) * r * 0.55, y - 0.42, (v + z) * r * 0.55], c)
                }
            }
        }
    } else {
        const green = kind === 3 ? 0x476738 : kind === 2 ? 0x96752a : 0x697133
        const count = close ? 28 : 6
        for (let i = 0; i < count; i++) {
            const a = i * 2.4
            const tier = i / count
            const r = (close ? 0.34 : 0.76) + random() * (close ? 0.4 : 0.48)
            const reach = (1 - tier * 0.79) * (close ? 1.68 + random() * 0.84 : 1.84)
            const x = Math.cos(a) * reach,
                z = Math.sin(a) * reach
            const y = 3.08 + tier * (kind === 2 ? 0.82 : 1.76) + random() * 0.29
            if (close && i % 3 === 0) {
                m.tube([x * 0.45, 2.65 + tier, z * 0.45], [x, y, z], 0.078, 0.03, timber, 3)
            }
            const top: Point = [x + 0.17, y + r * 0.64, z - 0.1]
            const bottom: Point = [x, y - r * 0.56, z + 0.15]
            const c = shade(green, 0.54 + tier * 0.38 + random() * 0.29)
            const n = close ? 6 : 5
            const rim = (j: number): Point => {
                const b = (j * TAU) / n + a
                const radius = r * (1 + 0.21 * Math.sin(b * 4 + a))
                return [x + Math.cos(b) * radius, y + r * 0.19 * Math.cos(b * 3), z + Math.sin(b) * radius * 0.88]
            }
            for (let j = 0; j < n; j++) {
                const left = rim(j),
                    right = rim(j + 1)
                const leaf = shade(c, 0.83 + random() * 0.28)
                if (close) {
                    const upper: Point = [
                        0.46 * left[0] + 0.54 * top[0],
                        top[1] - 0.049,
                        0.46 * left[2] + 0.54 * top[2],
                    ]
                    const b: Point = [0.46 * right[0] + 0.54 * top[0], top[1] - 0.049, 0.46 * right[2] + 0.54 * top[2]]
                    m.quad(left, right, b, upper, leaf, leaf, shade(leaf, 1.08), leaf)
                    m.tri(upper, b, top, shade(leaf, 1.07))
                } else {
                    m.tri(left, right, top, leaf, leaf, shade(leaf, 1.19))
                }
                m.tri(right, left, bottom, shade(leaf, 0.74), shade(leaf, 0.82), shade(c, 0.38))
                if (close && j % 2 === 0) {
                    const tip: Point = [left[0] * 1.12, left[1] - 0.27, left[2] * 1.16]
                    m.tri(left, right, tip, leaf, shade(leaf, 0.85), shade(c, 0.66))
                }
            }
        }
    }
    return m
}

export function obelisk(m: Mesh) {
    m.surface = fabric.stone
    m.box(0, -1, 0, 3, 2.14, 3, 0xa8522e, 0.91)
    m.box(0, 1.12, 0, 1.86, 6.3, 1.86, 0xe0954c, 0.65)
    m.box(0, 7.42, 0, 1.27, 1.42, 1.27, gold, 0)
    for (let j = 0; j < 3; j++) {
        m.box(0, 1.28 + j * 0.63, 0, 1.93, 0.18, 1.93, j === 2 ? gold : blue)
    }
}

export function peak(m: Mesh, snow: boolean) {
    m.surface = fabric.stone
    const base = snow ? 0x625749 : 0x403539
    const random = dice(853 + m.x * 17 + m.z * 23)
    m.part = 13
    const ridge = (j: number, t: number): Point => {
        const a = (j * TAU) / 22 + 0.23 * Math.sin(t * 6 + m.z)
        const r = (1 - t) * (j % 2 ? 8.4 : 14.3) * (1 + Math.sin(a * 3 + m.z + t * 8) * 0.25) + (snow ? 0 : 1.64)
        return [
            Math.cos(a) * r + t * 1.2,
            -4 + t * 20 + Math.sin(t * Math.PI) * Math.cos(a * 4) * 2.2,
            Math.sin(a) * r + t,
        ]
    }
    for (let j = 0; j < 22; j++) {
        for (let i = 0; i < 8; i++) {
            const t = i * 0.125
            const c = shade(base, 0.63 + random() * 0.57)
            m.quad(ridge(j, t), ridge(j + 1, t), ridge(j + 1, t + 0.125), ridge(j, t + 0.125), c, c, c, c)
        }
    }
    m.part = 0

    if (!snow) {
        m.part = 1
        m.tube([1.2, 15.8, 1], [1.2, 16.1, 1], 1.72, 1.53, 0xff5611, 7)
        m.tri([-0.62, 15, 1], [0.91, 15, 3], [0.4, -0.4, 9.5], 0xfc4814, 0xffc520, 0xff3b00)
        m.part = 0
    }
}

export function stump() {
    const m = new Mesh()
    m.tube([0, -0.24, 0], [0.08, 0.38, 0], 0.44, 0.35, timber, 5)
    m.tube([0.08, 0.38, 0], [0.08, 0.4, 0], 0.29, 0.29, 0xc69951, 5)
    return m
}

export function kindling(m: Mesh) {
    for (const s of [-1, 1]) {
        m.tube([-0.49, 0.12, 0.39 * s], [0.49, 0.12, -0.39 * s], 0.13, 0.13, timber, 4)
    }
}
export function fire() {
    const m = new Mesh()
    m.part = 14
    m.tube([0, 0.11, 0], [0.08, 1.04, 0], 0.39, 0, 0xf43d09, 5)
    m.tube([0.1, 0.1, 0.11], [-0.14, 0.75, 0.14], 0.36, 0, gold, 5)
    const random = dice(813)
    for (let i = 0; i < 24; i++) {
        m.dye = random()
        m.part = i < 8 ? 15 : 16
        const r = i < 8 ? 0.118 : 0.017
        const x = (random() - 0.5) * 0.64,
            z = (random() - 0.5) * 0.64
        m.quad([x - r, 0, z], [x + r, 0, z], [x + r * 0.6, r * 2.4, z], [x - r, r * 1.71, z], i < 8 ? 0x746965 : gold)
        m.part = 14
        if (i < 6) {
            m.tube([x, 0.11, z], [x + 0.14, 0.51 + random() * 0.62, z], 0.16, 0, i % 2 ? 0xff7614 : 0xffad20, 4)
        }
    }
    return m
}

/** The four walking pillars carry a whole broken watch post. */
export function colossus() {
    const m = new Mesh()
    m.surface = fabric.stone
    const moss = 0x637629
    const shale = 0x48555b
    m.box(0, 5.6, 0, 8.4, 5.92, 12.8, shale, 1.14)
    m.box(0, 10.8, 0, 10.1, 1.53, 15, moss, 0.86)
    m.box(0, 8.5, 6, 5.25, 5.8, 4.9, shale, 0.8, 0, 1.6)
    m.box(0, 11.5, 9.1, 5.53, 3.82, 5.17, 0x51594d, 0.86)
    // One deep jaw, a recessed mouth and a forward sloping bridge. Keep the eyes in shadow.
    m.box(0, 10.04, 11.3, 2.85, 1.14, 3.6, 0x66604c, 1.24)
    m.box(0, 11.14, 11.4, 3.39, 0.42, 3.66, 0x211d1a)
    m.box(0, 11.46, 11.6, 3.76, 1.46, 4.26, 0x847862, 0.74, 0, -0.48)
    m.box(0, 12.67, 11.53, 2.1, 1.79, 2.85, 0x726b58, 0.44, 0, -1.1)
    for (const s of [-1, 1]) {
        for (const k of [-1, 1]) {
            m.part = s === k ? 8 : 9
            m.box(3.83 * s, -1, 4.42 * k, 3.16, 8.69, 3.47, shale, 0.83, -0.81 * s)
            m.box(3.82 * s, 1.6, 4.42 * k, 3.24, 0.48, 3.48, 0x9a7130)
            for (let j = 0; j < 3; j++) {
                const y = 2.47 + j * 1.32
                m.box(3.53 * s, y, 4.42 * k, 3.14 - j * 0.064, 0.188, 3.59, 0x706b57, 0.94)
            }
            m.box(3.81 * s, -1, 4.42 * k, 3.47, 2.37, 3.97, 0x303433)
            m.part = 0
        }
        m.box(4.68 * s, 7.2, 0, 0.41, 3.81, 4.56, blue)
        m.box(4.69 * s, 7.48, 0, 0.43, 0.32, 4.61, gold)
        m.tube([s * 0.18, 14.35, 11.99], [s * 2.64, 14.87, 11.36], 0.59, 0.41, 0x94846b, 5)
        m.tube([s * 2.38, 13.42, 11.51], [s * 1.97, 12.48, 12.91], 0.54, 0.31, 0x5f5c4f, 5)
        m.quad(
            [s * 0.27, 12.55, 13.38],
            [s * 1.34, 12.22, 13.7],
            [s * 1.27, 11.72, 13.87],
            [s * 0.28, 11.91, 13.93],
            0x36312b,
        )
        m.tube([s * 0.73, 10.11, 10.31], [s * 1.87, 8.12, 8.52], 0.83, 0.28, 0x615e51, 5)
        m.box(1.66 * s, 13.02, 11.58, 1.72, 1.55, 0.79, 0x201d17)
        m.part = 1
        m.box(1.57 * s, 13.39, 12.04, 1.12, 0.69, 0.25, 0xffc82b)
        m.part = 0
        m.tube([1.77 * s, 14.3, 9.7], [6.37 * s, 17, 9.28], 0.94, 0.71, 0x957039, 5)
        m.tube([6.37 * s, 17, 9.28], [7.91 * s, 21.41, 8.47], 0.73, 0, linen, 5)
        m.tube([4.1 * s, 15.72, 9.56], [4.37 * s, 19.57, 10.71], 0.6, 0, linen, 5)
        m.tube([6.37 * s, 17, 9.28], [9.85 * s, 18.59, 10.77], 0.61, 0, gold, 5)
        m.tube([1.51 * s, 10.9, 12], [2.68 * s, 8.69, 13.83], 0.51, 0.05, linen)
        m.box(s * 2.43, 12, 0, 2.43, 6 + s * 2, 2.35, 0x8d8676)
        for (let i = 0; i < 3; i++) {
            m.box(s * 2.43 + i * 0.83 - 0.84, 18 + s * 2, 1, 0.46, 0.75, 0.63, 0x938d7b)
        }
        m.box(s * 2.43, 13.56, 1.17, 0.47, 1.54, 0.1, iron)
    }
    m.surface = fabric.metal
    m.tube([0, 15.4, 10.73], [0, 14.04, 11.98], 0.48, 0.063, 0xc6832f, 4)
    m.tube([0, 14.02, 11.91], [0, 13.34, 12.16], 0.35, 0.01, gold, 4)
    m.box(2.43, 20, 0, 0.19, 4, 0.19, timber)
    m.tri([2.43, 24, 0], [6, 23, 0], [2.43, 22, 0], red)
    banner(m, 2.45, 16.1, 1.3, 2.47)
    return m
}

export function shrine(m: Mesh) {
    m.surface = fabric.stone
    for (let j = 0; j < 6; j++) {
        m.box(0, j * 0.91 - 1, 0, 16 - j * 2, 1.2, 16 - j * 2, j % 2 ? 0xe0a253 : 0xca7333)
    }
    for (const s of [-1, 1]) {
        m.box(2 * s, 4.8, 0, 1.19, 4.2, 2, 0xc3742b)
        m.box(2 * s, 8.46, 0, 1.53, 0.31, 2.3, blue)
        m.box(2 * s, 8.88, 0, 1.62, 0.39, 2.36, gold)
    }
    m.box(0, 9.24, 0, 6.4, 0.71, 2.6, 0xeea544)
    m.tube([0, 8.86, 1.3], [0, 8.86, 1.68], 1.16, 1.13, gold, 8)
    m.tube([0, 8.86, 1.69], [0, 8.86, 1.77], 0.68, 0.64, 0x1b8d96, 8)
}

export function mushroom(m: Mesh) {
    m.tube([0, -0.6, 0], [0.36, 2.45, 0], 0.48, 0.3, 0xdcbf9a)
    m.tube([0.36, 2.34, 0], [0.26, 3.46, 0], 1.56, 0.77, 0xb52d17, 7)
    m.tube([0.36, 2.29, 0], [0.36, 2.41, 0], 1.58, 1.59, linen, 7)
    for (let i = 0; i < 6; i++) {
        const a = i * 1.047
        m.box(0.33 + Math.sin(a) * 1.13, 2.91, Math.cos(a) * 1.13, 0.29, 0.23, 0.28, linen, 0.62)
    }
}
export function stilt(m: Mesh) {
    m.surface = fabric.plank
    for (const s of [-1, 1]) {
        for (const k of [-1, 1]) {
            m.box(s * 1.6, -1, k * 1.6, 0.29, 4, 0.29, timber)
        }
        m.tube([1.72 * s, -0.34, 1.74], [-1.72 * s, 2.3, 1.74], 0.16, 0.16, oak, 4)
    }
    m.box(0, 2, 0, 5.2, 0.36, 4.7, timber)
    for (const s of [-1, 1]) {
        m.box(1.74 * s, 2.34, 0, 0.19, 2.52, 3.68, timber)
        for (const k of [-1, 1]) {
            m.box(1.77 * s, 2.23, 1.77 * k, 0.25, 2.68, 0.25, timber)
            m.tube([1.6 * s, 1.03, 1.6 * k], [0.62 * s, 2.14, 1.6 * k], 0.11, 0.12, oak, 4)
        }
    }
    m.box(0, 2.36, 0, 3.52, 2.32, 3.52, oak)
    m.part = 1
    for (const s of [-1, 1]) {
        m.box(0.81 * s, 3, 0, 0.75, 1, 3.89, 0xffaa21)
        m.box(0, 3, 0.81 * s, 3.89, 1, 0.75, 0xffaa21)
    }
    m.part = 0
    for (const s of [-1, 1]) {
        m.box(0, 3.42, 1.96 * s, 3.54, 0.073, 0.06, timber)
        m.box(1.96 * s, 3.42, 0, 0.06, 0.073, 3.54, timber)
        for (const k of [-1, 1]) {
            m.box(0.81 * k, 3, 1.96 * s, 0.075, 1.05, 0.064, timber)
            m.box(1.96 * s, 3, 0.81 * k, 0.064, 1.05, 0.075, timber)
        }
    }
    m.surface = fabric.straw
    const rise = 2.35 + (m.x % 5) * 0.36
    m.box(0, 4.67, 0, 5.1, rise, 5.1, m.z % 3 === 0 ? 0x674324 : 0x2e5d50, 0.26)
    m.box(0, 4.6 + rise, 0, 1.41, 0.88, 1.41, timber, 0.21)
}
