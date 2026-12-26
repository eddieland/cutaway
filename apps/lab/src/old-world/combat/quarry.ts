import { fabric } from '../materials.ts'
import { Mesh, gold, iron, linen, shade } from '../mesh.ts'
import { colossus } from '../wild.ts'

// Set the pivot between the rear hooves. The field giant's walking tags would slide a foot
// almost a whole tile even on this miniature, so plant all four feet on this copy.
export function kilnRam() {
    const m = colossus()
    for (let i = 0; i < m.vertices.length; i += 9) {
        const x = m.vertices[i] ?? 0
        const z = m.vertices[i + 2] ?? 0
        m.vertices[i] = -z - 4.42
        m.vertices[i + 2] = x
        const part = m.vertices[i + 6]
        if (part === 8 || part === 9) {
            m.vertices[i + 6] = 0
        }
    }
    return m
}
function round(m: Mesh, x: number, y: number, z: number, r: number, h: number, color: number) {
    m.tube([x, y - h, z], [x, y, z], 0.41 * r, r, shade(color, 0.84), 8)
    m.tube([x, y, z], [x, y + h, z], r, r * 0.56, color, 8)
}
export function maltRook() {
    const m = new Mesh()
    const plum = 0x324356
    for (const s of [-1, 1]) {
        m.tube([-0.07, 0.04, s * 0.17], [0.04, 0.49, s * 0.16], 0.043, 0.056, 0xe48119)
        for (const t of [-1, 1]) {
            m.tube([-0.09, 0.068, s * 0.17], [-0.32, 0.028, s * 0.17 + t * 0.07], 0.06, 0.021, gold)
        }
    }
    round(m, 0.06, 0.74, 0, 0.45, 0.41, plum)
    round(m, -0.1, 0.67, 0, 0.375, 0.26, 0xba6922)
    for (let i = -1; i <= 1; i++) {
        m.tube(
            [0.2, 0.74, i * 0.078],
            [0.92, 0.99 - Math.abs(i) * 0.17, i * 0.145],
            0.136,
            0.03,
            i === 0 ? 0x127f79 : plum,
            5,
        )
    }
    round(m, -0.14, 1.06, 0, 0.32, 0.12, gold)
    round(m, -0.21, 1.28, 0, 0.348, 0.27, 0x23263a)
    for (const s of [-1, 1]) {
        m.tube([-0.34, 1.3, s * 0.24], [-0.39, 1.31, s * 0.319], 0.118, 0.096, linen)
        m.tube([-0.4, 1.31, s * 0.3], [-0.432, 1.31, s * 0.34], 0.06, 0.053, 0x120b0a)
        m.tube([-0.48, 1.39, s * 0.23], [-0.248, 1.447, s * 0.34], 0.056, 0.042, 0x73311a)
    }
    m.tube([-0.45, 1.24, 0], [-0.96, 1.14, 0], 0.19, 0.008, gold, 5)
    m.tube([-0.43, 1.13, 0], [-0.82, 1.09, 0], 0.124, 0.01, 0xcf5718, 4)
    for (let j = 0; j < 3; j++) {
        m.tube([-0.37 + j * 0.14, 1.49, 0], [-0.32 + j * 0.21, 1.81 - j * 0.07, 0], 0.103, 0.04, 0xe23d17, 5)
    }
    return m
}
export function feathers() {
    const m = new Mesh()
    for (let i = 0; i < 4; i++) {
        const y = -0.12 * i
        m.tube([0, 0, 0], [0.63 - i * 0.079, y, 0], 0.127, 0.047, i % 2 ? 0x14535a : 0x167874, 5)
        m.tube([0.54 - i * 0.079, y, 0.014], [0.69 - i * 0.079, y - 0.025, 0.015], 0.066, 0.009, 0xffbc4e, 5)
    }
    return m
}

export function fenLatch() {
    const m = new Mesh()
    const shell = 0x13605d
    m.surface = fabric.metal
    for (const s of [-1, 1]) {
        for (let i = -1; i <= 1; i++) {
            const x = i * 0.38
            m.tube([x * 0.56, 0.55, 0.32 * s], [x, 0.66, 0.68 * s], 0.11, 0.084, 0x995036, 5)
            m.tube([x, 0.66, 0.68 * s], [x * 1.43, 0, 0.82 * s], 0.1, 0.024, 0xac622b, 5)
        }
    }
    round(m, 0, 0.63, 0, 0.62, 0.22, 0x7b3720)
    round(m, 0, 0.88, 0, 0.71, 0.16, 0xba7729)
    round(m, 0, 1.04, 0, 0.68, 0.23, shell)
    round(m, 0.02, 1.28, 0, 0.42, 0.085, 0x408575)
    for (const s of [-1, 1]) {
        m.tube([-0.37, 1.13, s * 0.25], [-0.55, 1.49, s * 0.31], 0.071, 0.052, iron)
        round(m, -0.55, 1.49, s * 0.31, 0.12, 0.103, 0xffdc54)
        round(m, -0.637, 1.49, s * 0.34, 0.067, 0.072, 0x211205)
        m.tube([0.19, 1.21, s * 0.26], [0.47, 1.66, s * 0.34], 0.124, 0, 0xffb839, 6)
    }
    m.box(-0.61, 0.68, 0, 0.052, 0.14, 0.33, 0x1c1211)
    for (let i = -1; i <= 1; i++) {
        m.box(-0.648, 0.784, i * 0.102, 0.061, 0.078, 0.067, linen)
    }
    return m
}

export function pincer() {
    const m = new Mesh()
    m.surface = fabric.metal
    m.tube([0, 0, 0], [-0.28, 0.12, 0], 0.083, 0.157, 0x875226)
    round(m, -0.32, 0.127, 0, 0.24, 0.21, 0xbb4321)
    for (const side of [-1, 1]) {
        m.tube([-0.35, 0.13 + side * 0.08, 0], [-0.64, 0.13 + side * 0.24, 0], 0.113, 0.103, 0xe2692e)
        m.tube([-0.64, 0.13 + side * 0.24, 0], [-0.89, 0.13 + side * 0.085, 0], 0.107, 0.012, gold)
    }
    return m
}
