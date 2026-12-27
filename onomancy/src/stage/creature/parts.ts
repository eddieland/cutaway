import type { Vector3 } from 'three'
import { Vector3 as V3 } from 'three'

import type { Rng } from '../core/rng.ts'
import type { Looks } from '../looks/looks.ts'
import type { Build, Frame, Life } from './frame.ts'
import type { HeadPlan } from './head.ts'
import type { MeshBuffer } from './mesh-buffer.ts'
import type { Painter } from './paint.ts'
import type { Hold, Skinner } from './skinning.ts'
import { newHold } from './skinning.ts'

/** Everything a part needs to know to be added to an animal. Skin is soft parts, hard is horn, tufts are hair. */
export interface Kit {
    looks: Looks
    life: Life
    frame: Frame
    head: HeadPlan
    b: Build
    painter: Painter
    skinner: Skinner
    rng: Rng
    skin: MeshBuffer
    hard: MeshBuffer
    tufts: MeshBuffer
    /** 1, or less for a crowd: scales segment counts and how many tufts there are. */
    detail: number
}

export const segments = (kit: Kit, full: number, least = 3): number =>
    Math.max(least, Math.round(full * (0.4 + 0.6 * kit.detail)))

export const holdAt = (kit: Kit, p: Vector3, cut = 0): Hold => kit.skinner.at(p.x, p.y, p.z, cut, newHold())

/** The point of the skin under a ray, with its normal. */
export function onSkin(kit: Kit, from: Vector3, dir: Vector3): { at: Vector3; normal: Vector3 } {
    const at = kit.b.clay.hit(from, dir, 5)
    return { at, normal: kit.b.clay.normal(at.x, at.y, at.z, new V3(), 0.02) }
}

/** A curve through points, sampled evenly in its parameter. */
export function curve(points: Vector3[], steps: number): Vector3[] {
    const out: Vector3[] = []
    const last = points.length - 1
    for (let i = 0; i <= steps; i++) {
        const t = (i / steps) * last
        const k = Math.min(last - 1, Math.floor(t))
        const f = t - k
        const p0 = points[Math.max(0, k - 1)]
        const p1 = points[k]
        const p2 = points[k + 1]
        const p3 = points[Math.min(last, k + 2)]
        const at = (axis: 'x' | 'y' | 'z'): number =>
            0.5 *
            (2 * p1[axis] +
                (p2[axis] - p0[axis]) * f +
                (2 * p0[axis] - 5 * p1[axis] + 4 * p2[axis] - p3[axis]) * f * f +
                (3 * p1[axis] - p0[axis] - 3 * p2[axis] + p3[axis]) * f * f * f)
        out.push(new V3(at('x'), at('y'), at('z')))
    }
    return out
}
