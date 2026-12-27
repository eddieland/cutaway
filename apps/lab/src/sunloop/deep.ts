import { tau } from './bay.ts'
import { Paint, red, cream } from './paint.ts'

export function cap() {
    const p = new Paint()
    // A hollow rubber cap. A pinched, doubled hem and two raised seams
    // give it an open silhouette even after its red has gone.
    for (let j = 0; j <= 21; j++) {
        const u = (j - 3) / 18
        const angle = (Math.max(0, u) * Math.PI) / 2
        for (let i = 0; i < 48; i++) {
            const k = p.positions.length / 3
            const n = i === 47 ? k - 47 : k + 1
            const a = (i * tau) / 48
            const pinch = Math.sin(3 * a + 1.6 * u) * 0.011
            const hem = j < 3 ? (j === 0 ? -0.011 : 0.004) : 0
            const r = Math.cos(angle) * (0.132 + pinch + hem + (i % 24 === 0 ? 0.004 : 0))
            const c = j === 0 ? 0x952511 : j > 2 && j < 7 ? cream : red
            const y = Math.sin(angle) * 0.151 + Math.min(0, u) * 0.13 - 0.06 + pinch * 1.8
            p.vertex(r * Math.sin(a), y, r * Math.cos(a) * 1.17, c, i % 24 === 0 ? 1.23 : 1)
            if (j > 0) {
                p.indices.push(k - 48, n - 48, k, k, n - 48, n)
            }
        }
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
