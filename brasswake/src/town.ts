import { fabric } from './materials.ts'
import type { Mesh } from './mesh.ts'
import { blue, gold, iron, linen, oak, red, shade, timber } from './mesh.ts'

const stone = 0x90897b
export function banner(m: Mesh, x: number, y: number, z: number, h = 1.7) {
    m.box(x, y + h, z, 0.105, 1, 0.1, timber)
    m.box(x, y + h + 0.25, z, 1.35, 0.08, 0.085, gold)
    m.surface = fabric.cloth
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
    m.surface = fabric.plank
    m.box(0, 0, 0.45, 3, 0.81, 0.83, oak)
    for (let j = -3; j <= 3; j++) {
        m.surface = fabric.plank
        const x = j * 0.5
        m.box(x, 0.8, 0.45, 0.49, 0.1, 1, shade(oak, 1 + j * 0.04))
        m.surface = fabric.cloth
        const cloth = j % 2 === 0 ? c : linen
        for (let i = 0; i < 4; i++) {
            const a = x - 0.25 + i * 0.125,
                b = a + 0.125
            const y = i % 2 ? 2.184 : 2.23
            const v = i % 2 ? 2.23 : 2.184
            m.quad([a, y, 1.15], [b, v, 1.15], [b, 2.84, 0], [a, 2.84, 0], shade(cloth, i % 2 ? 0.86 : 1))
        }
        m.quad(
            [x - 0.25, 2.84, 0],
            [x + 0.25, 2.84, 0],
            [x + 0.25, 2.23, -1.15],
            [x - 0.25, 2.23, -1.15],
            shade(cloth, 0.7),
        )
        m.box(x, 2, 1.13, 0.5, 0.24, 0.05, shade(cloth, 0.8))
        m.tri([x - 0.25, 2, 1.153], [x + 0.25, 2, 1.153], [x, 1.86, 1.153], shade(cloth, 0.79))
        m.surface = fabric.plain
        for (let k = 0; k < 3; k++) {
            m.box(x + 0.14 * k - 0.16, 0.9, 0.4 + 0.21 * (k % 2), 0.17, 0.18, 0.2, j < 0 ? 0xe83f0d : 0xe9be2f, 0.86)
        }
    }
    for (const s of [-1, 1]) {
        m.surface = fabric.plank
        m.tube([s * 1.43, 1.38, 1.01], [s * 0.86, 2.18, 1.01], 0.071, 0.076, timber, 4)
        m.box(1.43 * s, 0, 0.98, 0.13, 2.54, 0.13, timber)
        m.box(1.43 * s, 0, -0.86, 0.13, 2.54, 0.13, timber)
        m.box(0, 0.14, s * 0.46 + 0.45, 3.06, 0.13, 0.1, timber)
    }
}
export function lamp(m: Mesh) {
    m.surface = fabric.stone
    m.box(0, 0, 0, 0.42, 0.41, 0.42, stone, 0.71)
    m.surface = fabric.plank
    m.box(0, 0.4, 0, 0.136, 1.74, 0.136, timber)
    m.box(0, 2, 0, 0.42, 0.13, 0.42, iron)
    m.part = 1
    m.box(0, 2.13, 0, 0.31, 0.44, 0.31, 0xffc12c, 1.3)
    m.part = 0
    for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
            m.box(sx * 0.181, 2.09, sz * 0.181, 0.047, 0.51, 0.047, iron, 1, 0.024 * sx, 0.024 * sz)
        }
    }
    m.box(0, 2.57, 0, 0.55, 0.29, 0.55, iron, 0.12)
}
function horn(m: Mesh) {
    m.surface = fabric.stone
    for (let i = 0; i < 3; i++) {
        m.box(0, i * 0.23, 0, 2.1 - i * 0.38, 0.23, 1.63 - i * 0.34, stone)
    }
    for (const s of [-1, 1]) {
        m.box(0.46 * s, 0.68, 0, 0.156, 0.78, 0.23, timber)
        m.box(0.46 * s, 1.38, 0, 0.204, 0.114, 0.262, gold)
    }
    m.surface = fabric.metal
    m.tube([-0.97, 1.64, 0], [0.26, 1.49, 0], 0.112, 0.26, gold, 8)
    m.tube([0.26, 1.49, 0], [0.78, 1.68, 0], 0.26, 0.43, 0xf89616, 8)
    m.tube([0.78, 1.68, 0], [1.17, 2.05, 0], 0.43, 0.69, gold, 8)
    m.tube([1.17, 2.05, 0], [1.25, 2.13, 0], 0.735, 0.735, 0xffcb3a, 8)
    m.tube([1.25, 2.13, 0], [1.26, 2.14, 0], 0.59, 0.59, 0x4f260c, 8)
    m.box(-0.5, 0.795, 0, 0.64, 0.84, 0.12, blue)
    m.tri([-0.77, 1.24, 0.065], [-0.22, 1.24, 0.065], [-0.5, 0.93, 0.065], gold)
}
export function house(m: Mesh, roof: Mesh, tile: number, style: number) {
    const plaster = style === 1 ? 0xcfa265 : style === 2 ? 0xc1baa0 : 0xdfc389
    m.surface = fabric.plank
    m.box(0, 0, 0, 4.96, 0.066, 4.96, oak)
    m.surface = fabric.plaster
    m.box(0, 0, -2.31, 4.96, 3.72, 0.34, plaster)
    for (const s of [-1, 1]) {
        m.box(2.31 * s, 0, 0, 0.34, 3.72, 4.93, plaster)
    }
    m.surface = fabric.plank
    m.box(-0.85, 0.07, -0.8, 1.66, 0.79, 0.81, timber)
    m.box(-0.85, 0.86, -0.8, 1.84, 0.1, 0.92, oak)
    m.box(1.34, 0.07, -1, 1.12, 0.56, 2, red)
    for (const s of [-1, 1]) {
        m.surface = fabric.plaster
        const cx = 2.491 * s
        // Broken plaster exposes a few strips of the lath underneath.
        const z = 0.36 * style - 0.55
        m.tri([cx, 0.27, z - 0.67], [cx, 0.41, z + 0.64], [cx, 1.48, z + 0.14], 0x755034)
        m.tri([cx, 1.48, z + 0.14], [cx, 0.56, z + 0.43], [cx, 1.19, z + 0.68], 0x775638)
        m.surface = fabric.plank
        for (let k = 0; k < 6; k++) {
            m.box(cx, 0.43 + k * 0.145, z + 0.054 * k, 0.075, 0.083, 1.06 - 0.12 * k, shade(oak, 0.71 + 0.07 * k))
        }
        m.tube([cx, 0.95, z - 0.18], [cx, 1.74, z - 0.42], 0.034, 0.016, timber, 3)
        m.tube([cx, 1.74, z - 0.42], [cx, 1.94, z - 0.32], 0.017, 0.002, timber, 3)
        m.surface = fabric.plaster
        m.box(1.55 * s, 0.36, 2.23, 1.9, 3.36, 0.5, plaster)
        m.surface = fabric.plank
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
        if (style >= 2) {
            m.box(s * 2.15, 1.19, 2.61, 0.39, 1.11, 0.09, 0x345938)
        }
        // The overhanging gable sits on a row of projecting joists.
        roof.surface = fabric.plaster
        roof.box(0, 3.39, 2.58 * s, 5.31, 0.84, 0.34, plaster)
        roof.tri([-2.64, 3.99, 2.75 * s], [2.64, 3.99, 2.75 * s], [0, 6.21, 2.75 * s], plaster)
        roof.surface = fabric.plank
        roof.box(0, 3.27, 2.69 * s, 5.56, 0.23, 0.38, timber)
        roof.box(0, 3.97, 2.76 * s, 5.12, 0.16, 0.23, timber)
        for (let j = -3; j <= 3; j++) {
            roof.box(j * 0.76, 3.04, 2.55 * s, 0.18, 0.27, 0.74, oak, 0.88)
            roof.box(j * 0.76, 3.45, 2.76 * s, 0.14, 0.59, 0.16, timber)
            roof.box(2.59 * s, 3.22, j * 0.81, 0.81, 0.19, 0.14, oak)
        }
        roof.box(0, 3.64, 2.8 * s, 0.19, 2.48, 0.19, timber)
        for (const dir of [-1, 1]) {
            roof.tube([0, 5.51, 2.79 * s], [dir * 1.38, 4.01, 2.79 * s], 0.128, 0.128, timber, 4)
        }
        m.box(s * 1.5, 2.29, 2.65, 1.24, 0.128, 0.32, oak)
        for (const dir of [-1, 1]) {
            m.box(s * 1.5 + dir * 0.47, 1.14, 2.625, 0.11, 1.21, 0.21, timber)
        }

        roof.tube([0, 6.03, 2.837 * s], [2.67, 3.65, 2.837 * s], 0.16, 0.16, timber, 4)
        roof.tube([0, 6.03, 2.837 * s], [-2.67, 3.65, 2.837 * s], 0.16, 0.16, timber, 4)
        for (let i = 0; i < 6; i++) {
            const x = i * 0.47 * s
            const y = 6.29 - i * 0.47
            const c = shade(tile, (s === 1 ? 0.72 : 1.08) * (i % 2 === 0 ? 0.9 : 1))
            roof.surface = fabric.tile
            roof.quad(
                [x, y, -3.02],
                [x, y, 3.02],
                [x + 0.53 * s, y - 0.47, 3.02],
                [x + 0.53 * s, y - 0.47, -3.02],
                shade(c, 1.17),
                shade(c, 1.06),
                shade(c, 0.84),
                shade(c, 0.89),
            )
        }
        roof.surface = fabric.plank
        for (let j = -6; j <= 6; j++) {
            roof.box(s * 2.78, 3.37, j * 0.46, 0.27, 0.14, 0.438, shade(tile, 1 + 0.06 * (j % 3)), 0.89)
        }
        roof.box(2.68 * s, 3.43, 0, 0.37, 0.24, 5.81, timber)
    }
    m.surface = fabric.plaster
    m.box(0, 2.49, 2.23, 1.27, 1.17, 0.5, plaster)
    m.surface = fabric.plank
    m.box(0, 2.4, 2.5, 1.66, 0.19, 0.35, timber)
    roof.box(0, 3.43, 0, 5.26, 0.28, 5.26, timber)
    roof.box(0, 6.2, 0, 0.28, 0.21, 5.93, timber)
    roof.surface = fabric.stone
    for (let j = 0; j < 8; j++) {
        roof.box(
            1.42,
            3.79 + j * 0.32,
            -1.38,
            j % 2 ? 0.76 : 0.82,
            0.31,
            j % 2 ? 0.79 : 0.74,
            shade(stone, 0.79 + (j % 3) * 0.1),
            0.97,
        )
    }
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

export function bridge(m: Mesh) {
    m.surface = fabric.plank
    for (let j = -5; j <= 5; j++) {
        m.box(0, 0.01, j, 4.6, 0.08, 0.95, j % 2 === 0 ? oak : 0x9a6132)
        for (const side of [-1, 1]) {
            if (j % 2 === 0) {
                m.box(side * 2.18, -0.87, j, 0.21, 1.94, 0.21, timber)
            }
        }
    }
    for (const side of [-1, 1]) {
        m.box(2.18 * side, 0.73, 0, 0.16, 0.13, 9, timber)
    }
}

export function well(m: Mesh) {
    m.surface = fabric.stone
    m.tube([0, 0, 0], [0, 0.86, 0], 1, 1, stone, 8)
    m.tube([0, 0.86, 0], [0, 0.88, 0], 0.76, 0.76, 0x163245, 8)
    for (const s of [-1, 1]) {
        m.box(s * 0.873, 0.73, 0, 0.14, 1.88, 0.14, timber)
        m.quad([-1.18, 2.88, 0], [1.18, 2.88, 0], [1.18, 2.27, s], [-1.18, 2.27, s], s > 0 ? red : 0x6c2111)
    }
    m.tube([-1.03, 1.8, 0], [1.19, 1.8, 0], 0.12, 0.12, oak)
    m.box(0, 0.88, 0, 0.036, 0.9, 0.036, linen)
}
export function door(m: Mesh) {
    m.surface = fabric.plank
    m.box(0, 0, 0, 1.27, 2.4, 0.2, oak)
    for (let i = 0; i < 5; i++) {
        m.box(i * 0.25 - 0.5, 0, 0.1, 0.026, 2.4, 0.025, timber)
    }
    m.box(0.41, 1.18, 0.13, 0.145, 0.14, 0.14, gold)
}
