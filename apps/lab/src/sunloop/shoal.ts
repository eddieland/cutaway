import { BufferAttribute } from 'three'

import { tau } from './bay.ts'
import { Paint, cream, hash, ink } from './paint.ts'

// Lobes taper around a central ray. Each has a thin lens section, a
// translucent edge and a dark root which turns with the tail.
function lobe(p: Paint, color: number, kind: 'pectoral' | 'tail' | 'back', side: number, simple: boolean) {
    const ribs = simple ? 5 : 12
    const around = simple ? 4 : 8
    const tail = kind === 'tail'
    const flank = kind === 'pectoral'
    for (let i = 0; i <= ribs; i++) {
        const u = i / ribs
        const arch = Math.sin(Math.PI * u) ** 0.79
        const x = flank ? side * (0.034 + u * 0.044 + 0.029 * arch) : Math.sin(u * 3.14) * side * 0.012
        const y = flank ? 0.013 - 0.064 * u : side * (tail ? 0.103 * u ** 1.37 : 0.073 + 0.049 * arch - 0.047 * u)
        const z = flank ? -0.081 + 0.143 * u : tail ? 0.219 + 0.129 * u : -0.107 + 0.255 * u
        const width = (tail ? 0.031 : flank ? 0.019 : 0.029) * arch + (tail ? 0.014 : 0.01) * (1 - u) + 0.0014
        for (let j = 0; j < around; j++) {
            const a = (j * tau) / around
            const edge = width * Math.sin(a)
            const k = p.positions.length / 3
            const n = j === around - 1 ? k - around + 1 : k + 1
            const rib = (arch * 0.008 + 0.0017) * Math.cos(a)
            const c = j === around / 4 ? (tail ? ink : cream) : color
            p.vertex(x + rib, y + edge, z - (tail ? side * edge * 0.56 : 0), c, 0.68 + u * 0.51 + 0.12 * (i % 2))
            if (i > 0) {
                p.indices.push(k - around, k, n, k - around, n, n - around)
            }
        }
    }
}

function bream(p: Paint, gilt: boolean, simple: boolean) {
    const parts = simple ? 12 : 22
    const stripeAt = simple ? 3 : 6
    const fin = gilt ? 0xf48036 : 0x68bdce
    for (let j = 0; j <= parts; j++) {
        const t = j / parts
        const z = t * 0.456 - 0.224
        const section = Math.sin(Math.PI * t) ** 0.68 * (1.24 - 0.69 * t)
        const r = 0.104 * section + 0.007
        for (let i = 0; i < parts; i++) {
            const a = (tau * i) / parts
            const x = Math.sin(a) * r * 0.48
            const up = Math.cos(a)
            const y = up * r + 0.014 * Math.sin(2 * Math.PI * t)
            const stripe = (i === stripeAt || i === parts - stripeAt) && j > stripeAt
            const back = up > 0.62 || j === stripeAt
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
            const next = k + (i === parts - 1 ? 1 - parts : 1)
            p.vertex(x, y, z, c, 0.97 + 0.03 * Math.sin(i * 1.71 + j * 3.9))
            if (j > 0) {
                p.indices.push(k - parts, k, next, k - parts, next, next - parts)
            }
        }
    }
    for (const s of [-1, 1]) {
        if (simple) {
            p.rock(ink, s * 0.042, 0.034, -0.146, 0.009, 0.019, 0.019)
        } else {
            p.ball(cream, s * 0.036, 0.034, -0.143, 0.009, 0.021, 0.022)
            p.ball(ink, s * 0.042, 0.034, -0.146, 0.007, 0.016, 0.017)
            p.ball(cream, s * 0.049, 0.042, -0.151, 0.004)
        }
        lobe(p, fin, 'tail', s, simple)
        lobe(p, fin, 'pectoral', s, simple)
        lobe(p, fin, 'back', s, simple)
        p.rod(ink, s * 0.039, 0.047, -0.111, s * 0.052, 0.003, -0.09, 0.003)
    }
}

export function school(simple: boolean) {
    const p = new Paint()
    const centers: number[] = []
    for (let i = 0; i < 54; i++) {
        const u = hash(i) - 0.5
        const v = hash(i + 84) - 0.5
        const x = u * 5.1
        const z = v * 4.55
        const y = (hash(i + 124) - 0.61) * 1.61 - 0.22 * Math.cos(x * 1.63 + z)
        const start = p.positions.length
        bream(p, i % 7 === 0, simple)
        const size = 0.58 + 0.57 * hash(i * 99.82)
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
