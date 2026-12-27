import { dot, flatLength } from './math.ts'
import type { Vec3 } from './math.ts'

/** A half-space: the solid side is where `n . p <= d`. */
export interface Plane {
    n: Vec3
    d: number
    /** `seam` is a face between two joined ramp pieces: inside the ramp, and never meant to be touched. */
    kind: 'face' | 'seam'
}

/** A convex solid. */
export interface Brush {
    name: string
    kind: 'ramp' | 'platform'
    planes: Plane[]
    min: Vec3
    max: Vec3
}

export interface Hull {
    radius: number
    height: number
}

export interface Hit {
    /** How much of the move was made, 0 to 1. */
    fraction: number
    plane: Plane | null
    brush: Brush | null
    /** The move began inside something solid. */
    stuck: boolean
}

/** How far short of a surface a move stops, so that rounding never starts the next one inside it. */
const SKIN = 1 / 32
/** Closing in by less than this in a step is sliding along: the last bit of a sum must not read as a hit. */
const PARALLEL = 1e-6

/**
 * How far a plane moves out so that the player can be treated as a point at the middle of their feet. The hull is an
 * upright cylinder: the engines use a box that never turns, which makes the same ramp sit differently under you by
 * compass direction, and that is a fault nobody asked for.
 */
export const reach = ({ n, kind }: Plane, hull: Hull): number =>
    // Two pieces of a ramp meet exactly at their seam: were it to move out, they would overlap and catch the player.
    kind === 'seam' ? 0 : hull.radius * flatLength(n.x, n.z) + (n.y < 0 ? -n.y * hull.height : 0)

const outsideBounds = (from: Vec3, to: Vec3, brush: Brush, hull: Hull): boolean => {
    const r = hull.radius + 2
    return (
        Math.max(from.x, to.x) < brush.min.x - r ||
        Math.min(from.x, to.x) > brush.max.x + r ||
        Math.max(from.z, to.z) < brush.min.z - r ||
        Math.min(from.z, to.z) > brush.max.z + r ||
        Math.max(from.y, to.y) + hull.height < brush.min.y - 2 ||
        // The hull's round foot rides above a ridge, by its radius times the slope.
        Math.min(from.y, to.y) > brush.max.y + r * 3
    )
}

/** Sweep the hull in a straight line and report the first solid it meets. */
export const sweep = (brushes: readonly Brush[], from: Vec3, to: Vec3, hull: Hull, out: Hit): void => {
    out.fraction = 1
    out.plane = null
    out.brush = null
    out.stuck = false
    for (const brush of brushes) {
        if (outsideBounds(from, to, brush, hull)) {
            continue
        }
        let enter = -1
        let leave = 1
        let entered: Plane | null = null
        let startsOutside = false
        let missed = false
        for (const plane of brush.planes) {
            const limit = plane.d + reach(plane, hull)
            const before = dot(plane.n, from) - limit
            const after = dot(plane.n, to) - limit
            if (before > 0) {
                startsOutside = true
            }
            if (before > 0 && (after >= SKIN || after >= before - PARALLEL)) {
                missed = true
                break
            }
            if (before <= 0 && after <= 0) {
                continue
            }
            if (before > after) {
                const at = Math.max(0, (before - SKIN) / (before - after))
                if (at > enter) {
                    enter = at
                    entered = plane
                }
            } else {
                leave = Math.min(leave, (before + SKIN) / (before - after))
            }
        }
        if (missed) {
            continue
        }
        if (!startsOutside) {
            out.stuck = true
            out.brush = brush
            continue
        }
        if (entered !== null && enter < leave && enter < out.fraction) {
            out.fraction = enter
            out.plane = entered
            out.brush = brush
        }
    }
}

/** The way out of a brush the hull has sunk a hair into: its shallowest plane, and how deep. */
export const shallowest = (brush: Brush, at: Vec3, hull: Hull): { plane: Plane | null; depth: number } => {
    let depth = Infinity
    let best: Plane | null = null
    for (const plane of brush.planes) {
        const inside = plane.d + reach(plane, hull) - dot(plane.n, at)
        if (plane.kind === 'face' && inside < depth) {
            depth = inside
            best = plane
        }
    }
    return { plane: best, depth }
}
