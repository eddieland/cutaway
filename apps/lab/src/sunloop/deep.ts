import { Paint, red, cream } from './paint.ts'

export function cap() {
    const p = new Paint()
    p.ball(red, 0, 0, 0, 0.15, 0.12, 0.15)
    p.drum(cream, 0, -0.02, 0, 0.157, 0.155, 0.025)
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
