/** Small shapes with their ink in the vertices, merged into one geometry each, so that a wood is one draw. */
import { BufferAttribute, BufferGeometry, Color, Vector3 } from 'three'
import type { Matrix4 } from 'three'

const scratch = new Vector3()
const tint = new Color()

/** Collects triangles with one ink each. */
export class Shape {
    private readonly positions: number[] = []
    private readonly normals: number[] = []
    private readonly colors: number[] = []

    triangle(a: Vector3, b: Vector3, c: Vector3, ink: number): this {
        const normal = b.clone().sub(a).cross(c.clone().sub(a)).normalize()
        tint.set(ink)
        for (const p of [a, b, c]) {
            this.positions.push(p.x, p.y, p.z)
            this.normals.push(normal.x, normal.y, normal.z)
            this.colors.push(tint.r, tint.g, tint.b)
        }
        return this
    }

    quad(a: Vector3, b: Vector3, c: Vector3, d: Vector3, ink: number): this {
        return this.triangle(a, b, c, ink).triangle(a, c, d, ink)
    }

    /** Rings of points joined into a skin: a trunk, a cone, a car's body. Each ring has the same number of points. */
    loft(rings: readonly (readonly Vector3[])[], ink: (ring: number, side: number) => number): this {
        for (let r = 0; r + 1 < rings.length; r++) {
            const near = rings[r] ?? []
            const far = rings[r + 1] ?? []
            for (const [i, a] of near.entries()) {
                const j = (i + 1) % near.length
                const [b, c, d] = [near[j], far[j], far[i]]
                if (b !== undefined && c !== undefined && d !== undefined) {
                    this.quad(a, d, c, b, ink(r, i))
                }
            }
        }
        return this
    }

    /** A cone, or a trunk when both radii are given, standing on `y`. */
    cone(x: number, y: number, z: number, wide: number, top: number, tall: number, sides: number, ink: number): this {
        const ring = (radius: number, at: number): Vector3[] =>
            Array.from({ length: sides }, (_, i) => {
                const turn = (i / sides) * Math.PI * 2 + 0.3
                return new Vector3(x + Math.cos(turn) * radius, at, z + Math.sin(turn) * radius)
            })
        return this.loft([ring(wide, y), ring(top, y + tall), ring(0.001, y + tall)], () => ink)
    }

    ball(x: number, y: number, z: number, wide: number, tall: number, ink: number, sides = 9, rows = 6): this {
        const rings = Array.from({ length: rows + 1 }, (_, r) => {
            const lift = (r / rows) * Math.PI
            return Array.from({ length: sides }, (__, i) => {
                const turn = (i / sides) * Math.PI * 2
                const radius = Math.sin(lift) * wide
                return new Vector3(x + Math.cos(turn) * radius, y - Math.cos(lift) * tall, z + Math.sin(turn) * radius)
            })
        })
        return this.loft(rings, () => ink)
    }

    box(x: number, y: number, z: number, wide: number, tall: number, deep: number, ink: number, roof?: number): this {
        const p = (dx: number, dy: number, dz: number): Vector3 =>
            new Vector3(x + (dx * wide) / 2, y + dy * tall, z + (dz * deep) / 2)
        this.quad(p(-1, 0, 1), p(1, 0, 1), p(1, 1, 1), p(-1, 1, 1), ink)
        this.quad(p(1, 0, -1), p(-1, 0, -1), p(-1, 1, -1), p(1, 1, -1), ink)
        this.quad(p(1, 0, 1), p(1, 0, -1), p(1, 1, -1), p(1, 1, 1), ink)
        this.quad(p(-1, 0, -1), p(-1, 0, 1), p(-1, 1, 1), p(-1, 1, -1), ink)
        if (roof === undefined) {
            return this.quad(p(-1, 1, 1), p(1, 1, 1), p(1, 1, -1), p(-1, 1, -1), ink)
        }
        const ridge = tall + wide * 0.42
        const a = new Vector3(x, y + ridge, z + deep / 2)
        const b = new Vector3(x, y + ridge, z - deep / 2)
        this.quad(p(-1, 1, -1), p(-1, 1, 1), a, b, roof)
        this.quad(p(1, 1, 1), p(1, 1, -1), b, a, roof)
        this.triangle(p(-1, 1, 1), p(1, 1, 1), a, ink)
        return this.triangle(p(1, 1, -1), p(-1, 1, -1), b, ink)
    }

    /** A thin rod between two points. */
    rod(a: Vector3, b: Vector3, radius: number, ink: number): this {
        const along = b.clone().sub(a).normalize()
        const side = scratch.set(0, 1, 0).cross(along).normalize().clone()
        const up = along.clone().cross(side)
        const ring = (at: Vector3): Vector3[] =>
            Array.from({ length: 5 }, (_, i) => {
                const turn = (i / 5) * Math.PI * 2
                return at
                    .clone()
                    .addScaledVector(side, Math.cos(turn) * radius)
                    .addScaledVector(up, Math.sin(turn) * radius)
            })
        return this.loft([ring(a), ring(b)], () => ink)
    }

    build(move?: Matrix4): BufferGeometry {
        const geometry = new BufferGeometry()
        geometry.setAttribute('position', new BufferAttribute(new Float32Array(this.positions), 3))
        geometry.setAttribute('normal', new BufferAttribute(new Float32Array(this.normals), 3))
        geometry.setAttribute('color', new BufferAttribute(new Float32Array(this.colors), 3))
        if (move !== undefined) {
            geometry.applyMatrix4(move)
        }
        return geometry
    }
}
