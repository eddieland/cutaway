import { BufferAttribute } from 'three'

import { tau } from './bay.ts'
import { Paint, cream, hash, ink } from './paint.ts'

function bream(p: Paint, gilt: boolean) {
    const fin = gilt ? 0xf48036 : 0x68bdce
    for (let j = 0; j <= 22; j++) {
        const t = j / 22
        const z = t * 0.456 - 0.224
        const section = Math.sin(Math.PI * t) ** 0.68 * (1.24 - 0.69 * t)
        const r = 0.104 * section + 0.007
        for (let i = 0; i < 22; i++) {
            const a = (tau * i) / 22
            const x = Math.sin(a) * r * 0.48
            const up = Math.cos(a)
            const y = up * r + 0.014 * Math.sin(2 * Math.PI * t)
            const stripe = (i === 6 || i === 16) && j > 6
            const back = up > 0.62 || j === 6
            const c = stripe
                ? 0xffce45
                : back
                  ? gilt
                      ? 0xb96628
                      : 0x166580
                  : up < -0.38
                    ? cream
                    : gilt
                      ? 0xffb62c
                      : 0xafe5ed
            const k = p.positions.length / 3
            const next = k + (i === 21 ? -21 : 1)
            p.vertex(x, y, z, c, 0.97 + 0.03 * Math.sin(i * 1.71 + j * 3.9))
            if (j > 0) {
                p.indices.push(k - 22, k, next, k - 22, next, next - 22)
            }
        }
    }
    for (const s of [-1, 1]) {
        p.ball(cream, s * 0.036, 0.034, -0.143, 0.009, 0.021, 0.022)
        p.ball(ink, s * 0.042, 0.034, -0.146, 0.007, 0.016, 0.017)
        p.ball(cream, s * 0.049, 0.042, -0.151, 0.004)
        p.tri(fin, 0, 0, 0.185, 0, s * 0.104, 0.356, 0, 0, 0.291)
        p.tri(fin, s * 0.044, 0.017, -0.059, s * 0.097, -0.058, 0.026, s * 0.038, -0.039, 0.033)
        p.rod(ink, s * 0.039, 0.047, -0.111, s * 0.052, 0.003, -0.09, 0.003)
    }
    p.tri(fin, 0, 0.09, -0.084, 0, 0.141, 0.034, 0, 0.041, 0.116)
    p.tri(fin, 0, -0.065, 0.023, 0, -0.096, 0.154, 0, -0.021, 0.187)
}

export function school() {
    const p = new Paint()
    const centers: number[] = []
    for (let i = 0; i < 54; i++) {
        const u = hash(i) - 0.5
        const v = hash(i + 84) - 0.5
        const x = u * 5.1
        const z = v * 3.86
        const y = (hash(i + 124) - 0.5) * 1.36 - 0.22 * Math.cos(x * 1.63 + z)
        const start = p.positions.length
        bream(p, i % 7 === 0)
        const size = 0.51 + 0.55 * hash(i * 99.82)
        for (let j = start; j < p.positions.length; j += 3) {
            centers.push(x, y, z)
            p.positions[j] = x + size * (p.positions[j] ?? 0)
            p.positions[j + 1] = y + size * (p.positions[j + 1] ?? 0)
            p.positions[j + 2] = z + size * (p.positions[j + 2] ?? 0)
        }
    }
    const g = p.geometry()
    g.setAttribute('shoal', new BufferAttribute(Float32Array.from(centers), 3))
    return g
}
