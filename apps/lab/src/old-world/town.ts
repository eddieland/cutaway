import type { Mesh } from './mesh.ts'
import { blue, dice, gold, iron, linen, oak, red, shade, timber } from './mesh.ts'

const stone = 0x90897b
export function banner(m: Mesh, x: number, y: number, z: number, h = 1.7) {
    m.box(x, y + h, z, 0.105, 1, 0.1, timber)
    m.box(x, y + h + 0.25, z, 1.35, 0.08, 0.085, gold)
    m.part = 2
    m.dye = 0.6
    for (const s of [-1, 1]) {
        m.quad(
            [x, y + h + 0.24, z + 0.05],
            [x + 0.55 * s, y + h + 0.24, z + 0.05],
            [x + 0.55 * s, y + 0.34, z + 0.05],
            [x, y, z + 0.05],
            blue,
        )
        m.tri([x, y + h * 0.86, z + 0.062], [x + 0.236 * s, y + h * 0.56, z + 0.062], [x, y + 0.386, z + 0.062], gold)
        m.quad(
            [x, y, z + 0.063],
            [x + 0.55 * s, y + 0.34, z + 0.063],
            [x + 0.55 * s, y + 0.405, z + 0.063],
            [x, y + 0.065, z + 0.063],
            gold,
        )
    }
    m.part = 0
    m.dye = 0
}
function stall(m: Mesh, c: number) {
    m.patch(0.48, 0.012, 0.11, 2.11, 1.21, 0x766044)
    m.box(0, 0, 0.45, 3, 0.81, 0.83, oak)
    for (let j = -3; j <= 3; j++) {
        const x = j * 0.5
        m.box(x, 0.8, 0.45, 0.49, 0.1, 1, shade(oak, 1 + j * 0.04))
        const cloth = j % 2 === 0 ? c : linen
        m.quad([x - 0.25, 2.23, 1.15], [x + 0.25, 2.23, 1.15], [x + 0.25, 2.84, 0], [x - 0.25, 2.84, 0], cloth)
        m.quad(
            [x - 0.25, 2.84, 0],
            [x + 0.25, 2.84, 0],
            [x + 0.25, 2.23, -1.15],
            [x - 0.25, 2.23, -1.15],
            shade(cloth, 0.7),
        )
        m.box(x, 2, 1.13, 0.5, 0.24, 0.05, shade(cloth, 0.8))
        m.tri([x - 0.25, 2, 1.153], [x + 0.25, 2, 1.153], [x, 1.86, 1.153], shade(cloth, 0.79))
        for (let k = 0; k < 3; k++) {
            m.box(x + 0.14 * k - 0.16, 0.9, 0.4 + 0.21 * (k % 2), 0.17, 0.18, 0.2, j < 0 ? 0xe83f0d : 0xe9be2f, 0.86)
        }
    }
    for (const s of [-1, 1]) {
        m.box(1.43 * s, 0, 0.98, 0.13, 2.54, 0.13, timber)
        m.box(1.43 * s, 0, -0.86, 0.13, 2.54, 0.13, timber)
        m.box(0, 0.14, s * 0.46 + 0.45, 3.06, 0.13, 0.1, timber)
    }
}
export function lamp(m: Mesh) {
    m.patch(0.25, 0.012, 0, 0.5, 0.36, 0x695339)
    m.box(0, 0, 0, 0.42, 0.41, 0.42, stone, 0.71)
    m.box(0, 0.4, 0, 0.136, 1.74, 0.136, timber)
    m.box(0, 2, 0, 0.42, 0.13, 0.42, iron)
    m.part = 1
    m.box(0, 2.13, 0, 0.31, 0.44, 0.31, 0xffc12c, 1.3)
    m.part = 0
    m.box(0, 2.57, 0, 0.55, 0.29, 0.55, iron, 0.12)
}
function horn(m: Mesh) {
    m.patch(0.24, 0.016, 0.14, 1.32, 1.17, 0x675236)
    for (let i = 0; i < 3; i++) {
        m.box(0, i * 0.23, 0, 2.1 - i * 0.38, 0.23, 1.63 - i * 0.34, stone)
    }
    for (const s of [-1, 1]) {
        m.box(0.46 * s, 0.68, 0, 0.156, 0.78, 0.23, timber)
        m.box(0.46 * s, 1.38, 0, 0.204, 0.114, 0.262, gold)
    }
    m.tube([-0.97, 1.64, 0], [0.26, 1.49, 0], 0.112, 0.26, gold, 8)
    m.tube([0.26, 1.49, 0], [0.78, 1.68, 0], 0.26, 0.43, 0xf89616, 8)
    m.tube([0.78, 1.68, 0], [1.17, 2.05, 0], 0.43, 0.69, gold, 8)
    m.tube([1.17, 2.05, 0], [1.25, 2.13, 0], 0.735, 0.735, 0xffcb3a, 8)
    m.tube([1.25, 2.13, 0], [1.26, 2.14, 0], 0.59, 0.59, 0x4f260c, 8)
    m.box(-0.5, 0.795, 0, 0.64, 0.84, 0.12, blue)
    m.tri([-0.77, 1.24, 0.065], [-0.22, 1.24, 0.065], [-0.5, 0.93, 0.065], gold)
}
export function house(m: Mesh, roof: Mesh, tile: number) {
    m.box(0, 0, 0, 4.96, 0.41, 4.96, stone)
    m.box(0, 0.41, -0.25, 4.96, 3.31, 4.46, 0xdfc389)
    for (const s of [-1, 1]) {
        m.box(1.55 * s, 0.36, 2.23, 1.9, 3.36, 0.5, 0xdfc389)
        for (const x of [0.65, 2.4]) {
            m.box(s * x, 0.14, 2.5, 0.2, 3.59, 0.19, timber)
        }
        for (const x of [-1.5, 1.5]) {
            m.box(2.5 * s, 0.18, x, 0.14, 3.6, 0.17, timber)
        }
        m.tube([s * 0.65, 2.25, 2.54], [s * 2.4, 3.55, 2.54], 0.114, 0.115, timber, 4)
        m.box(s * 1.5, 1.14, 2.5, 1, 1.19, 0.146, timber)
        m.part = 1
        m.box(s * 1.5, 1.24, 2.586, 0.816, 0.961, 0.024, 0x433525)
        m.part = 0
        m.box(s * 1.5, 1.12, 2.617, 0.078, 1.21, 0.057, timber)
        m.box(s * 1.5, 1.74, 2.618, 0.92, 0.08, 0.065, timber)
        m.box(s * 1.5, 1.02, 2.568, 1.25, 0.14, 0.36, oak)
        roof.tri([-2.57, 3.68, 2.5 * s], [2.57, 3.68, 2.5 * s], [0, 6.13, 2.5 * s], 0xc5a675)
        roof.box(0, 3.64, 2.51 * s, 0.2, 2.35, 0.18, timber)
        roof.tube([0, 6.03, 2.56 * s], [2.67, 3.65, 2.56 * s], 0.16, 0.16, timber, 4)
        roof.tube([0, 6.03, 2.56 * s], [-2.67, 3.65, 2.56 * s], 0.16, 0.16, timber, 4)
        for (let i = 0; i < 6; i++) {
            const x = i * 0.47 * s
            const y = 6.29 - i * 0.47
            const c = shade(tile, (s === 1 ? 0.72 : 1.08) * (i % 2 === 0 ? 0.9 : 1))
            roof.quad([x, y, -2.86], [x, y, 2.86], [x + 0.53 * s, y - 0.47, 2.86], [x + 0.53 * s, y - 0.47, -2.86], c)
        }
        roof.box(2.68 * s, 3.43, 0, 0.37, 0.24, 5.81, timber)
    }
    m.box(0, 2.49, 2.23, 1.27, 1.17, 0.5, 0xdfc389)
    m.box(0, 2.4, 2.5, 1.66, 0.19, 0.35, timber)
    m.box(0, 3.43, 0, 5.26, 0.28, 5.26, timber)
    roof.box(0, 6.2, 0, 0.28, 0.21, 5.93, timber)
    roof.box(1.42, 3.79, -1.38, 0.77, 2.56, 0.72, stone)
    roof.box(1.42, 6.33, -1.38, 0.92, 0.29, 0.91, 0x67574a)
}

export function square(m: Mesh) {
    m.at(-4, 0, -2, -0.92)
    horn(m)
    for (const side of [-1, 1]) {
        m.at(side * 7, 0, 1, -side * 0.48)
        stall(m, side === 1 ? blue : red)
        m.at(side * 8, 0, -5, -side * 0.59)
        stall(m, side === 1 ? 0xd58415 : 0x34723d)
        m.at(side * 3.8, 0, -7)
        lamp(m)
        m.at(side * 10, 0, 5)
        banner(m, 0, 1, 0)
        m.box(0, 0, 0, 0.14, 3, 0.14, timber)
    }
    m.at()
}

export function paving(m: Mesh) {
    const roll = dice(8642)
    for (let z = -22; z < 22; z++) {
        for (let x = -22; x < 22; x++) {
            const c = shade(
                Math.abs(x) + Math.abs(z) < 15 || Math.abs(x) < 3 ? 0xb69c72 : 0x68732b,
                0.92 + roll() * 0.14,
            )
            m.quad([x, 0, z], [x + 1, 0, z], [x + 1, 0, z + 1], [x, 0, z + 1], c, shade(c, 1.05), shade(c, 1.04), c)
            if (Math.abs(x) + Math.abs(z) < 13 && roll() < 0.45) {
                const f = roll() * 0.6
                m.at(x + f, 0, z + roll(), roll() * 6, 0.4 + roll() * 0.73)
                m.quad([0, 0.008, 0.21], [0.33, 0.008, 0.15], [0.38, 0.008, 0.42], [0.07, 0.008, 0.43], shade(c, 0.84))
                m.at()
            }
        }
    }
}
