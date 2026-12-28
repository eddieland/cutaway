import { BoxGeometry } from 'three'

import { ease, tau } from './bay.ts'
import { crag, pine } from './hills.ts'
import { Paint, cream, red, gold, hash } from './paint.ts'

const bamboo = 0x995526
const trim = 0xffe1ac
const marine = 0x2087b8

function level(x: number, z: number) {
    const distance = z - 22.7 - 0.44 * Math.sin(x * 0.77) - 0.23 * Math.sin(x * 1.852)
    return (
        -0.33 +
        0.32 * distance +
        0.11 * Math.sin(1.86 * distance + x * 0.97) * ease(distance, 0, 3) -
        0.96 * ease(distance, 3, 10)
    )
}

export function strand(simple: boolean) {
    const step = simple ? 2 : 1
    const width = 352 / step + 1
    const p = new Paint()
    for (let j = 0; j <= 84; j += step) {
        for (let i = 0; i <= 352; i += step) {
            const x = (i - 176) * 0.21
            const z = 20.4 + j * 0.17
            const y = level(x, z)
            const k = p.positions.length / 3
            const dune = 0.042 * Math.sin(x * 8.1 + 0.38 * Math.sin(z * 3.2) + z * 2.4)
            p.vertex(x, y + dune, z, 0xf3bc72, 0.86 + 0.09 * hash(k) + 0.051 * Math.sin(x * 1.69 + z))
            if (i * j > 0) {
                p.indices.push(k - width - 1, k - 1, k, k, k - width, k - width - 1)
            }
        }
    }
    for (let i = 0; i < 700; i += simple ? 5 : 1) {
        const x = hash(i) * 45 - 22
        const z = 23.68 + hash(i + 934) * 4 + Math.sin(x * 1.53) * 0.26
        const y = level(x, z) + 0.023
        const r = 0.01 + 0.069 * hash(i * 6.22) ** 3
        p.rock(0x875337, x + 0.014, y - 0.003, z + 0.01, r * 1.5, 0.006, r * 0.84)
        p.rock(i % 2 ? cream : 0xeb9b61, x, y, z, r, r * 0.54, r * 0.8)
    }
    return p.geometry()
}

function parasol(p: Paint, x: number, z: number, c: number) {
    const y = level(x, z) + 2.31
    p.rod(bamboo, x, y - 2.68, z, x, y + 0.24, z, 0.047)
    p.ball(trim, x, y + 0.14, z, 0.091, 0.11, 0.091)
    for (let i = 0; i < 12; i++) {
        const a = (tau * i) / 12
        p.rod(trim, x, y - 0.14, z, x + 1.36 * Math.sin(a), y - 0.51, z + 1.36 * Math.cos(a), 0.017)
        for (let j = 0; j <= 8; j++) {
            const u = j / 8
            const angle = a + (u * tau) / 12
            const h = Math.sin(u * Math.PI)
            const color = i % 2 ? cream : c
            for (let l = 0; l <= 7; l++) {
                const t = Math.min(1, l / 5)
                const r = 1.37 * t * (1 - 0.041 * h)
                const k = p.positions.length / 3
                const drop = l === 6 ? 0.028 : l === 7 ? 0.073 + 0.093 * h : 0
                const rise = 0.106 - 0.64 * t ** 1.43 + h * 0.049 * t - drop
                p.vertex(
                    x + r * Math.sin(angle),
                    y + rise,
                    z + r * Math.cos(angle),
                    l === 6 ? trim : color,
                    0.97 + 0.12 * h,
                )
                if (j * l > 0) {
                    p.indices.push(k - 9, k - 1, k, k, k - 8, k - 9)
                }
            }
        }
    }
}
function chair(p: Paint, x: number, z: number, c: number) {
    const y = level(x, z) + 0.21
    for (const side of [-1, 1]) {
        const u = x + side * 0.34
        p.rod(bamboo, u, y - 0.46, z - 0.4, u, y + 0.87, z + 0.51, 0.031)
        p.rod(bamboo, u, y - 0.19, z + 0.36, u, y + 0.24, z - 0.42, 0.03)
        p.rod(trim, u, y + 0.32, z + 0.27, u, y + 0.29, z - 0.28, 0.021)
        p.rod(bamboo, u, y + 0.27, z - 0.25, u, y, z - 0.17, 0.027)
    }
    p.rod(trim, x - 0.37, y + 0.85, z + 0.5, x + 0.37, y + 0.85, z + 0.5, 0.03)
    for (let i = -3; i <= 3; i++) {
        const cloth = i % 2 ? c : cream
        const u = x + i * 0.084
        p.shape(new BoxGeometry(0.085, 0.021, 0.903).rotateX(-0.959), cloth, u, y + 0.474, z + 0.246)
        p.shape(new BoxGeometry(0.085, 0.022, 0.42).rotateX(0.27), cloth, u, y + 0.16, z - 0.21)
    }
}
function vine(p: Paint, x: number, z: number) {
    const y = level(x, z)
    p.drum(0xce572d, x, y + 0.25, z, 0.3, 0.22, 0.65)
    p.drum(0xfc8b48, x, y + 0.55, z, 0.34, 0.34, 0.12)
    for (let j = 0; j < 33; j++) {
        const a = j * 2.4
        const r = 0.43 * Math.sin(j * 0.67)
        const u = x + r * Math.cos(a)
        const v = z + r * Math.sin(a)
        const h = y + 0.83 + hash(j + x) * 0.72
        p.rod(0x486230, x, y + 0.52, z, u, h, v, 0.016)
        p.rock(j % 3 ? 0x328549 : 0x9cb625, u, h, v, 0.173, 0.21, 0.18)
        if (j % 2) {
            p.rock(j % 3 ? 0xff4970 : 0xde1b44, u, h + 0.074, v - 0.13, 0.11, 0.14, 0.13)
        }
    }
}
// Broad leaves grow in little sprays. The top of a crown catches yellow
// sun and the low whorls reflect the cool side of the wall.
function spray(p: Paint, x: number, y: number, z: number, r: number, sun: number) {
    const seed = x + 5.1 * y
    for (let i = 0; i < 18; i++) {
        const a = seed + i * 2.4
        const m = Math.sin(a)
        const n = Math.cos(a)
        const v = hash(seed - i) * 2 - 1
        const width = Math.sqrt(1 - v * v)
        const u = x + m * width * r * 0.76
        const h = y + v * 1.15 * r
        const w = z + n * width * r * 0.76
        const l = 0.084 + r * (0.49 + hash(a) * 0.44)
        const tilt = l * (0.74 * v - 0.086)
        const k = p.positions.length / 3
        const c = sun + v - 0.4 * n > 0.58 ? (i % 3 ? 0x8ab435 : 0xc0ca49) : i % 2 ? 0x23613d : 0x3b823c
        const b = 0.96 + 0.19 * v
        p.vertex(u, h, w, c, 0.61)
        for (const s of [-1, 1]) {
            const spread = s * 0.32
            p.vertex(u + l * (0.39 * m + spread * n), h + tilt * 0.53, w + l * (0.39 * n - spread * m), c, b)
        }
        p.vertex(u + l * m, h + tilt, w + l * n, c, b + 0.17)
        p.vertex(u + l * m * 0.54, h + tilt * 0.41 + 0.041, w + l * n * 0.54, c, b + 0.034)
        p.indices.push(k, k + 1, k + 4, k + 1, k + 3, k + 4, k + 3, k + 2, k + 4, k + 2, k, k + 4)
    }
}
function orangeTree(p: Paint, x: number, z: number, h: number) {
    const y = level(x, z)
    p.rod(0x643822, x, y - 0.41, z, x + 0.14, y + h * 0.75, z, 0.113)
    for (let j = 0; j < 6; j++) {
        const a = j * 2.4 + x * 2.912
        const u = x + 0.86 * Math.cos(a)
        const v = z + 0.85 * Math.sin(a)
        const b = y + h * 0.74 + 0.81 * hash(x - j)
        p.rod(0x783722, x + 0.084, y + h * 0.47, z, u, b, v, 0.075)
        p.rock(0x115945, u, b, v, 0.84, 0.752, 0.86)
        for (let i = 0; i < 17; i++) {
            const d = a + i * 2.4
            const r = 0.22 + 0.193 * hash(d)
            const c = i % 2 ? 0x508c32 : 0xa0b42c
            const yy = b + hash(i + j * 5) * 1.44 - 0.47
            const dx = u + Math.cos(d) * 0.67
            const dz = v + Math.sin(d) * 0.67
            p.rock(yy < b ? 0x256538 : c, dx, yy, dz, r, r * 1.15, r)
            if (Math.abs(x) < 27 && (dz < v || yy > b + 0.37)) {
                spray(p, dx, yy, dz, r, yy - b)
            }
            if (i % 3 === 0) {
                p.ball(0xff8428, dx, yy - 0.093, dz - r, 0.115, 0.104, 0.104)
            }
        }
    }
}

export function promenade(p: Paint, x: number, i: number) {
    const z = 27.96 + 1.87 * Math.sin(x * 3.41)
    crag(p, x, 1, 52, 12, 4.7 + hash(x) * 4.89, 11, 0x528345)
    if (Math.abs(i) % 4 === 2) {
        pine(p, x + 1.97, 1.39, 32, 3 + hash(x) * 5)
    } else {
        orangeTree(p, x + 1.97, 32, 3 + hash(x) * 4)
    }
    if (Math.abs(i) < 5) {
        vine(p, x - 1.69, 31.64)
    }
    if (i !== -3 && i !== 1 && i !== 4) {
        const c = i % 3 === 0 ? red : i % 3 === 1 ? marine : gold
        parasol(p, x + 0.3, z, c)
        chair(p, x - 0.14, z - 0.79, c)
        chair(p, x + 0.96, z - 0.58, c)
    }
    if (i % 2 === 0) {
        for (let j = 0; j < 12; j++) {
            const u = x + 1.81 + hash(j) * 1.4
            const v = 29 + 1.54 * hash(j + 33)
            p.rock(j % 3 ? 0x61882d : 0x9aa638, u, level(u, v) + 0.17, v, 0.41, 0.46, 0.32)
        }
    }
}
export function washing() {
    const p = new Paint()
    for (const x of [-21.9, -7.25, 3.34, 12.8]) {
        const h = 5 + 0.41 * Math.sin(x)
        for (const sign of [-1, 1]) {
            p.rod(bamboo, x + sign * 2.71, 1, 31.83, x + sign * 2.71, h + 0.17, 31.83, 0.035)
        }
        for (let i = 0; i < 36; i++) {
            const u = i / 36
            const v = (i + 1) / 36
            const y = h - 0.53 * Math.sin(Math.PI * u)
            const end = h - 0.53 * Math.sin(Math.PI * v)
            const a = x + (u - 0.5) * 5.42
            const b = x + (v - 0.5) * 5.42
            p.rod(0x735736, a, y, 31.83, b, end, 31.83, 0.016)
            if (i % 6 < 4 && i > 4 && i < 32) {
                const j = Math.floor(i / 6)
                const c = j === 2 ? 0xffaa41 : j === 4 ? 0x89d7ee : cream
                const l = 0.6 + 0.53 * hash(j)
                const az = 31.59 + 0.12 * Math.sin(i * 1.78)
                const bz = 31.59 + 0.12 * Math.sin((i + 1) * 1.78)
                p.tri(c, a, y, 31.83, b, end, 31.83, b, end - l, bz)
                p.tri(c, a, y, 31.83, b, end - l, bz, a, y - l, az)
            }
        }
    }
    return p.geometry()
}
