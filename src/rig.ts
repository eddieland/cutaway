import { gunwale } from './holiday.ts'
import { model } from './model.ts'
import { Paint, cream, gold, ink, red, hash } from './paint.ts'

export const [launch, sails] = await Promise.all([
    model(new URL('./art/launch.bin', import.meta.url)),
    model(new URL('./art/sails.bin', import.meta.url)),
])
const teak = 0x80371c
const wood = 0xc88549
const brass = 0xc79251

// Spun yarns laid round a sagging centerline.
export function hemp(
    p: Paint,
    x: number,
    y: number,
    z: number,
    X: number,
    Y: number,
    Z: number,
    r: number,
    sag: number,
    maxTurns = 64,
) {
    const dx = X - x
    const dz = Z - z
    const length = Math.hypot(dx, dz) || 1
    const turns = Math.min(maxTurns, Math.floor(length / r / 3))
    for (let i = 0; i <= turns * 4; i++) {
        const u = i / (turns * 4)
        for (let j = 0; j < 10; j++) {
            const a = j * 0.62832
            const k = p.positions.length / 3
            const next = k + (j === 9 ? -9 : 1)
            const twist = 0.9 + 0.1 * Math.cos(a * 3 - i * 1.57)
            const w = r * Math.cos(a) * twist
            p.vertex(
                x + u * dx - (w * dz) / length,
                y + (Y - y) * u - sag * u * (1 - u) * 4 + r * Math.sin(a) * twist,
                z + u * dz + (w * dx) / length,
                0xffd292,
                0.48 + 0.49 * (twist - 0.8) * 5,
            )
            if (i > 0) {
                p.indices.push(k - 10, next - 10, k, k, next - 10, next)
            }
        }
    }
}
const edge = (a: number) => 0.624 + Math.max(0, Math.abs(a - 0.5) - 0.24) ** 2 * (1.84 + a)
const line = (u: number) => 0.342 + 0.065 * Math.sin(2 * u - 0.61) ** 2
function lifeBelt(p: Paint) {
    // A faded canvas life ring on the stern seat. Four bindings hold
    // the floating line just clear of the rolled edge.
    for (let i = 0; i <= 128; i++) {
        const a = (i * Math.PI) / 64 + 0.21
        const collar = i % 32 < 5
        const r = collar ? 0.089 : 0.082
        for (let j = 0; j < 18; j++) {
            const v = (j * Math.PI) / 9
            const k = p.positions.length / 3
            const m = j === 17 ? k - 17 : k + 1
            const arc = 0.247 + r * Math.cos(v)
            const c = collar ? cream : j === 0 ? 0xa93a18 : 0xf84213
            p.vertex(
                -1.771 + arc * Math.cos(a),
                0.92 + r * Math.sin(v),
                0.103 + arc * Math.sin(a),
                c,
                0.87 + 0.19 * Math.sin(v),
            )
            if (i > 0) {
                p.indices.push(k - 18, m - 18, k, k, m - 18, m)
            }
        }
        const b = a + Math.PI / 64
        p.rod(
            0xffcb81,
            -1.771 + line(a) * Math.cos(a),
            0.925,
            0.103 + line(a) * Math.sin(a),
            -1.771 + line(b) * Math.cos(b),
            0.925,
            0.103 + line(b) * Math.sin(b),
            0.011,
        )
    }
}
function locker(p: Paint) {
    // Raised teak lip, caulked planks, two folded hinges and a line flaked
    // onto the bench beside a canvas life ring.
    for (const s of [-1, 1]) {
        p.rod(teak, 0.021, 0.98, s * 0.621, 1.534, 0.98, s * 0.621, 0.026)
        p.box(brass, 0.46, 0.938, s * 0.663, 0.19, 0.076, 0.021)
        p.rod(0xffd38a, 0.36, 0.981, s * 0.663, 0.56, 0.981, s * 0.663, 0.019)
        for (let i = 0; i < 6; i++) {
            const x = 0.185 + i * 0.231
            p.rod(0xc47f44, x - 0.112, 0.994, s * 0.01, x - 0.112, 0.994, s * 0.596, 0.007)
            p.drum(0x754320, x, 1.001, s * 0.526, 0.012, 0.012, 0.004)
        }
        for (let i = 0; i < 9; i++) {
            const x = -1.61 + s * 0.641
            p.drum(brass, x, 0.834, -0.399 + i * 0.1, 0.011, 0.012, 0.008)
        }
    }
    lifeBelt(p)
    for (let i = 0; i < 8; i++) {
        const y = 0.64 + i * 0.015
        for (let j = 0; j < 36; j++) {
            const a = j * 0.17453 + i * 0.015
            const b = a + 0.17453
            p.rod(
                i % 2 ? 0xbd8242 : 0xf3bc6e,
                -0.49 + Math.cos(a) * 0.228,
                y,
                0.575 + Math.sin(a) * 0.206,
                -0.49 + Math.cos(b) * 0.228,
                y,
                0.575 + Math.sin(b) * 0.206,
                0.015,
            )
        }
    }
    hemp(p, -0.49, 0.752, 0.786, -1.812, 0.775, 0.913, 0.018, 0.095)
    for (let j = 0; j < 162; j++) {
        const a = hash(j * 13.666)
        const x = a * 3.74 - 1.87
        const z = hash(j + 314) > 0.5 ? 1.095 : -1.095
        const y = 0.447 + 0.164 * hash(j)
        p.rock(j % 2 ? 0xbb9772 : 0xe5cda4, x, y, z, 0.003 + 0.024 * hash(j + 7), 0.004, 0.0014)
    }
}
export function boat() {
    const p = new Paint()
    gunwale(p)
    locker(p)
    p.rod(teak, 0, 0.6, 0, 0, 6.71, 0, 0.052)
    p.rod(wood, 0, 0.78, 0.02, 0, 6.64, 0.02, 0.046)
    p.rod(teak, 0, 1, 0, -3.32, 1.105, 0.13, 0.049)
    p.rod(cream, 0.055, 1, 0.03, 3.058, 1.1, 0.1, 0.022)
    p.tri(red, 0, 6.68, 0, -1.17, 6.39, 0.18, 0, 6.27, 0.06)
    for (const side of [-1, 1]) {
        const top = side > 0 ? 6.17 : 6.44
        // The backstay clears even the fullest part of the billowing main.
        const anchor = side < 0 ? 0.489 : 0
        p.rod(teak, 0, top + 0.121, 0, 3.46 * side, 0.764, anchor, 0.014)
        p.drum(brass, 3.46 * side, 0.802, anchor, 0.027, 0.041, 0.104)
        p.rod(teak, 0, 6.07, 0, -0.28, 0.625, side * 1.01, 0.011)
        p.rod(brass, 0, 4.88, 0, 0.08, 0.633, side * 1.03, 0.012)
        p.rod(cream, 0.09 * side, top - 0.1, 0, 0.09 * side, 1, 0.052, 0.01)
        for (let j = 0; j < 10; j++) {
            p.rod(wood, side * 0.177, 1.06 + ((top - 1.4) * j) / 10, 0, 0, 1.06 + ((top - 1.4) * j) / 10, 0, 0.012)
        }
        for (let i = 0; i < 36; i++) {
            const t = i / 36
            const u = (i + 1) / 36
            const width = (a: number) =>
                side *
                1.044 *
                (1 - 0.38 * Math.max(0, (0.24 - a) / 0.24) ** 2 - 0.988 * Math.max(0, (a - 0.7) / 0.3) ** 1.51)

            const x = (t - 0.5) * 6.98
            const X = (u - 0.5) * 6.98
            p.rod(teak, x, edge(t), width(t), X, edge(u), width(u), 0.032)
            p.rod(cream, x, edge(t) - 0.283, width(t) * 0.96, X, edge(u) - 0.283, width(u) * 0.96, 0.022)
        }
        for (const end of [-1, 1]) {
            const x = end * 1.83
            const z = side * 0.934
            p.box(teak, x, 0.66, z, 0.235, 0.042, 0.11)
            p.rod(brass, x - 0.045, 0.68, z, x - 0.03, 0.751, z, 0.024)
            p.rod(brass, x + 0.045, 0.68, z, x + 0.03, 0.751, z, 0.024)
            p.rod(0xeace96, x - 0.137, 0.763, z, x + 0.137, 0.763, z, 0.027)
        }
        for (let i = 0; i < 18; i++) {
            p.rock(brass, -1.82 + i * 0.21, 0.452, side * 1.095, 0.009, 0.009, 0.004)
        }
    }
    p.box(teak, -1.61, 0.708, 0, 1.63, 0.144, 1.2)
    p.box(ink, -1.61, 0.786, 0, 1.54, 0.034, 1.09)
    p.box(ink, 0.77, 0.78, 0, 1.41, 0.3, 1.27)
    p.box(cream, 0.77, 0.941, 0, 1.49, 0.082, 1.32)
    for (let i = 0; i < 6; i++) {
        p.box(wood, 0.185 + i * 0.231, 0.988, 0, 0.222, 0.022, 1.21)
    }
    for (let i = 0; i < 11; i++) {
        p.box(wood, -1.61, 0.816, -0.5 + i * 0.1, 1.475, 0.029, 0.087)
    }
    for (let i = 0; i < 9; i++) {
        p.drum(i % 2 ? cream : brass, 0, 0.892 + i * 0.016, 0, 0.079, 0.08, 0.015)
    }
    hemp(p, -1.83, 0.75, 0.94, -0.34, 0.68, 0.98, 0.025, 0.069)
    hemp(p, 0.43, 0.67, 0.98, 1.86, 0.75, 0.93, 0.024, 0.06)
    p.ball(gold, 0, 6.698, 0, 0.064)
    return p.geometry()
}
