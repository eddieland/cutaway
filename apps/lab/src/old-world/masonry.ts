import { fabric } from './materials.ts'
import { dice, shade, timber, oak } from './mesh.ts'
import type { Mesh, Point } from './mesh.ts'
import { banner } from './town.ts'

const stone = 0x9e9583
const coping = 0xbfb39a
const mortar = 0x494136

// The core closes the joints. Only the exposed faces of a course need geometry.
function course(m: Mesh, random: () => number, left: number, end: number, y: number, h: number, z: number) {
    let x = left
    while (x < end - 0.05) {
        const span = 0.36 + random() ** 1.62 * 1.26
        const right = x + span > end - 0.31 ? end : x + span
        if (random() > 0.013) {
            ashlar(m, random, x, right, y, h, z)
        }
        x = right
    }
}

// A sloping face, two broken corners and a narrow return to the mortar bed. A fissure
// interpolates that plane so it follows the tilt even on a stone standing well proud.
function ashlar(m: Mesh, random: () => number, x: number, right: number, y: number, h: number, z: number) {
    const depth = z + 0.051 + random() * 0.081
    const lean = (random() - 0.5) * 0.094
    const w = right - x
    const top = y + h - 0.016
    const cut = Math.min(h, w) * (0.08 + random() ** 2 * 0.34)
    const c = shade(random() < 0.37 ? 0x998975 : 0x999383, 0.77 + random() * 0.4)
    const bottom = shade(c, 0.78)
    const a: Point = [x + 0.018, y + cut * 0.61, depth]
    const b: Point = [x + cut, y + 0.019, depth]
    const d: Point = [right - 0.024, y + 0.012, depth]
    const e: Point = [right - 0.018, top - cut, depth + lean]
    const f: Point = [right - cut, top - 0.021, depth + lean]
    const g: Point = [x + 0.032, top - 0.046 * random(), depth + lean]
    m.quad(a, b, d, g, bottom, bottom, bottom, c)
    m.quad(g, d, e, f, c, bottom, c, shade(c, 1.07))
    const rim = [a, b, d, e, f, g]
    for (let i = 0; i < 6; i++) {
        const p = rim[i],
            q = rim[(i + 1) % 6]
        if (!p || !q) {
            continue
        }
        const tone = shade(c, i === 4 ? 1.16 : i === 3 ? 0.89 : 0.62)
        const foot = y < 1.81 && random() < 0.53 ? 0x55562f : mortar
        const u: Point = [p[0] < x + w * 0.5 ? x : right - 0.005, p[1] < y + h * 0.5 ? y : top, z]
        const v: Point = [q[0] < x + w * 0.5 ? x : right - 0.005, q[1] < y + h * 0.5 ? y : top, z]
        m.quad(p, q, v, u, tone, tone, foot, foot)
    }
    if (random() < 0.17) {
        const middle = x + w * 0.44
        const knot: Point = [middle + 0.071, y + h * 0.62, depth + lean * 0.62 + 0.013]
        m.tri([middle, top, depth + lean + 0.012], [middle + 0.032, top, depth + lean + 0.012], knot, mortar)
        m.tri(
            knot,
            [middle + 0.049, knot[1], knot[2]],
            [middle - 0.09, y + h * 0.27, depth + lean * 0.27 + 0.018],
            mortar,
        )
    }
}
function merlon(m: Mesh, x: number, y: number, z: number, h: number) {
    m.box(x, y, z, 0.7, h, 0.59, stone, 0.93)
    m.box(x, y + h - 0.015, z, 0.77, 0.108, 0.68, coping, 0.92)
    m.box(x, y + h + 0.09, z, 0.71, 0.14, 0.62, stone, 0.69, -0.053, 0.065)
}
function bracket(m: Mesh, x: number, y: number, z: number) {
    m.box(x, y - 0.58, z, 0.24, 0.46, 0.24, stone, 1.38, 0, 0.106)
    m.box(x, y - 0.174, z + 0.095, 0.394, 0.18, 0.46, coping)
}

export function tower(m: Mesh, h: number, roof: boolean) {
    m.surface = fabric.stone
    const random = dice(793 + m.x * 9 + m.z)
    const { x, z } = m
    m.box(0, -0.25, 0, 4, h, 4, mortar)
    m.box(0, -0.23, 0, 4.88, 0.63, 4.88, 0x726952, 0.916)
    m.box(0, 0.37, 0, 4.54, 0.64, 4.54, 0x837963, 0.918)
    m.box(0, 0.89, 0, 4.45, 0.23, 4.45, stone, 0.94)
    m.box(0, h - 0.43, 0, 4.67, 0.32, 4.67, stone)
    m.box(0, h - 0.15, 0, 4.84, 0.19, 4.84, coping, 0.98)
    for (let face = 0; face < 4; face++) {
        m.surface = fabric.stone
        m.at(x, 0, z, (face * Math.PI) / 2)
        let y = 1.04
        let row = 0
        while (y < h - 0.45) {
            let height = 0.315 + random() * 0.37
            for (const boundary of [h - 3.5, h - 2, h - 0.42]) {
                if (y < boundary - 0.01 && y + height > boundary - 0.21) {
                    height = boundary - y
                }
            }
            const w = row % 2 ? 0.54 : 0.72
            const dressed = shade(coping, 0.79 + random() * 0.22)
            m.box(2.148 - w * 0.5, y, 1.88, w, height - 0.057, 0.54, dressed, 0.97, 0.014)
            m.box(2.148 - w * 0.5, y + height - 0.067, 1.88, w * 0.98, 0.058, 0.51, dressed, 0.86, -0.024)
            if (y >= h - 3.51 && y < h - 2.01) {
                course(m, random, -1.72, 0.36, y, height, 2)
                course(m, random, 1.11, 1.67, y, height, 2)
            } else {
                course(m, random, -1.72, 1.68, y, height, 2)
            }
            y += height
            row++
        }
        const slit = h - 3.5
        m.box(0.728, slit, 2.012, 0.71, 1.49, 0.036, 0x1b1613)
        for (const sign of [-1, 1]) {
            m.box(0.728 + sign * 0.251, slit, 2.071, 0.319, 1.48, 0.24, stone, 0.95)
            m.box(0.73, slit + (sign === 1 ? 1.47 : -0.15), 2.1, 0.96, 0.18, 0.31, coping, 0.89)
        }
        for (let i = 0; i < 4; i++) {
            const u = i * 1.05 - 2.1
            bracket(m, u + 0.52, h - 0.42, 2.08)
            if (!roof) {
                merlon(m, u, h, 2.1, 0.59 + random() * 0.12)
            }
        }
        if (roof) {
            m.surface = fabric.plank
            m.box(0, h - 0.06, 2.18, 4.92, 0.72, 0.32, oak)
            for (const u of [-2.22, -0.74, 0.74, 2.22]) {
                m.box(u, h - 0.26, 2.23, 0.19, 2.13, 0.22, timber)
                m.tube([u, h + 0.92, 2.21], [u, h + 1.68, 2.72], 0.115, 0.115, oak, 4)
            }
            m.box(0, h + 1.48, 2.27, 5.13, 0.37, 0.33, timber)
            m.surface = fabric.tile
            m.quad(
                [-2.85, h + 1.74, 2.85],
                [2.85, h + 1.74, 2.85],
                [0.42, h + 4.32, 0.42],
                [-0.42, h + 4.32, 0.42],
                0x93472c,
            )
            m.tube([-2.84, h + 1.75, 2.84], [-0.42, h + 4.33, 0.42], 0.135, 0.088, 0x713923, 4)
        }
    }
    m.at(x, 0, z)
    if (roof) {
        m.box(0, h + 4.28, 0, 1, 0.3, 1, timber, 0.58)
    }
    const top = roof ? h + 4.4 : h
    m.box(0, top, 0, 0.12, 3.47, 0.12, timber)
    m.part = 2
    m.dye = 1
    m.tri([0, top + 3.51, 0], [2, top + 3.19, 0], [0, top + 2.46, 0], 0xa32717)
    m.part = 0
    m.dye = 0
    banner(m, -0.74, h - 3.49, 2.28, 2.16)
}

export function wall(m: Mesh) {
    const { x, z, cos, sin } = m
    m.surface = fabric.stone
    const random = dice(492 + x * 17 + z)
    const broken = x === -19 && z === 12
    for (let i = -3; i <= 3; i++) {
        const u = i * 2
        let h = 3.14 + 0.19 * Math.abs(i) + Math.floor(random() * 3) * 0.104
        if (broken) {
            h -= Math.max(0, 2.28 - Math.abs(i) * 1.41)
        }
        m.at(x + cos * u, 0, z - sin * u, Math.atan2(sin, cos))
        m.box(0, -0.25, 0, 2.014, h + 0.16, 0.89, mortar)
        m.box(0, -0.21, 0, 2.04, 0.98, 1.42, 0x77755b, 0.9)
        m.box(0, h - 0.26, 0, 2, 0.27, 1.36, stone)
        m.box(0, h, 0, 2.016, 0.14, 1.52, coping, 0.98)
        for (const side of [-1, 1]) {
            m.at(x + cos * u, 0, z - sin * u, Math.atan2(sin, cos) + (side === 1 ? 0 : Math.PI))
            const n = Math.ceil((h - 0.91) / 0.46)
            let y = 0.68
            for (let j = 0; j < n; j++) {
                const end = 0.68 + ((h - 0.91) * (j + 1)) / n + (j === n - 1 ? 0 : (random() - 0.5) * 0.19)
                course(m, random, -1, 1, y, end - y, 0.445)
                y = end
            }
            bracket(m, 0, h - 0.26, 0.47)
            if (!broken || Math.abs(i) > 1) {
                merlon(m, side * 0.51, h + 0.12, 0.35, 0.51 + random() * 0.21)
            }
            if (broken && Math.abs(i) <= 1) {
                for (let j = 0; j < 8; j++) {
                    m.at(x + side * (0.53 + random()), 0, z - u + random() * 2 - 1, random() * 4)
                    m.box(0, -0.13, 0, 0.39 + random() * 0.47, 0.27 + random() * 0.42, 0.51, stone, 0.68, 0.13)
                }
            }
        }
    }
}

const point = (i: number, r: number, d: number): Point => {
    const a = (i * Math.PI) / 13
    return [Math.cos(a) * r, 3.69 + Math.sin(a) * r, d]
}

// The voussoirs span the unblocked tiles. The keystone projects from both faces.
export function gate(m: Mesh, z: number) {
    m.surface = fabric.stone
    m.at(0, 0, z)
    for (const s of [-1, 1]) {
        const roll = dice(257 + s)
        for (let i = 0; i < 7; i++) {
            m.box(s * 2.96, i * 0.52, 0, 0.74, 0.49, 2.23, shade(stone, i % 2 ? 0.96 : 1.1), 0.95)
            m.at(0, 0, z, s === 1 ? 0 : Math.PI)
            for (const x of [-3.32, 2.6]) {
                ashlar(m, roll, x, x + 0.73, i * 0.52, 0.52, 1.115)
            }
            m.at(0, 0, z)
        }
        m.box(s * 2.93, 3.48, 0, 0.98, 0.26, 2.5, coping)
    }
    for (let i = 0; i < 13; i++) {
        const r = i === 6 ? 3.46 : 3.22
        const d = i === 6 ? 1.39 : 1.2
        const c = i === 6 ? 0xd6b685 : shade(coping, i % 2 ? 0.85 : 1)
        for (const s of [-1, 1]) {
            const a = point(i, 2.55, s * d),
                b = point(i + 1, 2.55, s * d)
            const u = point(i, r, s * d),
                v = point(i + 1, r, s * d)
            m.quad(a, b, v, u, shade(c, 0.72), shade(c, 0.85), c, c)
            m.quad(u, v, [v[0], 7.04, s], [u[0], 7.04, s], stone)
        }
        m.quad(point(i, 2.55, d), point(i + 1, 2.55, d), point(i + 1, 2.55, -d), point(i, 2.55, -d), shade(c, 0.71))
    }
    m.box(0, 6.94, 0, 6.61, 0.32, 2.56, stone)
    m.box(0, 7.25, 0, 6.71, 0.17, 2.72, coping)
    for (let j = -2; j <= 2; j++) {
        merlon(m, j * 1.24, 7.4, 1, 0.43)
    }
}
