import { fabric } from './materials.ts'
import type { Point } from './mesh.ts'
import { Mesh, TAU, shade, blue, gold, iron, linen, oak, red, timber } from './mesh.ts'
import { banner } from './town.ts'

export function tree(kind: number) {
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
    if (pine) {
        for (let i = 0; i < 3; i++) {
            m.tube([0, 1 + i * 1.21, 0], [0, 4 + i * 0.94, 0], 1.71 - i * 0.36, 0, 0x2e5243)
            m.tube([0, 1.68 + i * 1.19, 0], [0, 4.08 + i * 0.94, 0], 1.39 - i * 0.34, 0, 0xe1e8df)
        }
    } else {
        const green = kind === 3 ? 0x476738 : kind === 2 ? 0x907326 : 0x677824
        // Lobed silhouettes share light along the ragged outer rim, with a dark underside.
        const crown = (x: number, y: number, z: number, r: number, pigment: number) => {
            const top: Point = [x + r * 0.19, y + r * 0.5, z - 0.19]
            const base: Point = [x, y - r * 0.35, z]
            const rim = (j: number): Point => {
                const a = (TAU * j) / 9 + x
                const span = r * (0.94 + 0.17 * Math.sin(a * 4))
                return [x + span * Math.cos(a), y + r * 0.105 * Math.cos(a * 3), z + span * 0.796 * Math.sin(a)]
            }
            const light = (j: number) => shade(pigment, 0.78 + 0.27 * Math.cos((TAU * j) / 9 + x + 1))
            for (let j = 0; j < 9; j++) {
                m.tri(rim(j), rim(j + 1), top, light(j), light(j + 1), shade(pigment, 1.47))
                m.tri(rim(j), rim(j + 1), base, light(j), light(j + 1), shade(pigment, 0.31))
            }
        }
        crown(-1.39, 3.23, -0.46, 1.32, green)
        crown(1.38, 3.61, 0.61, 1.17, green)
        crown(0.16, 4.18, 0.14, 1.86, kind === 2 ? 0xb88d2b : 0x798735)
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
    const base = snow ? 0x687589 : 0x403539
    m.tube([0, -3, 0], [1.2, 13, 1], 8.5, 1.7, base, 7)
    m.tube([0.91, 9.28, 0.72], [1.2, 16, 1], 3.56, snow ? 0 : 1.6, snow ? 0xe3edf2 : 0x712a1c, 7)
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
    m.part = 1
    m.tube([0, 0.11, 0], [0.08, 1.04, 0], 0.39, 0, 0xf43d09, 5)
    m.tube([0.1, 0.1, 0.11], [-0.14, 0.75, 0.14], 0.36, 0, gold, 5)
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
    m.box(0, 10.6, 11, 3.92, 2.87, 4.24, 0x76745e, 0.86, 0, 0.34)
    m.box(0, 11.25, 13.32, 3.12, 0.23, 0.25, iron)
    for (const s of [-1, 1]) {
        for (const k of [-1, 1]) {
            m.part = s === k ? 8 : 9
            m.box(3.83 * s, -1, 4.42 * k, 3.16, 8.69, 3.47, shale, 0.83, -0.81 * s)
            m.box(3.82 * s, 1.6, 4.42 * k, 3.24, 0.48, 3.48, 0x9a7130)
            m.box(3.81 * s, -1, 4.42 * k, 3.47, 2.37, 3.97, 0x303433)
            m.part = 0
        }
        m.box(4.68 * s, 7.2, 0, 0.41, 3.81, 4.56, blue)
        m.box(4.69 * s, 7.48, 0, 0.43, 0.32, 4.61, gold)
        m.box(1.81 * s, 13.32, 11.48, 1.45, 1.32, 0.55, iron)
        m.part = 1
        m.box(1.84 * s, 13.56, 11.78, 0.91, 0.68, 0.21, 0xffc82b)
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
    m.box(0, 2.36, 0, 3.52, 2.32, 3.52, oak)
    m.part = 1
    for (const s of [-1, 1]) {
        m.box(0.81 * s, 3, 0, 0.75, 1, 3.56, 0xffaa21)
        m.box(0, 3, 0.81 * s, 3.56, 1, 0.75, 0xffaa21)
    }
    m.part = 0
    m.surface = fabric.straw
    m.box(0, 4.67, 0, 5.1, 2.98, 5.1, 0x2e5d50, 0.26)
    m.box(0, 7.58, 0, 1.41, 0.88, 1.41, timber, 0.21)
}
