import { fabric } from '../materials.ts'
import { Mesh, gold, oak, timber } from '../mesh.ts'
import { cut } from '../tailoring.ts'

// Each site has a fixed half and a piece that turns about its local origin.
// The nest stays put when the fisher takes down the drying cloth.
function lantern(m: Mesh, x: number, z: number) {
    m.box(x, 0, z, 0.1, 2.14, 0.1, timber)
    m.box(x, 2.04, z, 0.42, 0.12, 0.42, timber)
    m.box(x, 2.16, z, 0.28, 0.39, 0.28, 0xffd678)
    m.box(x, 2.55, z, 0.48, 0.23, 0.48, 0x354751, 0.16)
}
export function pans() {
    const m = new Mesh()
    m.surface = fabric.plank
    for (const s of [-1, 1]) {
        for (let i = 0; i < 3; i++) {
            const x = s * (3.24 + i * 0.11)
            const z = i * 1.94 + 0.48
            m.box(x, -0.13, z, 1.23, 0.34, 1.77, timber)
            m.box(x, 0.2, z, 1.16, 0.04, 1.69, 0x49a7af)
            for (const k of [-1, 1]) {
                m.box(x + 0.6 * k, 0.21, z, 0.06, 0.13, 1.82, oak)
                m.box(x, 0.21, z + 0.88 * k, 1.23, 0.13, 0.07, oak)
            }
            m.tube([x, 0.24, z], [x + 0.14, 0.57 + 0.25 * Math.sin(i * 4 + s), z - 0.17], 0.52, 0, 0xfff9de, 6)
        }
    }
    for (const s of [-1, 1]) lantern(m, s * 3.22, 4.99)
    for (const x of [2.67, 3.66]) m.box(x, -0.18, 0.84, 0.21, 2.18, 0.24, timber)
    m.box(3.19, 1.78, 0.84, 1.8, 0.16, 1.39, oak)
    m.box(3.66, 1.21, 0.84, 0.25, 0.22, 0.29, gold)
    for (let i = 0; i < 11; i++) {
        m.at(3.16, 1.92, 0.84, i * 0.571)
        m.tube([-0.47, 0.14, 0.52], [0.49, 0.23, 0.72], 0.12, 0.092, i % 2 ? oak : timber, 4)
        m.tube([-0.58, 0.37, 0.63], [0.36, 0.2, 0.67], 0.062, 0.085, i % 3 ? 0xd39948 : oak, 4)
    }
    return m
}
export function rack() {
    const m = new Mesh()
    m.surface = fabric.plank
    for (const s of [-1, 1]) {
        m.box(0, 0, s * 0.86, 0.14, 3.26 + 0.13 * s, 0.13, timber)
        m.box(0, 2.82, s * 0.86, 0.16, 0.24, 0.15, 0xe7bb6e)
    }
    m.box(0, 2.89, 0, 0.16, 0.12, 2.34, oak)
    m.surface = fabric.linen
    for (let i = 0; i < 6; i++) {
        const z = i * 0.26 - 0.78
        const y = 1.28 + 0.36 * Math.cos(i * 1.29)
        m.quad(
            [0, 2.94, z],
            [0, 2.94, z + 0.26],
            [0.42, y, z + 0.26],
            [0.56, y - 0.16, z],
            0xf05a2c,
            0xc23414,
            0xa93017,
            0xeb6730,
        )
        m.tri([0.42, y, z + 0.26], [0.56, y - 0.16, z], [0.45, y - 0.46, z + 0.16], 0xfad585)
    }
    return m
}

export function table() {
    const m = new Mesh()
    m.surface = fabric.stone
    for (const s of [-1, 1]) {
        const x = s * 3.84
        lantern(m, x, 1.31)
        for (let i = 0; i < (s < 0 ? 8 : 4); i++) {
            m.box(x, i * 0.61 - 0.12, -1.28, 0.83, 0.59, 1.12, i === 3 ? 0xbeb59a : i % 2 ? 0x78695b : 0x98816c, 1)
        }
        m.box(x, s < 0 ? 4.72 : 2.3, -1.28, 1.25, 0.21, 1.45, 0x567776)
        m.box(x, -0.16, 2.74, 1.16, 0.97, 2.34, 0x735342, 0.84)
        m.box(x, 0.75, 2.74, 1.44, 0.14, 2.54, 0xe1ad61)
        m.box(x, 0.89, 2.74, 1.52, 0.08, 2.31, 0xb6331a)
        for (let i = 0; i < 4; i++) {
            const z = 1.91 + i * 0.53
            m.box(x, 0.96, z, 0.83, 0.18, 0.44, 0xf8b652, 0.7)
            m.box(x + 0.06, 1.14, z, 0.09, 0.01, 0.26, 0xffe6a1)
        }
    }
    m.box(-3.77, 4.91, -1.28, 0.85, 0.87, 1.11, 0xbaa38a, 1.08, 0.28)
    m.box(-3.45, 5.78, -1.28, 0.92, 0.71, 1.11, 0x86715a, 1, 0.59)
    return m
}
export function beam() {
    const m = new Mesh()
    m.surface = fabric.plank
    m.box(0, 0, 0, 0.43, 4.93, 0.58, timber)
    for (const y of [0.1, 3.9, 4.68]) m.box(0, y, 0, 0.49, 0.17, 0.65, gold)
    m.surface = fabric.brass
    cut(m, 0xe49837, 6, [4.13, 0.41, 0.41, 0, 0], [4.62, 0.39, 0.39, 0, 0])
    return m
}
