import type { Vector3 } from 'three'

import { clamp01 } from '../core/rng.ts'

/**
 * The clay. A body is a list of tapered cones and stretched balls, melted together in order with a soft radius each, or
 * carved out of what is already there. Headless.
 */

/** Runs several million times for each animal, where `Math.hypot` is about ten times slower. */
function length3(x: number, y: number, z: number): number {
    // oxlint-disable-next-line unicorn/prefer-modern-math-apis -- the hottest line of the build, see above
    return Math.sqrt(x * x + y * y + z * z)
}

/** What a lump of clay belongs to, for paint, fur and skinning. */
export type Region = 'body' | 'belly' | 'head' | 'muzzle' | 'beak' | 'limb' | 'foot'

export interface Lump {
    ball: boolean
    carve: boolean
    /** Cone: a and b, their radii. Ball: center in a, radii in b. A cone's are in its stretched space. */
    ax: number
    ay: number
    az: number
    bx: number
    by: number
    bz: number
    ra: number
    rb: number
    /** Cone only: how much it is stretched along each axis. */
    sx: number
    sy: number
    sz: number
    least: number
    /** Ball only: rotation about x (pitch) and then z (roll), as cosines and sines. */
    cp: number
    sp: number
    cr: number
    sr: number
    /** Softness of the join. */
    k: number
    boneA: number
    boneB: number
    region: Region
    /** Typical radius, for skinning. */
    girth: number
}

export interface LumpOptions {
    k?: number
    /** Bones at the two ends of a cone, or one bone. */
    bone: number | readonly [number, number]
    region?: Region
    carve?: boolean
    stretch?: readonly [number, number, number]
    /** Ball only, radians: positive pitch tips the front down. */
    pitch?: number
    roll?: number
}

export function rawDistance(l: Lump, x: number, y: number, z: number): number {
    if (l.ball) {
        const px = x - l.ax
        const py = y - l.ay
        const pz = z - l.az
        const qx = l.cr * px + l.sr * py
        const ry = l.cr * py - l.sr * px
        const qy = l.cp * ry + l.sp * pz
        const qz = l.cp * pz - l.sp * ry
        const ex = qx / l.bx
        const ey = qy / l.by
        const ez = qz / l.bz
        const k0 = length3(ex, ey, ez)
        const fx = ex / l.bx
        const fy = ey / l.by
        const fz = ez / l.bz
        const k1 = length3(fx, fy, fz)
        return k1 < 1e-6 ? -l.girth : (k0 * (k0 - 1)) / k1
    }
    const px = x / l.sx - l.ax
    const py = y / l.sy - l.ay
    const pz = z / l.sz - l.az
    const dx = l.bx - l.ax
    const dy = l.by - l.ay
    const dz = l.bz - l.az
    const t = clamp01((px * dx + py * dy + pz * dz) / (dx * dx + dy * dy + dz * dz + 1e-9))
    const ex = px - dx * t
    const ey = py - dy * t
    const ez = pz - dz * t
    return (length3(ex, ey, ez) - (l.ra + (l.rb - l.ra) * t)) * l.least
}

/** How far along a cone the nearest point is, for blending its two bones. */
export function along(l: Lump, x: number, y: number, z: number): number {
    if (l.ball) {
        return 0.5
    }
    const dx = l.bx - l.ax
    const dy = l.by - l.ay
    const dz = l.bz - l.az
    const t =
        ((x / l.sx - l.ax) * dx + (y / l.sy - l.ay) * dy + (z / l.sz - l.az) * dz) /
        (dx * dx + dy * dy + dz * dz + 1e-9)
    return clamp01(t)
}

export class Sculpt {
    readonly lumps: Lump[] = []

    cone(a: Vector3, b: Vector3, ra: number, rb: number, o: LumpOptions): void {
        const [sx, sy, sz] = o.stretch ?? [1, 1, 1]
        const [boneA, boneB] = typeof o.bone === 'number' ? [o.bone, o.bone] : o.bone
        this.lumps.push({
            ball: false,
            carve: o.carve ?? false,
            ax: a.x / sx,
            ay: a.y / sy,
            az: a.z / sz,
            bx: b.x / sx,
            by: b.y / sy,
            bz: b.z / sz,
            ra,
            rb,
            sx,
            sy,
            sz,
            least: Math.min(sx, sy, sz),
            cp: 1,
            sp: 0,
            cr: 1,
            sr: 0,
            k: o.k ?? 0.5 * Math.min(ra, rb),
            boneA,
            boneB,
            region: o.region ?? 'body',
            girth: (ra + rb) / 2,
        })
    }

    ball(c: Vector3, rx: number, ry: number, rz: number, o: LumpOptions): void {
        const [boneA, boneB] = typeof o.bone === 'number' ? [o.bone, o.bone] : o.bone
        this.lumps.push({
            ball: true,
            carve: o.carve ?? false,
            ax: c.x,
            ay: c.y,
            az: c.z,
            bx: rx,
            by: ry,
            bz: rz,
            ra: 0,
            rb: 0,
            sx: 1,
            sy: 1,
            sz: 1,
            least: 1,
            cp: Math.cos(o.pitch ?? 0),
            sp: Math.sin(o.pitch ?? 0),
            cr: Math.cos(o.roll ?? 0),
            sr: Math.sin(o.roll ?? 0),
            k: o.k ?? 0.4 * Math.min(rx, ry, rz),
            boneA,
            boneB,
            region: o.region ?? 'body',
            girth: (rx + ry + rz) / 3,
        })
    }

    distance(x: number, y: number, z: number, lumps: readonly Lump[] = this.lumps): number {
        let d = 10
        for (const l of lumps) {
            const e = rawDistance(l, x, y, z)
            if (l.carve) {
                const h = Math.max(l.k - Math.abs(d + e), 0)
                d = Math.max(d, -e) + (h * h) / (4 * l.k)
            } else {
                const h = Math.max(l.k - Math.abs(d - e), 0)
                d = Math.min(d, e) - (h * h) / (4 * l.k)
            }
        }
        return d
    }

    normal(x: number, y: number, z: number, out: Vector3, h = 0.004, lumps: readonly Lump[] = this.lumps): Vector3 {
        const a = this.distance(x + h, y - h, z - h, lumps)
        const b = this.distance(x - h, y - h, z + h, lumps)
        const c = this.distance(x - h, y + h, z - h, lumps)
        const d = this.distance(x + h, y + h, z + h, lumps)
        return out.set(a - b - c + d, -a - b + c + d, -a + b - c + d).normalize()
    }

    /** Walks in from outside along a ray and stops at the skin. */
    hit(from: Vector3, dir: Vector3, maxM = 4): Vector3 {
        const d = dir.clone().normalize()
        const p = from.clone()
        let gone = 0
        for (let i = 0; i < 90 && gone < maxM; i++) {
            const s = this.distance(p.x, p.y, p.z)
            if (s < 0.0008) {
                break
            }
            const step = Math.max(s * 0.7, 0.0008)
            p.addScaledVector(d, step)
            gone += step
        }
        return p
    }

    /** The skin as seen from a point inside, looking along `dir`: the outermost crossing within `reachM`. */
    skin(inside: Vector3, dir: Vector3, reachM: number): Vector3 {
        const d = dir.clone().normalize()
        return this.hit(inside.clone().addScaledVector(d, reachM), d.negate(), reachM)
    }
}

/** A random number for a grid cell, 0 to 1. */
export function cell(x: number, y: number, z: number, salt: number): number {
    let h = Math.imul(x, 0x8da6b343) ^ Math.imul(y, 0xd8163841) ^ Math.imul(z, 0xcb1ab31f) ^ Math.imul(salt, 0x5bd1e995)
    h = Math.imul(h ^ (h >>> 13), 0x5bd1e995)
    h ^= h >>> 15
    return (h >>> 0) / 4294967296
}

/** Cheap value noise, 0 to 1. */
export function noise3(x: number, y: number, z: number): number {
    const i = Math.floor(x)
    const j = Math.floor(y)
    const k = Math.floor(z)
    const fx = x - i
    const fy = y - j
    const fz = z - k
    const u = fx * fx * (3 - 2 * fx)
    const v = fy * fy * (3 - 2 * fy)
    const w = fz * fz * (3 - 2 * fz)
    const row = (b: number, c: number): number => {
        const a = cell(i, j + b, k + c, 0)
        return a + (cell(i + 1, j + b, k + c, 0) - a) * u
    }
    const near = row(0, 0) + (row(1, 0) - row(0, 0)) * v
    const far = row(0, 1) + (row(1, 1) - row(0, 1)) * v
    return near + (far - near) * w
}

/**
 * Scattered blots: how deep a point is inside the nearest one, from 0 (outside or at its edge) to 1 (its middle).
 * `keep` is the share of cells that have a blot.
 */
export function blots(x: number, y: number, z: number, keep: number, salt: number, rMin: number, rMax: number): number {
    const ix = Math.floor(x)
    const iy = Math.floor(y)
    const iz = Math.floor(z)
    let best = 0
    for (let i = ix - 1; i <= ix + 1; i++) {
        for (let j = iy - 1; j <= iy + 1; j++) {
            for (let k = iz - 1; k <= iz + 1; k++) {
                if (cell(i, j, k, salt + 4) > keep) {
                    continue
                }
                const dx = i + 0.15 + 0.7 * cell(i, j, k, salt + 1) - x
                const dy = j + 0.15 + 0.7 * cell(i, j, k, salt + 2) - y
                const dz = k + 0.15 + 0.7 * cell(i, j, k, salt + 3) - z
                const r = rMin + (rMax - rMin) * cell(i, j, k, salt + 5)
                best = Math.max(best, 1 - length3(dx, dy, dz) / r)
            }
        }
    }
    return best
}
