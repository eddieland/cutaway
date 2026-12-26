import { Mesh, gold, iron, timber } from './mesh.ts'
import type { Batch } from './renderer.ts'

const white = 0xffffff
/** One skeleton. The part index selects a shoulder or hip pivot in the vertex shader. */
export function figure(far = false) {
    const m = new Mesh()
    m.part = 6
    m.patch(0, 0.023, 0, 0.41, 0.26, 0x493e2b)
    m.part = 0
    m.dye = 1
    m.box(0, 0.68, 0, 0.38, 0.57, 0.27, white, 1.36)
    m.dye = 3
    m.box(0, 1.25, 0.01, 0.32, 0.36, 0.32, white, 1.05)
    m.dye = 4
    m.box(0, 1.54, 0, 0.37, 0.13, 0.38, white, 0.89)
    for (const s of [-1, 1]) {
        const x = s * 0.119
        m.part = s === 1 ? 1 : 2
        m.dye = 2
        m.box(x, 0.24, 0, 0.175, 0.52, 0.205, white, 1.22)
        m.dye = 0
        m.box(x, 0.03, 0.032, 0.195, 0.26, 0.275, 0x432b1e, 0.85)
        m.part += 2
        m.dye = 1
        m.box(0.317 * s, 0.88, 0, 0.146, 0.37, 0.21, white, 1.32, -0.028 * s)
        m.dye = 3
        m.box(0.32 * s, 0.63, 0.045, 0.146, 0.27, 0.16, white, 1, 0, -0.04)
        if (!far) {
            m.dye = 0
            m.box(0.32 * s, 0.745, 0.022, 0.167, 0.117, 0.19, timber)
            m.box(0.32 * s, 0.867, 0.01, 0.17, 0.042, 0.22, 0xe0b25b)
        }
    }
    if (!far) {
        m.part = 0
        m.dye = 0
        m.box(0, 0.793, 0, 0.46, 0.102, 0.335, 0x40241b)
        m.box(0, 0.8, 0.178, 0.103, 0.086, 0.024, gold)
        m.box(0, 1.17, 0, 0.3, 0.12, 0.36, 0xebc889, 0.82)
        m.box(0, 1.405, 0.181, 0.08, 0.082, 0.075, 0xc87b49, 0.76)
        for (const s of [-1, 1]) {
            m.box(s * 0.089, 1.465, 0.18, 0.04, 0.048, 0.015, iron)
            m.dye = 4
            m.box(s * 0.15, 1.38, -0.015, 0.062, 0.217, 0.287, white)
            m.dye = 0
        }
        m.dye = 4
        m.box(0, 1.3, -0.12, 0.362, 0.26, 0.12, white)
        m.dye = 8
        m.tube([0, 1.59, 0], [-0.05, 1.7, -0.27], 0.208, 0.174, 0x954b26)
        m.dye = 5
        m.part = 5
        for (const s of [-1, 1]) {
            m.quad(
                [0, 1.27, -0.19],
                [s * 0.27, 1.22, -0.193],
                [s * 0.355, 0.39, -0.33],
                [0, 0.355, -0.407],
                0xf33a19,
                0xaa1210,
                0x920c0b,
                0xe22214,
            )
            m.quad([0, 0.355, -0.408], [s * 0.355, 0.39, -0.331], [s * 0.355, 0.432, -0.328], [0, 0.4, -0.404], gold)
            m.tri([0, 1.088, -0.274], [s * 0.108, 0.946, -0.277], [0, 0.73, -0.337], gold)
        }
        m.part = 0
        m.dye = 6
        m.box(0, 1.55, 0, 0.427, 0.2, 0.435, 0x93a6af, 0.71)
        m.box(0, 1.529, 0, 0.45, 0.052, 0.45, gold)
        m.dye = 7
        m.tube([0, 1.72, 0], [0, 1.94, -0.062], 0.054, 0.098, 0xed2b16, 5)
        m.tube([0, 1.94, -0.062], [0, 1.852, -0.29], 0.095, 0.023, 0xb80f09, 5)
        for (const s of [-1, 1]) {
            m.box(0.31 * s, 1.103, 0, 0.259, 0.179, 0.346, 0x8c98ac, 0.72, -0.046 * s)
            m.box(0.31 * s, 1.102, 0, 0.264, 0.046, 0.351, gold)
            m.box(0.119 * s, 0.247, 0, 0.194, 0.218, 0.246, 0x82909c, 0.86)
        }
        m.part = 3
        for (let i = 1; i <= 4; i++) {
            m.dye = 8 + i
            m.box(0.32, 0.06, 0, 0.055, 0.72, 0.057, i === 4 ? 0xa8bac4 : timber)
            if (i === 1) {
                m.box(0.32, 0.098, 0.071, 0.12, 0.23, 0.32, 0x99aabb)
            }
            if (i === 2) {
                m.box(0.32, 0.102, 0.01, 0.109, 0.115, 0.49, 0x788393)
            }
            if (i === 3) {
                m.box(0.32, -0.99, 0, 0.035, 1.21, 0.035, timber)
            }
            if (i === 4) {
                m.box(0.32, 0.51, 0.01, 0.07, 0.052, 0.34, gold)
            }
        }
    }
    return m
}

export function pose(
    b: Batch,
    x: number,
    y: number,
    z: number,
    a: number,
    coat: number,
    pants: number,
    skin: number,
    hair: number,
    step: number,
    left: number,
    right: number,
    hat: number,
) {
    const i = b.size++ * 12
    const d = b.data
    d[i] = x
    d[i + 1] = y
    d[i + 2] = z
    d[i + 3] = a
    d[i + 4] = coat
    d[i + 5] = pants
    d[i + 6] = skin
    d[i + 7] = hair
    d[i + 8] = step
    d[i + 9] = left
    d[i + 10] = right
    d[i + 11] = hat
}
