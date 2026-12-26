import { shade, TAU } from './mesh.ts'
import type { Mesh, Point } from './mesh.ts'

export const white = 0xffffff
// Each row is a horizontal section at a given height, with two radii and an offset.
// Matching corners across the seam gives a continuous band of light on the limb.
type Ring = [height: number, width: number, depth: number, x: number, z: number]
export function cut(m: Mesh, c: number, sides: number, ...rings: Ring[]) {
    panels(m, c, sides, rings, true)
}
// The belt and trim on the middle mesh wrap an already closed volume.
export function band(m: Mesh, c: number, sides: number, ...rings: Ring[]) {
    panels(m, c, sides, rings, false)
}
function panels(m: Mesh, c: number, sides: number, rings: Ring[], cap: boolean) {
    const point = (p: Ring, i: number): Point => {
        const a = (((i % sides) + 0.5) * TAU) / sides
        return [p[3] + p[1] * Math.sin(a), p[0], p[4] + p[2] * Math.cos(a)]
    }
    // The same corners close the two ends, including the underside seen on an upswing.
    if (cap) {
        for (const end of [rings[0], rings.at(-1)]) {
            if (end && end[1] > 0) {
                const color = shade(c, end === rings[0] ? 0.53 : 0.94)
                for (let i = 1; i < sides - 1; i++) {
                    m.tri(point(end, 0), point(end, i), point(end, i + 1), color)
                }
            }
        }
    }
    for (let i = 0; i < sides; i++) {
        const l = 0.77 + 0.32 * Math.cos(((i + 0.5) * TAU) / sides + 0.72)
        const r = 0.77 + 0.32 * Math.cos(((i + 1.5) * TAU) / sides + 0.72)
        for (let j = 1; j < rings.length; j++) {
            const a = rings[j - 1]
            const b = rings[j]
            if (!a || !b) {
                continue
            }
            const lo = 0.68 + (0.32 * (j - 1)) / (rings.length - 1)
            const hi = 0.68 + (0.32 * j) / (rings.length - 1)
            if (b[1] === 0) {
                m.tri(point(a, i), point(a, i + 1), point(b, i), shade(c, lo * l), shade(c, lo * r), c)
                continue
            }
            m.quad(
                point(a, i),
                point(a, i + 1),
                point(b, i + 1),
                point(b, i),
                shade(c, lo * l),
                shade(c, lo * r),
                shade(c, hi * r),
                shade(c, hi * l),
            )
        }
    }
}
