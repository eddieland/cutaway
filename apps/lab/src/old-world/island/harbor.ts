import { gate, tower, wall } from '../masonry.ts'
import { fabric } from '../materials.ts'
import { blue, dice, gold, iron, linen, Mesh, oak, red, shade, TAU, timber } from '../mesh.ts'
import type { Point } from '../mesh.ts'
import { banner, house, lamp } from '../town.ts'
import { peak } from '../wild.ts'
import { inland, sites } from './shore.ts'

const radius = (t: number) => {
    let r = 0.9
    while (r < 1.15 && inland(14.4 * r * Math.cos(t), 9.5 * r * Math.sin(t))) {
        r += 0.01
    }
    return r
}
function point(a: number, r: number, z = 0): Point {
    return [r * Math.sin(a), r * Math.cos(a), z]
}
const edge = (x: number, y: number): Point => [x * 0.5, 4.32 - y * 0.51, 0.21 + Math.sin(y * 0.5) * 0.68]
const sides = [-1, 1]
export function bellwick() {
    const m = new Mesh()
    const random = dice(87)
    m.part = 10
    m.quad([-1, -1, 0], [1, -1, 0], [1, 1, 0], [-1, 1, 0], 0)
    m.part = 4
    m.quad([-160, -0.52, 150], [160, -0.52, 150], [160, -0.52, -160], [-160, -0.52, -160], 0x247dad)
    m.part = 0
    m.surface = fabric.grass
    m.box(0, -2, -58, 52, 2, 31, 0x779535)
    for (let i = -7; i <= 7; i++) {
        m.at(i * 9, -1, -84 + random() * 8, 0, 0.68 + random() * 1.11)
        peak(m, true)
    }
    for (const s of sides) {
        for (let i = 0; i < 4; i++) {
            m.at(s * (5.5 + 5.5 * i), 1.4 * i, -55 - random() * 7, s * random())
            house(m, m, i % 2 ? 0x326282 : 0xbc4728, i % 3)
        }
        m.at(s * 14, 0, -46)
        wall(m)
        for (const x of [5.6, 22.2]) {
            m.at(s * x, 0, -46)
            tower(m, x < 10 ? 10 : 7, true)
            m.at(0, 0, 0)
            banner(m, s * x, 5.9, -43.4, 3)
        }
        for (let i = 0; i < 14; i++) {
            const x = s * (24 + random() * 45)
            m.tube([x, -1, -52], [x, random() * 4 - 0.5, -53], 5, 2.8, 0x627546)
        }
    }
    gate(m, -46)
    m.at()
    m.surface = fabric.cobble
    m.box(0, 0, -53, 4.9, 0.06, 22, 0xcca56d)
    m.surface = fabric.plank
    for (let i = 0; i < 21; i++) {
        m.box(0, -0.5, -37.37 - 0.26 * i, 4.3 + random() * 0.15, 0.53, 0.249, shade(oak, 0.88 + random() * 0.56))
    }
    for (const side of sides) {
        for (let j = 0; j < 3; j++) {
            m.box(2.13 * side, -0.72, -37.5 - j * 2.4, 0.27, 1.34, 0.27, timber)
            m.box(2.13 * side, 0.58, -37.5 - j * 2.4, 0.31, 0.15, 0.31, gold)
        }
        m.at(side * 2.15, 0, -41.87)
        lamp(m)
        m.at()
    }
    return m
}
function wharf(m: Mesh) {
    const random = dice(935)
    m.surface = fabric.plank
    for (let i = 0; i < 17; i++) {
        m.box(1.5, -0.15, -6.8 - i * 0.26, 2.24 + random() * 0.12, 0.18, 0.25, shade(oak, 1 + random() * 0.36))
    }
    for (const s of sides) {
        for (const z of [-8, -10.7]) {
            m.box(1.5 + 1.1 * s, -1, z, 0.2, 1.6, 0.2, timber)
            m.box(1.5 + 1.1 * s, 0.54, z, 0.23, 0.11, 0.23, gold)
        }
        m.box(-2 + 1.54 * s, 0, -6.54, 0.7, 4.3, 0.75, timber, 0.6, -1.42 * s)
        m.box(-2 + 1.54 * s, 0, -6.54, 0.95, 0.72, 0.97, iron, 0.88)
    }
    m.at(-6, 0, 0, 0.15)
    m.box(0, 0.31, 0, 1.85, 0.18, 1.13, timber)
    for (const s of sides) {
        m.box(s * 0.84, 0.4, 0, 0.13, 0.68, 1.13, oak)
        m.tube([s * 0.94, 0.35, 0], [s * 1.06, 0.35, 0], 0.36, 0.36, iron, 10)
        m.tube([s * 1.01, 0.35, 0], [s * 1.11, 0.35, 0], 0.17, 0.13, gold)
        m.box(0, 0.04, s * 0.26, 1.84, 0.74, 0.12, timber)
    }
    m.at(-3, 0, -1)
    for (const s of sides) {
        m.box(s * 0.76, 0, 0, 0.18, 0.82, 0.72, timber)
    }
    m.box(0, 0.77, 0, 1.96, 0.19, 0.93, oak)
    m.box(0, 0.97, 0.22, 1.64, 0.08, 0.1, linen)
    m.box(-0.12, 1, 0, 0.48, 0.16, 0.07, 0xff5222)
    m.box(0.27, 1, 0, 0.39, 0.12, 0.09, timber)
    m.at(-6, 0, -5)
    m.surface = fabric.stone
    m.box(0, -0.1, 0, 2.08, 0.77, 1.52, 0x847069)
    m.box(0, 0.67, 0, 2.11, 1.19, 1.52, 0xbd4a1b, 0.62)
    m.box(0, 0.68, 0.67, 1.5, 0.77, 0.29, iron, 0.71)
    m.box(0, 0.7, 0.85, 1.27, 0.48, 0.06, 0xff6325, 0.72)
    m.box(0, 1.86, 0, 0.51, 0.74, 0.61, 0x945940)
    m.at()
    for (let i = 0; i < 120; i++) {
        const x = -11.1 + random() * 2.2,
            z = -6 + random() * 1.63
        const h = 0.57 + random() * 0.48
        m.tube([x, 0, z], [x + 0.1, h, z], 0.025, 0.036, 0xbb8828, 4)
        m.tube([x + 0.1, h, z], [x + 0.16, h + 0.28, z], 0.076, 0.027, 0xffcb3d, 5)
    }
    for (const s of sides) {
        m.at(1.5 + s * 1.36, 0, -7.7, 0, 0.82)
        lamp(m)
        m.at(s * 5, 0, 6.7, 0, 0.86)
        lamp(m)
    }
}
export function shore() {
    const m = new Mesh()
    const random = dice(45)
    for (let i = 0; i < 66; i++) {
        const a = (i * TAU) / 66,
            b = ((i + 1) * TAU) / 66
        const x = 14.4 * Math.cos(a) * radius(a),
            z = 9.5 * Math.sin(a) * radius(a)
        const u = 14.4 * Math.cos(b) * radius(b),
            v = 9.5 * Math.sin(b) * radius(b)
        m.surface = fabric.grass
        m.tri([0, -0.04, 0], [x, -0.05, z], [u, -0.05, v], 0x83943b, shade(0x7a963c, 0.79 + random() * 0.32), 0x809234)
        m.surface = fabric.sand
        m.quad([x, -0.05, z], [u, -0.05, v], [u * 1.14, -0.71, v * 1.15], [x * 1.14, -0.71, z * 1.15], 0xe8b477)
        if (Math.abs(x - 1.5) > 1.72) {
            m.surface = fabric.stone
            const w = random() * 0.49 + 0.12
            m.tube([x * 1.08, -0.9, z * 1.09], [x * 1.08, random() * 0.57 - 0.3, z * 1.09], w + 0.29, w, 0x908777)
        }
    }
    for (let i = 0; i < 3900; i++) {
        const x = random() * 30 - 15,
            z = random() * 21 - 10.5
        if (!inland(x, z)) {
            continue
        }
        const path = Math.min(Math.abs(z - 4), Math.abs(z + 5), Math.abs(x), Math.abs(x + 6), Math.abs(x - 8))
        if (path < 0.82 + random() * 0.5) {
            m.surface = fabric.path
            m.patch(
                x,
                -0.031 + random() * 0.013,
                z,
                0.26 + random() * 0.47,
                0.34,
                shade(0xd3a76e, 0.91 + random() * 0.19),
            )
        } else {
            const h = 0.11 + random() * 0.22
            m.surface = fabric.grass
            m.tri([x - 0.09, -0.06, z], [x + 0.08, -0.06, z], [x + 0.1, h, z + 0.06], 0x496321, 0x748628, 0xc5c840)
            if (i % 7 === 0) {
                m.tube([x, h * 0.4, z], [x, h, z], 0.034, 0.077, i % 3 === 0 ? linen : 0xffb41a, 5)
            }
        }
    }
    m.surface = fabric.cobble
    for (const key of ['rook', 'ram', 'prize', 'latch'] as const) {
        const s = sites[key]
        for (let i = -4; i <= 3; i++) {
            m.box(s.x + i, -0.12, s.z, 0.945, 0.136, 1.25, shade(0xbda689, 0.84 + random() * 0.21), 0.94)
        }
    }
    wharf(m)
    return m
}
// One interrupted rim frames the sky. The eighth spoke is the pole you carried.
export function wheel() {
    const m = new Mesh()
    for (let i = 1; i < 8; i++) {
        const a = (i * TAU) / 8
        m.surface = fabric.plank
        m.tube(point(a, 0), point(a, 3.36), 0.23, 0.1, timber)
        m.surface = fabric.metal
        m.tube(point(a, 0.65, 0.14), point(a, 3.13, 0.14), 0.078, 0.052, gold)
        m.tube(point(a, 3.12), point(a, 3.43), 0.21, 0.16, gold)
        m.tube(point(a, 3.43), point(a, 3.94), 0.17, 0, 0xffd65b)
        m.surface = fabric.cloth
        m.tri(
            point(a, 1.02),
            point(a, 2.93),
            point(a + 0.55, 2.65),
            i % 2 ? 0xcf3019 : blue,
            i % 2 ? 0xff5616 : 0x2695a4,
            linen,
        )
        for (const r of [1.04, 2.96]) {
            for (let j = -2; j < 2; j++) {
                const p = a + (j * TAU) / 32
                m.surface = fabric.metal
                m.tube(point(p, r), point(p + TAU / 32, r), 0.13, 0.13, 0xb9651b)
                m.tube(point(p, r, 0.1), point(p + TAU / 32, r, 0.1), 0.065, 0.065, gold)
            }
        }
    }
    for (const s of sides) {
        m.tube([0, 0, 0], [0, 0, s * 0.35], 0.96, 0.82, iron, 12)
        m.tube([0, 0, s * 0.35], [0, 0, s * 0.48], 0.78, 0.69, gold, 12)
        m.tube([0, 0, s * 0.48], [0, 0, s * 0.57], 0.42, 0.34, 0xffec96, 8)
    }
    return m
}
export function ferry() {
    const m = new Mesh()
    m.surface = fabric.plank
    m.box(0, -0.94, 0, 4.12, 0.9, 1.68, 0x6c3322, 1.38)
    for (const s of sides) {
        m.box(0, -0.14, s * 1.1, 5.69, 0.34, 0.15, 0x145b68)
        m.box(0, 0.18, s * 1.1, 5.87, 0.07, 0.18, gold)
        m.box(s * 2.68, -0.11, 0, 0.53, 0.53, 2.19, oak, 0.74, s * 0.23)
        m.tube([0, 4.71, 0], [s * 2.68, 0.32, 0], 0.022, 0.023, linen)
    }
    m.box(0, 0, 0, 0.15, 5.25, 0.16, timber)
    m.box(0, 4.32, 0, 4.58, 0.12, 0.11, oak)
    m.box(0, 4.28, 0.06, 4.14, 0.31, 0.36, linen)
    return m
}
export function sail() {
    const m = new Mesh()
    m.surface = fabric.cloth
    m.part = 2
    m.dye = 0.34
    for (let i = -4; i < 4; i++) {
        for (let j = 0; j < 6; j++) {
            m.quad(edge(i, j), edge(i + 1, j), edge(i + 1, j + 1), edge(i, j + 1), i === -4 || i === 3 ? red : linen)
        }
    }
    m.tube([0, 2.84, 0.89], [0, 2.84, 0.92], 0.61, 0.61, blue, 10)
    m.tube([0, 2.84, 0.92], [0, 2.84, 0.94], 0.42, 0.42, gold, 8)
    return m
}
