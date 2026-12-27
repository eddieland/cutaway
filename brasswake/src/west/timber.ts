import { fabric } from '../materials.ts'
import { gold, iron, linen, Mesh, oak, shade, timber } from '../mesh.ts'
import type { Point } from '../mesh.ts'
import { floor, foot, ropeHeight } from './places.ts'

const tar = 0x412b28
const deal = 0xca8950
const oxide = 0x9d3925
const patina = 0x397473

// The same rails leave the jig, lie by the road and fit the sockets on the sill.
export function ladder(carry = false) {
    const m = new Mesh()
    m.surface = fabric.plank
    for (const s of [-1, 1]) {
        const z = s * 0.43
        m.box(0, 0, z, 0.122, 4.43, 0.13, deal)
        for (const y of [0.01, 4.24]) {
            m.box(0, y, z, 0.153, 0.181, 0.162, oxide)
            m.box(0, y + 0.07, z, 0.159, 0.038, 0.164, gold)
        }
        for (const y of [0.38, 2.24, 3.72]) {
            for (const dy of [-0.044, 0.038]) m.box(0, y + dy, z, 0.156, 0.069, 0.155, linen)
        }
    }
    for (let i = 0; i < 11; i++) m.box(0, 0.33 + i * 0.374, 0, 0.096, 0.094, 1.045, 0xeebc72)
    if (carry) {
        // A folded leather pad sits under the lower rail at the balance point.
        m.surface = fabric.leather
        m.box(0, 2.04, -0.515, 0.188, 0.32, 0.077, tar)
        const v = m.vertices
        for (let i = 0; i < v.length; i += 9) {
            const d = (v[i + 1] ?? 0) - 2.2
            v[i + 1] = (v[i + 2] ?? 0) + 0.43
            v[i + 2] = -d
            v[i + 8] = (v[i + 8] ?? 0) + 36 * 32
        }
    }
    return m
}

export function bench(m: Mesh) {
    m.at(-9, 0, -1)
    m.surface = fabric.plank
    for (const s of [-1, 1]) {
        for (const z of [-0.33, 0.33]) m.box(s * 1.21, 0, z, 0.16, 1.23, 0.16, timber)
        m.box(0, 0.83, s * 0.27, 3.74, 0.15, 0.17, deal)
        m.box(s * 1.21, 0.64, 0, 0.19, 0.19, 1.11, oak)
    }
    for (let i = -3; i <= 3; i++) m.box(i * 0.4, 0.98, 0, 0.086, 0.07, 0.85, linen)
    m.tube([-1.1, 0.07, 0], [-1.1, 0.35, 0], 0.3, 0.3, oxide)
    m.at()
}

function brokenArch(m: Mesh) {
    m.at(-73, 3.3, -1, 1.32, 0.88)
    m.surface = fabric.stone
    for (const s of [-1, 1]) {
        for (let i = 0; i < 6; i++) m.box(s * 5.75, i * 1.42, 0, 2.9 - i * 0.13, 1.41, 3.8, i % 2 ? 0x736057 : 0x645557)
        m.box(s * 5.75, 8.2, 0, 2.57, 0.67, 4.29, deal)
        const edge = (a: number, r: number, side: number): Point => [s * Math.cos(a) * r, 8.84 + Math.sin(a) * r, side * 1.9]
        for (let i = 0; i < (s < 0 ? 8 : 3); i++) {
            const a = i * 0.193
            const b = a + 0.19
            const c = i % 3 ? 0x968271 : 0xb79c76
            for (const d of [-1, 1]) {
                m.quad(edge(a, 4.8, d), edge(b, 4.8, d), edge(b, 6.7, d), edge(a, 6.7, d), c)
                const r = d < 0 ? 4.8 : 6.7
                m.quad(edge(a, r, 1), edge(b, r, 1), edge(b, r, -1), edge(a, r, -1), shade(c, d < 0 ? 0.45 : 1.2))
            }
            m.quad(edge(b, 4.8, 1), edge(b, 6.7, 1), edge(b, 6.7, -1), edge(b, 4.8, -1), c)
        }
        for (let j = 0; j < 4; j++) {
            const x = s * (16 + j * 6)
            m.tube([x, -5, -6], [x + s * 4, 19 + j * 3, -11], 15, 0.2, j % 2 ? 0x66576a : 0x565364, 6)
        }
    }
}

export function house(base: number) {
    const m = new Mesh()
    brokenArch(m)
    m.at(foot - 4, base, 0, Math.PI / 2)
    m.surface = fabric.stone
    for (let j = 0; j < 5; j++) {
        for (let i = -3; i <= 3; i++) {
            const x = i * 0.91 + (j % 2 ? 0.15 : -0.15)
            m.box(x, -0.34 + j * 0.39, 1.57, 0.9, 0.38, 0.46, (i + j) % 3 ? 0x857265 : 0xa28d70)
        }
    }
    m.surface = fabric.plaster
    m.box(0, 1.46, 0, 5.79, 1.95, 3.46, 0xd9b880)
    m.surface = fabric.plank
    for (const s of [-1, 1]) {
        for (const d of [-1, 1]) {
            const x = s * 3
            m.box(x, -0.53, d * 1.88, 0.39, floor + 0.48, 0.36, tar)
            m.box(x, 0.02, d * 1.88, 0.64, 0.66, 0.71, 0x75665a, 0.86)
            m.box(x, 2.12, d * 1.88, 0.23, 1.37, 0.25, timber, 1, -s * 1.32)
        }
        m.box(s * 0.93, 1.43, 1.76, 0.18, 1.96, 0.24, tar)
        m.box(s * 1.79, 2, 1.8, 1.14, 1.12, 0.17, tar)
        m.box(s * 1.79, 1.93, 1.84, 1.49, 0.13, 0.36, oak)
        m.box(s * 1.77, 3.29, 2.54, 2.96, 0.32, 0.34, timber)
        for (let i = 0; i < 3; i++) m.box(s * (0.76 + i * 1.18), floor, 2.49, 0.14, 0.91, 0.14, timber)
        m.box(s * 1.98, floor + 0.78, 2.49, 2.67, 0.14, 0.18, oak)
        m.box(s * 1.98, floor + 0.35, 2.49, 2.53, 0.08, 0.1, timber)
        m.box(s * 3.1, floor + 0.78, 0, 0.16, 0.14, 5.02, oak)
        m.box(s * 3.09, floor, -2.49, 0.18, 0.92, 0.18, timber)
    }
    m.box(0, floor + 0.78, -2.49, 6.35, 0.13, 0.17, timber)
    for (let i = -7; i <= 7; i++) m.box(i * 0.45, floor - 0.18, 0, 0.441, 0.18, 5.56, i % 2 ? deal : oak)
    // A dark opening until the keeper can shut the door against the wind.
    m.box(1.85, 0, 1.95, 1.49, 2.88, 0.12, 0x171420)
    m.box(1.85, 0, 2.17, 1.82, 0.14, 0.84, 0x9e8363)
    for (const x of [1.08, 2.62]) m.box(x, 0, 2, 0.14, 2.93, 0.17, tar)
    m.box(1.85, 2.86, 2.01, 1.78, 0.18, 0.22, oak)
    // A lean-to on the north end of the flat roof. Keep the western sight line clear.
    for (const x of [0.85, 3.06]) {
        for (const z of [-2.15, 1.98]) {
            m.box(x, floor, z, 0.19, 2.5, 0.19, timber)
            m.box(x, floor + 1.7, z, 0.12, 0.65, 0.17, oak, 1, x < 1 ? 0.59 : -0.59)
        }
        m.box(x, floor + 2.35, 0, 0.22, 0.21, 5.19, tar)
    }
    m.surface = fabric.tile
    for (const s of [-1, 1]) {
        for (let i = 0; i < 5; i++) {
            const x = 1.96 + s * (1.7 - 0.35 * i)
            m.box(x, floor + 2.19 + i * 0.26, 0, 0.17, 0.33, 5.43, i % 2 ? 0xa03e27 : 0xbe502b, 1, -s * 0.43)
        }
    }
    m.box(1.96, floor + 3.47, 0, 0.28, 0.16, 5.58, deal)
    // A short stool looking towards the firebox.
    m.box(1.57, floor + 0.37, 0.82, 0.85, 0.1, 0.58, oak)
    for (const x of [1.25, 1.89]) m.box(x, floor, 0.82, 0.12, 0.38, 0.46, timber)
    m.surface = fabric.metal
    m.box(2.31, floor, -0.8, 1.16, 1.18, 1.04, iron)
    m.box(1.71, floor + 0.16, -0.8, 0.08, 0.72, 0.78, tar)
    m.tube([2.31, floor + 1, -0.8], [2.31, floor + 4.12, -0.8], 0.25, 0.17, tar)
    m.tube([2.31, floor + 4, -0.8], [2.31, floor + 4.29, -0.8], 0.35, 0.11, patina)
    for (const y of [0, 1.08]) m.box(2.31, floor + y, -0.8, 1.24, 0.14, 1.19, patina)
    m.box(1.08, floor + 2.32, 2.57, 0.12, 0.14, 1.42, tar)
    m.tube([1.08, floor + 1.94, 3.08], [1.08, floor + 2.36, 3.08], 0.035, 0.035, gold)
    m.tube([1.08, floor + 1.8, 3.08], [1.08, floor + 2.08, 3.08], 0.5, 0.1, patina, 8)
    m.tube([1.08, floor + 1.02, 3.08], [1.08, floor + 1.15, 3.08], 0.26, 0.39, gold)
    for (const x of [0.83, 1.33]) m.box(x, floor + 1.14, 3.28, 0.039, 0.71, 0.038, tar)
    m.surface = fabric.cloth
    for (let i = 0; i < 6; i++) {
        const x = -1.15 - i * 0.29
        m.box(x, floor + 0.12, -2.42, 0.177, 0.83, 0.12, i % 2 ? 0x51cdc5 : 0x237ba6, 1, -0.09, -0.13)
        m.box(x, floor + 0.76, -2.53, 0.23, 0.09, 0.17, linen)
    }
    return m
}

export function hoist(base: number) {
    const m = new Mesh()
    for (const x of [-16, foot - 2]) {
        m.box(x, x === -16 ? 0 : base + floor, 1, 0.22, x === -16 ? 4.4 : 2.33, 0.22, timber)
        m.box(x, ropeHeight(x), 1, 0.41, 0.27, 0.33, gold)
    }
    m.tube([-16, ropeHeight(-16), 1], [foot - 2, ropeHeight(foot - 2), 1], 0.021, 0.021, timber, 4)
    return m
}
export function pulley() {
    const m = new Mesh()
    m.surface = fabric.metal
    m.tube([0, 2.19, -0.072], [0, 2.19, 0.072], 0.165, 0.165, gold, 8)
    for (const s of [-1, 1]) m.tube([0, 2.2, s * 0.09], [0.17, 1.97, s * 0.09], 0.038, 0.038, iron)
    m.box(0.17, 1.94, 0, 0.089, 0.095, 0.81, oak)
    return m
}

// A cut-off cask for testing the cart lights, with a rag hung out to dry.
export function lampStand(m: Mesh) {
    m.at(-1, 0, 3)
    m.surface = fabric.plank
    m.tube([0, 0, 0], [0, 0.72, 0], 0.33, 0.375, oak, 10)
    for (const y of [0.1, 0.56]) m.tube([0, y, 0], [0, y + 0.07, 0], 0.381, 0.386, iron, 10)
    m.tube([0, 0.69, 0], [0, 0.77, 0], 0.44, 0.44, deal, 10)
    m.surface = fabric.linen
    m.box(0, 0.77, 0, 0.45, 0.024, 0.86, linen)
    m.box(0, 0.31, 0.42, 0.42, 0.48, 0.035, linen, 1.08)
    m.box(0, 0.37, 0.42, 0.44, 0.055, 0.043, oxide)
    m.at()
}

export function handLamp() {
    const m = new Mesh()
    m.surface = fabric.metal
    const enamel = 0x163952
    m.tube([0, 0, 0], [0, 0.09, 0], 0.228, 0.195, gold, 8)
    m.tube([0, 0.09, 0], [0, 0.49, 0], 0.166, 0.206, enamel, 8)
    for (const s of [-1, 1]) {
        for (const k of [-1, 1]) {
            m.tube([s * 0.128, 0.08, k * 0.128], [s * 0.16, 0.51, k * 0.16], 0.023, 0.025, gold, 5)
        }
        m.tube([s * 0.19, 0.51, 0], [s * 0.113, 0.82, 0], 0.022, 0.022, iron, 5)
    }
    m.tube([-0.13, 0.82, 0], [0.13, 0.82, 0], 0.035, 0.035, oak, 6)
    m.tube([0, 0.48, 0], [0, 0.53, 0], 0.291, 0.291, gold, 8)
    m.tube([0, 0.53, 0], [0, 0.665, 0], 0.29, 0.082, patina, 8)
    m.tube([0, 0.65, 0], [0, 0.70, 0], 0.099, 0.11, gold, 8)
    return m
}

export function cartLamp() {
    const m = new Mesh()
    m.surface = fabric.metal
    m.tube([0, 0.18, 0], [0, 0.29, 0], 0.26, 0.083, patina, 8)
    m.tube([0, -0.21, 0], [0, -0.16, 0], 0.175, 0.2, gold, 8)
    m.part = 1
    m.tube([0, -0.16, 0], [0, 0.18, 0], 0.15, 0.21, 0xffc961, 8)
    return m
}

export function provisions(base: number) {
    const m = new Mesh()
    m.at(foot - 4, base + floor, 0, Math.PI / 2)
    m.box(2.28, 1.21, -0.81, 0.97, 0.052, 0.71, iron)
    for (const z of [-0.94, -0.65]) {
        m.box(2.28, 1.27, z, 0.71, 0.18, 0.255, deal, 0.76)
        for (const x of [2.11, 2.27, 2.43]) m.box(x, 1.45, z, 0.06, 0.015, 0.155, linen)
    }
    return m
}

export function firelight(base: number) {
    const m = new Mesh()
    m.at(foot - 4, base, 0, Math.PI / 2)
    m.part = 1
    m.tube([1.08, floor + 1.14, 3.08], [1.08, floor + 1.86, 3.08], 0.27, 0.34, 0xffdf7e, 8)
    return m
}

export function embers(base: number) {
    const m = new Mesh()
    m.at(foot - 4, base, 0, Math.PI / 2)
    m.part = 1
    for (let i = 0; i < 4; i++) m.box(1.64, floor + 0.22, -1.1 + i * 0.19, 0.1, 0.53, 0.126, 0xff8931)
    return m
}

export function pot(base: number) {
    const m = new Mesh()
    m.at(foot - 4.65, base + floor + 1.22, -1.82)
    m.surface = fabric.metal
    m.tube([0, 0, 0], [0, 0.36, 0], 0.21, 0.32, iron, 10)
    m.tube([0, 0.34, 0], [0, 0.39, 0], 0.35, 0.35, gold, 10)
    m.tube([0, 0.39, 0], [0, 0.4, 0], 0.31, 0.31, 0xf8b645, 10)
    m.tube([0, 0.39, 0], [-0.2, 0.87, 0.1], 0.035, 0.04, oak)
    for (const x of [-0.36, 0.36]) m.box(x, 0.21, 0, 0.22, 0.05, 0.13, iron)
    return m
}

// A handful of facets on the same current as the square's campfires.
export function chimney(base: number) {
    const m = new Mesh()
    m.at(foot - 4.8, base + floor + 3.94, -2.31)
    m.part = 15
    for (let i = 0; i < 6; i++) {
        m.dye = i / 6
        const r = 0.194 + (i % 3) * 0.054
        m.tube([0, -r, 0], [0.05, 0, 0], r * 0.52, r, 0xe3d9c8, 5)
        m.tube([0.05, 0, 0], [0.09, r, 0], r, r * 0.56, 0xfff5df, 5)
    }
    return m
}

export function hatch(base: number) {
    const m = new Mesh()
    m.at(foot - 4, base, 0, Math.PI / 2)
    m.part = 1
    for (const x of [-2.03, -1.55]) {
        for (const y of [2.1, 2.58]) m.box(x, y, 1.89, 0.38, 0.39, 0.04, 0xffd25a)
    }
    m.part = 0
    m.surface = fabric.linen
    for (let i = -3; i <= 3; i++) {
        const x = -1.8 + 0.24 * i
        const c = i % 2 ? oxide : linen
        m.box(x, 1.82, 2.51, 0.24, 0.19, 0.1, c, 1, 0, -0.61)
        m.box(x, 1.64, 2.51, 0.24, 0.18, 0.077, c)
        m.box(x, 1.586, 2.51, 0.16, 0.055, 0.06, c, 1.48)
    }
    m.surface = fabric.plank
    m.box(-1.8, 1.01, 2.08, 1.98, 0.115, 0.72, oak)
    for (const x of [-2.31, -1.29]) {
        m.box(x, 0.46, 1.84, 0.12, 0.56, 0.1, timber, 1, 0, 0.45)
        m.tube([x, 1.13, 2.21], [x, 1.31, 2.21], 0.12, 0.235, deal, 9)
        m.tube([x, 1.31, 2.21], [x, 1.35, 2.21], 0.24, 0.24, linen, 9)
        m.tube([x, 1.35, 2.21], [x, 1.36, 2.21], 0.19, 0.19, 0xe57b28, 9)
    }
    return m
}

export function oakBar(carry: boolean) {
    const m = new Mesh()
    m.surface = fabric.plank
    m.bone = carry ? 36 : 0
    m.box(0, -0.095, 0, 0.24, 0.25, 3.35, deal)
    for (const z of [-1.39, 1.39]) {
        m.box(0, -0.116, z, 0.27, 0.29, 0.23, iron)
        for (const dz of [-0.09, 0.09]) m.box(0, -0.12, z + dz, 0.286, 0.3, 0.04, gold)
    }
    for (const z of [-0.13, 0, 0.13]) m.box(0, -0.11, z, 0.257, 0.28, 0.111, linen)
    return m
}

// The left jamb is the pivot. The same planks swing in the wind and shut against the bar.
export function looseDoor() {
    const m = new Mesh()
    m.at(-2.1, 0, 1.16, Math.PI / 2)
    m.surface = fabric.plank
    for (let i = 0; i < 6; i++) m.box(1.285 + i * 0.226, 0.14, 2.1, 0.219, 2.71, 0.1, patina)
    for (const y of [0.48, 2.43]) {
        m.box(1.46, y, 2.17, 0.63, 0.104, 0.078, iron)
        m.box(1.26, y + 0.02, 2.221, 0.059, 0.065, 0.04, gold)
    }
    m.box(2.36, 1.24, 2.23, 0.12, 0.22, 0.1, gold)
    return m
}

export function openHouse(base: number) {
    const m = new Mesh()
    m.at(foot - 4, base, 0, Math.PI / 2)
    m.surface = fabric.plank
    // A sea chest under the eaves and a bench beneath the bowl pennant.
    m.box(3.69, 0, 1.79, 1.42, 0.68, 0.91, oak)
    m.box(3.69, 0.68, 1.79, 1.49, 0.24, 0.96, deal, 0.91)
    for (const x of [3.19, 4.19]) m.box(x, 0.06, 1.79, 0.1, 0.84, 0.973, iron)
    m.box(3.69, 0.48, 2.28, 0.19, 0.24, 0.071, gold)
    for (const x of [-4.48, -3.33]) m.box(x, 0, 2, 0.16, 0.49, 0.46, timber)
    m.box(-3.9, 0.49, 2, 1.82, 0.115, 0.6, oak)
    m.box(-3.82, 3.02, 1.98, 1.91, 0.122, 0.14, timber)
    m.box(-4.76, 2.99, 1.98, 0.12, 0.18, 0.18, gold)
    m.surface = fabric.cloth
    for (const border of [true, false]) {
        const w = border ? 0.58 : 0.53
        const z = border ? 2.02 : 2.05
        const y = border ? 1.72 : 1.77
        const c = border ? gold : 0x922e22
        m.box(-3.99, y, z, 2 * w, 3 - y, 0.04, c)
        m.tri([-3.99 - w, y, z + 0.02], [-3.99, y - 0.33, z + 0.02], [-3.99 + w, y, z + 0.02], c)
    }
    m.box(-3.99, 2.08, 2.09, 0.34, 0.26, 0.042, gold, 2)
    m.box(-3.99, 2.35, 2.09, 0.77, 0.064, 0.061, gold)
    m.box(-3.99, 2.01, 2.09, 0.38, 0.05, 0.04, gold)
    return m
}

export function counterweight(base: number) {
    const m = new Mesh()
    m.at(foot - 4, base, 0, Math.PI / 2)
    m.surface = fabric.metal
    m.tube([2.35, 2.52, 2.26], [2.84, 2.81, 2.26], 0.034, 0.034, linen)
    m.tube([2.84, 2.81, 2.26], [2.84, 1.84, 2.26], 0.034, 0.034, linen)
    m.tube([2.84, 1.4, 2.26], [2.84, 1.87, 2.26], 0.32, 0.15, gold, 9)
    m.tube([2.84, 1.37, 2.26], [2.84, 1.46, 2.26], 0.37, 0.35, deal, 9)
    m.tube([2.84, 1.25, 2.26], [2.84, 1.41, 2.26], 0.094, 0.07, gold)
    return m
}
