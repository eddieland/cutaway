// Sweeping an axis-aligned box, or a ray, against convex solids.
//
// The geometry. A box touches a solid exactly when the center of the box lies in the Minkowski sum of the solid and
// the box centered on the origin. So the box can be shrunk to its center if every solid is grown by the box, and the
// sweep of a box becomes a line segment against a convex shape. A ray is the same thing with a box of size zero.
//
// Growing. Each plane of the solid moves out by the farthest the box reaches along the normal: its support,
// |nx| hx + |ny| hy + |nz| hz for half sizes h. That gives the true sum only if the plane list holds every direction
// in which the sum has a face. In three dimensions those are the faces of the solid, the faces of the box, and the
// sides swept out where an edge of one slides along an edge of the other, whose normals are perpendicular to both
// edges. With the solid's own faces alone the grown shape has long spikes at its corners, and a box would stop in the
// air in front of them. appendEdgePlanes adds the missing directions once, when the world is built. They touch the
// solid without cutting it, so they are redundant until the solid grows, and a ray leaves them out.
//
// Clipping. Along the segment the distance to a plane changes linearly, so the part of the segment behind one plane
// is a half-line, and the part inside the convex shape is what all the half-lines have in common: one interval. It
// opens at the last plane the segment comes in through (entry) and closes at the first it leaves through (exit). If
// it closes before it opens, the segment misses.
//
// The margin. A move stops 1 mm in front of the surface, so rounding never puts the next start inside. The interval
// is therefore measured on the grown solid with all its planes another 1 mm out: the stopping shape.
//
// Deliberate tolerances, all of them part of how movement feels:
// - A start less than 1/8 mm behind a surface still counts as outside. Rounding, or two solids that do not quite
//   line up, must not make a resting box count as stuck.
// - A start that really overlaps a solid is not blocked by it, so whatever is stuck can always leave.
// - A start outside a solid is only blocked if it gets closer to every plane it is in front of. This frees moves
//   along and away from a surface even when the start is already inside the margin.
// - A start already at the margin of a plane it approaches is stopped at exactly 0, not after a rounding error.

import type { CollisionWorld } from './collide.ts'
import type { Vec3 } from './math.ts'
import type { Trace } from './types.ts'

/** How far in front of a surface a move stops, in meters. */
const STOP_MARGIN = 0.001
/** A start this far behind every plane overlaps the solid. */
const OVERLAP_DEPTH = STOP_MARGIN / 8
/** A move that gains no more than this on a plane counts as parallel to it: far above rounding, far below motion. */
const PARALLEL_GAIN = 1e-10
/** Starts up to here are at the stopping distance already. The extra nanometer absorbs the rounding of a stop. */
const AT_MARGIN = STOP_MARGIN + 1e-9
/**
 * Extra room around node boxes. More than the margin, so a box always stops well inside the node box of its solid.
 * Only a ray can meet a stopping shape farther out: at an acute corner of a solid, which has no axis planes to blunt
 * it for a ray, the shape comes to a point some millimeters away. A ray that crosses only that point is let through.
 */
const NODE_SLACK = 0.002
/** Motion smaller than this along an axis is treated as none, because its reciprocal could overflow. */
const TINY_MOTION = 1e-300

/** How far a corner may stand in front of an edge plane, and how close two offsets are to be the same plane. */
const PLANE_TOLERANCE = 1e-7
/** Normals with a larger dot product are the same direction. */
const SAME_DIRECTION = 1 - 1e-9
/** Shorter edges have no reliable direction: corners are rounded to a nanometer. */
const MIN_EDGE = 1e-6
/** Sine of the angle below which an edge runs along an axis, so that their cross product means nothing. */
const MIN_SINE = 1e-4

const POINT: Vec3 = { x: 0, y: 0, z: 0 }

/** Appends a plane unless the list already holds it. Adding 0 turns -0 into +0: normals are compared exactly. */
function addPlane(planes: number[], nx: number, ny: number, nz: number, d: number): void {
    for (let p = 0; p < planes.length; p += 4) {
        const dot = planes[p] * nx + planes[p + 1] * ny + planes[p + 2] * nz
        if (dot > SAME_DIRECTION && Math.abs(planes[p + 3] - d) <= PLANE_TOLERANCE) return
    }
    planes.push(nx + 0, ny + 0, nz + 0, d + 0)
}

/** Adds the plane with this unit normal through a corner if the whole solid is behind it. */
function addIfTouching(planes: number[], polys: Vec3[][], nx: number, ny: number, nz: number, corner: Vec3): void {
    const d = nx * corner.x + ny * corner.y + nz * corner.z
    for (const poly of polys) {
        for (const v of poly) {
            if (nx * v.x + ny * v.y + nz * v.z > d + PLANE_TOLERANCE) return
        }
    }
    addPlane(planes, nx, ny, nz, d)
}

/**
 * Completes a solid's planes for sweeping boxes of any size: the directions of the box faces, then those
 * perpendicular to an edge of the solid and an edge of the box. `planes` holds the faces and is appended to.
 */
export function appendEdgePlanes(planes: number[], polys: Vec3[][], mins: Vec3, maxs: Vec3): void {
    // First, so that these exact normals win over nearly equal ones computed from edges below.
    addPlane(planes, 1, 0, 0, maxs.x)
    addPlane(planes, -1, 0, 0, -mins.x)
    addPlane(planes, 0, 1, 0, maxs.y)
    addPlane(planes, 0, -1, 0, -mins.y)
    addPlane(planes, 0, 0, 1, maxs.z)
    addPlane(planes, 0, 0, -1, -mins.z)

    for (const poly of polys) {
        for (let i = 0; i < poly.length; i++) {
            const a = poly[i]
            const b = poly[i + 1 < poly.length ? i + 1 : 0]
            const length = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z)
            if (length < MIN_EDGE) continue
            const ux = (b.x - a.x) / length
            const uy = (b.y - a.y) / length
            const uz = (b.z - a.z) / length
            // The edge direction crossed with x, y and z. The length of each product is the sine of the angle.
            const crosses = [0, uz, -uy, -uz, 0, ux, uy, -ux, 0]
            for (let k = 0; k < 9; k += 3) {
                const sine = Math.hypot(crosses[k], crosses[k + 1], crosses[k + 2])
                if (sine < MIN_SINE) continue
                const nx = crosses[k] / sine
                const ny = crosses[k + 1] / sine
                const nz = crosses[k + 2] / sine
                addIfTouching(planes, polys, nx, ny, nz, a)
                addIfTouching(planes, polys, -nx, -ny, -nz, a)
            }
        }
    }
}

export function makeTrace(): Trace {
    return {
        fraction: 1,
        endpos: { x: 0, y: 0, z: 0 },
        normal: { x: 0, y: 0, z: 0 },
        startSolid: false,
        allSolid: false,
        brush: -1,
    }
}

/** Sweeps the box mins..maxs, given relative to the moving point, from start to end. Returns out. */
export function traceBox(col: CollisionWorld, out: Trace, start: Vec3, end: Vec3, mins: Vec3, maxs: Vec3): Trace {
    return sweep(col, out, start, end, mins, maxs, col.planeEnd)
}

/** Sweeps a point from start to end against the real faces only. Returns out. */
export function traceRay(col: CollisionWorld, out: Trace, start: Vec3, end: Vec3): Trace {
    return sweep(col, out, start, end, POINT, POINT, col.faceEnd)
}

/**
 * The sweep behind both. `runEnd` says where each solid's planes stop.
 *
 * It is one long function because V8 puts a number on the heap when it is passed to a function that is not inlined,
 * and a sweep must not leave garbage. Every input is read before anything is written: start or end may be out.endpos.
 */
function sweep(
    col: CollisionWorld,
    out: Trace,
    start: Vec3,
    end: Vec3,
    mins: Vec3,
    maxs: Vec3,
    runEnd: Int32Array,
): Trace {
    const { planes, planeStart, nodeBox, nodeChild, nodeAxis, stack } = col
    const startX = start.x
    const startY = start.y
    const startZ = start.z
    const endX = end.x
    const endY = end.y
    const endZ = end.z
    const moveX = endX - startX
    const moveY = endY - startY
    const moveZ = endZ - startZ

    // The segment of the box center (from s to e), and the half sizes the solids grow by.
    const centerX = (mins.x + maxs.x) * 0.5
    const centerY = (mins.y + maxs.y) * 0.5
    const centerZ = (mins.z + maxs.z) * 0.5
    const halfX = (maxs.x - mins.x) * 0.5
    const halfY = (maxs.y - mins.y) * 0.5
    const halfZ = (maxs.z - mins.z) * 0.5
    const sx = startX + centerX
    const sy = startY + centerY
    const sz = startZ + centerZ
    const ex = endX + centerX
    const ey = endY + centerY
    const ez = endZ + centerZ

    // Node boxes are clipped the same way, two parallel planes per axis. The direction of motion says which of the
    // two is met first (an offset of 0 for the lower side, 3 for the upper), so nothing has to be compared per node.
    // Growing the box by g is the same as moving the point by g the other way, which is done once here.
    // An axis without motion gets a huge finite reciprocal: a point between the planes then has them far behind and
    // far ahead, a point outside never arrives, and a point exactly on one gives 0 where infinity would give NaN.
    const backX = moveX < 0
    const backY = moveY < 0
    const backZ = moveZ < 0
    const rateX = Math.abs(moveX) > TINY_MOTION ? 1 / moveX : backX ? -1e300 : 1e300
    const rateY = Math.abs(moveY) > TINY_MOTION ? 1 / moveY : backY ? -1e300 : 1e300
    const rateZ = Math.abs(moveZ) > TINY_MOTION ? 1 / moveZ : backZ ? -1e300 : 1e300
    const growX = backX ? -halfX - NODE_SLACK : halfX + NODE_SLACK
    const growY = backY ? -halfY - NODE_SLACK : halfY + NODE_SLACK
    const growZ = backZ ? -halfZ - NODE_SLACK : halfZ + NODE_SLACK
    const inX = sx + growX
    const inY = sy + growY
    const inZ = sz + growZ
    const outX = sx - growX
    const outY = sy - growY
    const outZ = sz - growZ
    const nearX = backX ? 3 : 0
    const nearY = backY ? 4 : 1
    const nearZ = backZ ? 5 : 2
    const farX = 3 - nearX
    const farY = 5 - nearY
    const farZ = 7 - nearZ
    const backward = (backX ? 1 : 0) | (backY ? 2 : 0) | (backZ ? 4 : 0)

    // The best contact so far: how far along, how far in front of its plane the start is, which plane and solid.
    let best = 1
    let bestDistance = 0
    let bestPlane = -1
    let bestBrush = -1
    let startSolid = false
    let insideBrush = -1

    let waiting = 0
    let node = col.nodeCount > 0 ? 0 : -1
    while (node >= 0) {
        const box = node * 6
        const opens = Math.max(
            0,
            (nodeBox[box + nearX] - inX) * rateX,
            (nodeBox[box + nearY] - inY) * rateY,
            (nodeBox[box + nearZ] - inZ) * rateZ,
        )
        const closes = Math.min(
            (nodeBox[box + farX] - outX) * rateX,
            (nodeBox[box + farY] - outY) * rateY,
            (nodeBox[box + farZ] - outZ) * rateZ,
        )
        // Skip what the segment misses and what opens strictly after the best contact. An equal one can still win the
        // tie, and a box that holds the start opens at 0, so no overlap at the start is ever overlooked.
        if (opens <= closes && opens <= best) {
            const child = nodeChild[node * 2]
            if (child >= 0) {
                // The half that comes first along the motion first: its contacts rule out much of the other.
                const swap = (backward >> nodeAxis[node]) & 1
                stack[waiting++] = nodeChild[node * 2 + 1 - swap]
                node = nodeChild[node * 2 + swap]
                continue
            }

            const brush = ~child
            const last = runEnd[brush]
            let startInside = true
            let endInside = true
            let entry = -1
            let entryDistance = 0
            let entryPlane = -1
            let exit = 1
            for (let p = planeStart[brush]; p < last; p += 4) {
                const nx = planes[p]
                const ny = planes[p + 1]
                const nz = planes[p + 2]
                const d = planes[p + 3] + Math.abs(nx) * halfX + Math.abs(ny) * halfY + Math.abs(nz) * halfZ
                const from = nx * sx + ny * sy + nz * sz - d
                const to = nx * ex + ny * ey + nz * ez - d
                if (to > -OVERLAP_DEPTH) endInside = false
                if (from > -OVERLAP_DEPTH) {
                    startInside = false
                    const gain = from - to
                    if (gain <= PARALLEL_GAIN || to >= STOP_MARGIN) {
                        entryPlane = -1
                        break
                    }
                    const t = from <= AT_MARGIN ? 0 : (from - STOP_MARGIN) / gain
                    // Among planes reached together, the one the start is farthest in front of is the one that really
                    // separates it from the solid. For a box resting in several margins that is its support.
                    if (t > entry || (t === entry && from > entryDistance)) {
                        entry = t
                        entryDistance = from
                        entryPlane = p
                    }
                } else if (to > STOP_MARGIN) {
                    const t = (from - STOP_MARGIN) / (from - to)
                    if (t < exit) exit = t
                }
                // Entry only grows and exit only shrinks, so a miss or a later contact is final. Entry is still -1
                // while no plane has the start in front of it, so this cannot hide an overlap.
                if (entry >= exit || entry > best) {
                    entryPlane = -1
                    break
                }
            }

            if (startInside) {
                startSolid = true
                if (endInside) {
                    insideBrush = brush
                    break
                }
            } else if (entryPlane >= 0 && (entry < best || entryDistance > bestDistance)) {
                best = entry
                bestDistance = entryDistance
                bestPlane = entryPlane
                bestBrush = brush
            }
        }
        node = waiting > 0 ? stack[--waiting] : -1
    }

    const endpos = out.endpos
    const normal = out.normal
    out.startSolid = startSolid
    out.allSolid = insideBrush >= 0
    if (insideBrush >= 0 || bestPlane < 0) {
        const held = insideBrush >= 0
        out.fraction = held ? 0 : 1
        out.brush = insideBrush
        endpos.x = held ? startX : endX
        endpos.y = held ? startY : endY
        endpos.z = held ? startZ : endZ
        normal.x = 0
        normal.y = 0
        normal.z = 0
        return out
    }
    out.fraction = best
    out.brush = bestBrush
    endpos.x = startX + best * moveX
    endpos.y = startY + best * moveY
    endpos.z = startZ + best * moveZ
    normal.x = planes[bestPlane]
    normal.y = planes[bestPlane + 1]
    normal.z = planes[bestPlane + 2]
    return out
}
