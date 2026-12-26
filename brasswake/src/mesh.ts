export type Point = [number, number, number]
export const TAU = Math.PI * 2
export const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v))

export function dice(seed: number) {
    let state = seed
    return () => {
        state = (Math.imul(1664525, state) + 1013904223) >>> 0
        return state / 4294967296
    }
}

export function shade(rgb: number, m: number) {
    const r = Math.min(255, (rgb >> 16) * m)
    const g = Math.min(255, ((rgb >> 8) & 255) * m)
    const b = Math.min(255, (rgb & 255) * m)
    return (r << 16) | (g << 8) | Math.floor(b)
}

export const timber = 0x60381e
export const oak = 0x995427
export const gold = 0xffb723
export const iron = 0x3c3734
export const blue = 0x224893
export const red = 0xb52116
export const linen = 0xffe8ad

/** Triangles with painted corners. A face gets its own vertices where a hard edge splits the colors. */
export class Mesh {
    vertices: number[] = []
    indices: number[] = []
    surface = 0
    part = 0
    dye = 0
    bone = 0
    x = 0
    y = 0
    z = 0
    cos = 1
    sin = 0
    scale = 1
    at(x = 0, y = 0, z = 0, yaw = 0, scale = 1) {
        this.x = x
        this.y = y
        this.z = z
        this.cos = Math.cos(yaw)
        this.sin = Math.sin(yaw)
        this.scale = scale
    }
    vertex([x, y, z]: Point, c: number) {
        this.vertices.push(
            this.x + (this.cos * x + this.sin * z) * this.scale,
            this.y + y * this.scale,
            this.z + (this.cos * z - this.sin * x) * this.scale,
            c >> 16,
            (c >> 8) & 255,
            c & 255,
            this.part,
            this.dye,
            this.surface + this.bone * 32,
        )
    }
    tri(a: Point, b: Point, c: Point, ca: number, cb = ca, cc = ca) {
        const i = this.vertices.length / 9
        this.vertex(a, ca)
        this.vertex(b, cb)
        this.vertex(c, cc)
        this.indices.push(i, i + 1, i + 2)
    }
    quad(a: Point, b: Point, c: Point, d: Point, ca: number, cb = ca, cc = ca, cd = ca) {
        const i = this.vertices.length / 9
        this.vertex(a, ca)
        this.vertex(b, cb)
        this.vertex(c, cc)
        this.vertex(d, cd)
        this.indices.push(i, i + 1, i + 2, i, i + 2, i + 3)
    }
    // Heights are measured from the foot of a block, for stacked courses of masonry.
    box(x: number, y: number, z: number, w: number, h: number, d: number, c: number, top = 1, dx = 0, dz = 0) {
        const l = x - w / 2
        const r = x + w / 2
        const n = z - d / 2
        const s = z + d / 2
        const a: Point = [l, y, n]
        const b: Point = [r, y, n]
        const e: Point = [r, y, s]
        const f: Point = [l, y, s]
        const u = x + dx - (w * top) / 2
        const v = x + dx + (w * top) / 2
        const g = z + dz - (d * top) / 2
        const k = z + dz + (d * top) / 2
        const A: Point = [u, y + h, g]
        const B: Point = [v, y + h, g]
        const E: Point = [v, y + h, k]
        const F: Point = [u, y + h, k]
        this.quad(a, b, B, A, shade(c, 0.69), shade(c, 0.69), shade(c, 0.82), shade(c, 0.82))
        this.quad(b, e, E, B, shade(c, 0.52), shade(c, 0.52), shade(c, 0.66), shade(c, 0.66))
        this.quad(e, f, F, E, shade(c, 0.84), shade(c, 0.83), c, c)
        this.quad(f, a, A, F, shade(c, 0.68), shade(c, 0.68), shade(c, 0.87), shade(c, 0.87))
        if (top > 0) {
            this.quad(A, B, E, F, shade(c, 1.17))
        }
        this.quad(a, b, e, f, shade(c, 0.42))
    }
    tube(a: Point, b: Point, r: number, t: number, c: number, sides = 6) {
        const dx = b[0] - a[0]
        const dy = b[1] - a[1]
        const dz = b[2] - a[2]
        const len = Math.hypot(dx, dy, dz) || 1
        const flat = Math.hypot(dx, dz)
        const ux = flat ? dz / flat : 1
        const uz = flat ? -dx / flat : 0
        const vx = (dy * uz) / len
        const vy = flat / len
        const vz = (-dy * ux) / len
        const rim = (p: Point, size: number, i: number): Point => {
            const u = Math.cos((i * TAU) / sides) * size
            const v = Math.sin((i * TAU) / sides) * size
            return [p[0] + ux * u + vx * v, p[1] + vy * v, p[2] + uz * u + vz * v]
        }
        for (let j = 0; j < sides; j++) {
            const p = rim(b, t, j)
            const q = rim(b, t, j + 1)
            const left = 0.82 + 0.31 * Math.cos((j * TAU) / sides + 0.9)
            const right = 0.82 + 0.31 * Math.cos(((j + 1) * TAU) / sides + 0.9)
            if (t > 0) {
                this.quad(
                    rim(a, r, j),
                    rim(a, r, j + 1),
                    q,
                    p,
                    shade(c, left * 0.61),
                    shade(c, right * 0.61),
                    shade(c, right),
                    shade(c, left),
                )
                this.tri(p, q, b, shade(c, left), shade(c, right), shade(c, 1.19))
            } else {
                this.tri(
                    rim(a, r, j),
                    rim(a, r, j + 1),
                    b,
                    shade(c, left * 0.71),
                    shade(c, right * 0.71),
                    shade(c, 1.15),
                )
            }
        }
    }
    patch(x: number, y: number, z: number, w: number, d: number, c: number) {
        for (let i = 0; i < 8; i++) {
            const a = (i * TAU) / 8
            const b = a + TAU / 8
            this.tri(
                [x, y, z],
                [x + w * Math.cos(a), y, z + d * Math.sin(a)],
                [x + w * Math.cos(b), y, z + d * Math.sin(b)],
                c,
            )
        }
    }
}
