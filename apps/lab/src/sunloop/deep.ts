import { course } from './pace.ts'
import { Paint, hash } from './paint.ts'

// Only the strip of the 360 m disk within visibility. Its far edge continues under the beach.
export function pleats() {
    const p = new Paint()
    for (let i = -4; i <= 4; i++) {
        const x = i * course.foldWidthM
        p.ball(0x043451, x, -15, 0, 6, 16, 56)
        p.ball(0x16657b, x + 0.8, -14.5, 0, 4.6, 16, 58)
        for (let k = 0; k < 24; k++) {
            const z = k * 1.4 - 15
            p.ball(0x7bf5de, x + 0.5, 1.5 - 16 * (1 - Math.sqrt(1 - (z / 58) ** 2)), z, 0.19, 0.16, 0.29)
        }
    }
    return p.geometry()
}
export function particles(c: number) {
    const p = new Paint()
    for (let i = 0; i < 470; i++) {
        const x = hash(i + 852) * 16 - 8
        const y = hash(i + 924) * 10 - 5
        const z = hash(i * 1.7) * 16 - 8
        const r = hash(i) * 0.027
        p.tri(c, x - r, y - r, z, x, y + r, z, x + r, y - r, z + r)
    }
    return p.geometry()
}

// Two rows appear parallel at first. The inside row turns in over the swimmer.
export function lights() {
    const p = new Paint()
    for (let i = 0; i < 54; i++) {
        const z = i * 1.08 - 31
        const x = 0.006 * z * z
        p.rock(0x86ffea, -4 + x, 0, z, 0.092, 0.076, 0.18)
        p.rock(0xb2ffed, 4 + x, 0.4, z, 0.16, 0.11, 0.22)
    }
    return p.geometry()
}
