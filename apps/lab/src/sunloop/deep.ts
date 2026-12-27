import { Paint, hash } from './paint.ts'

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
