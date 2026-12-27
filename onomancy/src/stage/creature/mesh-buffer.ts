import type { Vector3 } from 'three'
import { BufferAttribute, BufferGeometry, Color, Vector3 as V3 } from 'three'

import type { Hold } from './skinning.ts'

/** Vertices on their way to one draw call. Every part of the animal that shares a material goes in one of these. */
export class MeshBuffer {
    readonly position: number[] = []
    readonly normal: number[] = []
    readonly color: number[] = []
    readonly bone: number[] = []
    readonly share: number[] = []
    /** Blush, grey, wind (how much the breeze moves it), gloss. */
    readonly mask: number[] = []
    /** For shells: the point of skin this hair grows from, and how far up it this is. */
    readonly root: number[] = []
    /** The color inside a marking, and how deep inside one this is. Empty when nothing here is marked. */
    readonly mark: number[] = []
    readonly index: number[] = []
    private readonly shells: boolean

    constructor(shells = false) {
        this.shells = shells
    }

    get count(): number {
        return this.position.length / 3
    }

    add(p: Vector3, n: Vector3, color: Color, hold: Hold, blush = 0, grey = 0, wind = 0, gloss = 0): number {
        // Whatever reaches the ground rests on it.
        this.position.push(p.x, Math.max(p.y, 0.002), p.z)
        this.normal.push(n.x, n.y, n.z)
        this.color.push(color.r, color.g, color.b)
        this.bone.push(...hold.bone)
        this.share.push(...hold.share)
        this.mask.push(blush, grey, wind, gloss)
        return this.position.length / 3 - 1
    }

    triangle(a: number, b: number, c: number): void {
        this.index.push(a, b, c)
    }

    /** Everything so far was made in the grown animal's meters: this makes it the real size. */
    build(scale: number): BufferGeometry {
        const g = new BufferGeometry()
        const size = (list: number[]): Float32Array => Float32Array.from(list, (x) => x * scale)
        g.setAttribute('position', new BufferAttribute(size(this.position), 3))
        g.setAttribute('normal', new BufferAttribute(Float32Array.from(this.normal), 3))
        g.setAttribute('color', new BufferAttribute(Float32Array.from(this.color), 3))
        g.setAttribute('skinIndex', new BufferAttribute(Uint16Array.from(this.bone), 4))
        g.setAttribute('skinWeight', new BufferAttribute(Float32Array.from(this.share), 4))
        g.setAttribute('aMask', new BufferAttribute(Float32Array.from(this.mask), 4))
        if (this.shells) {
            g.setAttribute('aRoot', new BufferAttribute(Float32Array.from(this.root), 4))
        }
        if (this.mark.length > 0) {
            const mark = new Float32Array(this.count * 4)
            mark.set(this.mark)
            g.setAttribute('aMark', new BufferAttribute(mark, 4))
        }
        const Wide = this.count > 65_535 ? Uint32Array : Uint16Array
        g.setIndex(new BufferAttribute(Wide.from(this.index), 1))
        g.computeBoundingSphere()
        return g
    }
}

export interface SheetPoint {
    at: Vector3
    color: Color
    hold: Hold
    blush?: number
    grey?: number
    wind?: number
    gloss?: number
}

/**
 * A surface from a grid of points, with smooth normals worked out from the grid. `wrap` joins the last column to the
 * first. Rows run away from the root and columns turn counterclockwise seen from the tip, so that the outside faces
 * out.
 */
export function sheet(
    out: MeshBuffer,
    rows: number,
    columns: number,
    wrap: boolean,
    point: (row: number, column: number) => SheetPoint,
): void {
    const points: SheetPoint[] = []
    const across = wrap ? columns : columns + 1
    for (let i = 0; i <= rows; i++) {
        for (let j = 0; j < across; j++) {
            points.push(point(i, j))
        }
    }
    const at = (i: number, j: number): number => i * across + (wrap ? (j + across) % across : j)
    const normals = points.map(() => new V3())
    const u = new V3()
    const w = new V3()
    const faces: [number, number, number][] = []
    const face = (a: number, b: number, c: number): void => {
        u.subVectors(points[b].at, points[a].at)
        w.subVectors(points[c].at, points[a].at)
        u.cross(w)
        if (u.lengthSq() < 1e-16) {
            return
        }
        faces.push([a, b, c])
        normals[a].add(u)
        normals[b].add(u)
        normals[c].add(u)
    }
    for (let i = 0; i < rows; i++) {
        for (let j = 0; j < columns; j++) {
            face(at(i, j), at(i, j + 1), at(i + 1, j + 1))
            face(at(i, j), at(i + 1, j + 1), at(i + 1, j))
        }
    }
    // A row squeezed into one point shares one normal.
    for (const i of [0, rows]) {
        if (points[at(i, 0)].at.distanceToSquared(points[at(i, Math.floor(across / 2))].at) < 1e-10) {
            u.set(0, 0, 0)
            for (let j = 0; j < across; j++) {
                u.add(normals[at(i, j)])
            }
            for (let j = 0; j < across; j++) {
                normals[at(i, j)].copy(u)
            }
        }
    }
    const first = out.count
    for (const [i, p] of points.entries()) {
        out.add(p.at, normals[i].normalize(), p.color, p.hold, p.blush, p.grey, p.wind, p.gloss)
    }
    for (const [a, b, c] of faces) {
        out.triangle(first + a, first + b, first + c)
    }
}

/** A tube along a path, thick or flat, with a closed round tip. `radius` gives half width and half thickness. */
export function tube(
    out: MeshBuffer,
    path: Vector3[],
    sides: number,
    radius: (t: number) => [number, number],
    dress: (t: number, angle: number, at: Vector3) => Omit<SheetPoint, 'at'>,
    up: Vector3 = new V3(0, 1, 0),
    bump?: (t: number, angle: number) => number,
): void {
    const rows = path.length - 1
    // Carry one direction along the path, so that the tube never twists.
    const tangents = path.map((_, i) =>
        path[Math.min(rows, i + 1)]
            .clone()
            .sub(path[Math.max(0, i - 1)])
            .normalize(),
    )
    let side = up.clone().cross(tangents[0])
    if (side.lengthSq() < 1e-4) {
        side = new V3(1, 0, 0).cross(tangents[0])
    }
    side.normalize()
    const frames = tangents.map((t) => {
        side.addScaledVector(t, -side.dot(t)).normalize()
        return { side: side.clone(), above: t.clone().cross(side) }
    })
    sheet(out, rows + 1, sides, true, (i, j) => {
        const row = Math.min(i, rows)
        const t = row / rows
        const angle = (j / sides) * Math.PI * 2
        const at = path[row].clone()
        if (i <= rows) {
            const [a, b] = radius(t)
            const lift = 1 + (bump?.(t, angle) ?? 0)
            at.addScaledVector(frames[row].side, Math.cos(angle) * a * lift)
            at.addScaledVector(frames[row].above, Math.sin(angle) * b * lift)
        }
        return { at, ...dress(t, angle, at) }
    })
}

export const holdOne = (bone: number): Hold => ({
    bone: [bone, 0, 0, 0],
    share: [1, 0, 0, 0],
    region: { body: 0, belly: 0, head: 1, muzzle: 0, beak: 0, limb: 0, foot: 0 },
})

/** A share of each of two bones. */
export const holdTwo = (a: number, b: number, t: number): Hold => ({
    ...holdOne(a),
    bone: [a, b, 0, 0],
    share: [1 - t, t, 0, 0],
})

/** Between the two nearest bones of a chain: `t` goes from its first bone (0) to its last (1). */
export function holdAlong(chain: readonly number[], t: number): Hold {
    const f = Math.max(0, Math.min(1, t)) * (chain.length - 1)
    const i = Math.min(chain.length - 2, Math.floor(f))
    return chain.length < 2 ? holdOne(chain[0]) : holdTwo(chain[i], chain[i + 1], f - i)
}

export const tone = (color: Color, by: number): Color => new Color().copy(color).multiplyScalar(by)
export const blend = (a: Color, b: Color, t: number): Color => new Color().copy(a).lerp(b, t)
