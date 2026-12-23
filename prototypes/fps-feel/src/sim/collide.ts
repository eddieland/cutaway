// Quake III style collision: convex brushes stored as plane sets, a box hull swept through them, rays as the
// zero-size case, and a static bounding volume hierarchy so a trace only looks at the brushes near its path.
//
// The sweep is CM_TraceThroughBrush: every brush plane is pushed out by the hull's extent along its normal, which turns
// "box against brush" into "segment against a fatter brush". The segment enters through the last plane it crosses
// inward and leaves through the first it crosses outward; it hits when it enters before it leaves.
//
// Three deliberate differences from the original, each for a reason:
// - A trace stops CLIP_EPSILON short of a surface (Quake's SURFACE_CLIP_EPSILON), and here the brush is fattened by
//   that margin on the way out as well as on the way in. A trace is then an exact segment test against one convex
//   set, so no trace that starts outside a brush can end inside one, not even by cutting a corner.
// - A start exactly flush with a surface (a spawn point at floor height) counts as outside, within SOLID_TOLERANCE.
// - A move that is parallel to a plane within float noise is not "approaching" it. Without this, walking on a slope
//   built from several brushes snags on the seams whenever rounding tips the hull one ulp toward the surface.
// - When several surfaces block a move at once (a hull resting against the margins of two of them), the one
//   reported is the one the hull is furthest outside of: the face it actually rests on, not whichever plane the
//   tree offered first, and never a bevel of the next brush along a wall the hull is sliding on.
//
// The pushed-out planes alone overestimate the fat brush near edges that are not axis aligned (the classic snag on a
// rotated corner), so buildCollision adds bevel planes: the six axial planes of the brush bounds, and one plane for
// each pairing of a brush edge with a box edge that separates them (q3map's AddBrushBevels). With those the fat brush
// is exactly the Minkowski sum of brush and box. Bevels live only in the CollisionWorld: Brush.planes never holds
// them, so brushPolygons and the renderer never see them, and rays skip them.

import type { Vec3 } from './math.ts'
import { v3 } from './math.ts'
import type { Brush, Trace } from './types.ts'

/** Distance a trace stops short of a surface: Quake's 1/32 unit clip epsilon, rounded up to a millimeter. */
const CLIP_EPSILON = 0.001
/** A start this far behind a plane still counts as in front of it, so a flush start is not a solid start. */
const SOLID_TOLERANCE = CLIP_EPSILON / 8
/** Closing less than this on a plane over a whole trace is float noise, not an approach. */
const PARALLEL_TOLERANCE = 1e-10
/** A start within this of the margin is resting on it: where the last trace stopped, give or take rounding. */
const RESTING_TOLERANCE = 1e-9
/** Node boxes grow by the hull plus this: a brush can stop a trace CLIP_EPSILON outside its own bounds. */
const BOUNDS_PAD = CLIP_EPSILON * 2
/** Planes closer than this (normal and distance) are the same plane. */
const SAME_PLANE = 1e-7
/** Half size of the quad a face polygon is cut from: larger than any level. */
const QUAD_HALF_M = 65536

export type CollisionWorld = {
    /** Number of brushes given to buildCollision. Trace.brush indexes that array. */
    brushCount: number
    /** nx, ny, nz, d per plane. Each brush owns a run: its face planes first, then its bevel planes. */
    planes: Float64Array
    /** Per brush: offset in `planes` of its first plane. */
    planeStart: Int32Array
    /** Per brush: end of its face planes. Rays stop here. */
    faceEnd: Int32Array
    /** Per brush: end of its bevel planes. Box hulls test the whole run. */
    planeEnd: Int32Array
    nodeCount: number
    /** minX, minY, minZ, maxX, maxY, maxZ per node. */
    nodeBox: Float64Array
    /** Two per node. A leaf stores ~brushIndex in its first slot. */
    nodeChild: Int32Array
    /** Axis the two children are ordered along, so a trace can visit the nearer one first. */
    nodeAxis: Uint8Array
    /** Traversal stack, sized for the tree. Traces are not reentrant. */
    stack: Int32Array
    /** Bounds of everything solid. */
    mins: Vec3
    maxs: Vec3
}

// ---- brush builders ----------------------------------------------------------------------------------------------

/** An axis-aligned box. */
export function boxBrush(
    minX: number,
    minY: number,
    minZ: number,
    maxX: number,
    maxY: number,
    maxZ: number,
    mat = 0,
    flags = 0,
): Brush {
    if (!(minX < maxX && minY < maxY && minZ < maxZ)) {
        throw new Error(`boxBrush: empty box (${minX}, ${minY}, ${minZ}) to (${maxX}, ${maxY}, ${maxZ})`)
    }
    return {
        planes: [1, 0, 0, maxX, -1, 0, 0, -minX, 0, 1, 0, maxY, 0, -1, 0, -minY, 0, 0, 1, maxZ, 0, 0, -1, -minZ],
        mins: v3(minX, minY, minZ),
        maxs: v3(maxX, maxY, maxZ),
        mat,
        flags,
    }
}

/**
 * An oriented box. The rotation is yaw about Y, then pitch about the turned X, then roll about the turned Z: the same
 * matrix as three's Euler(pitch, yaw, roll, 'YXZ'), and the same signs as viewDir (positive yaw turns left, positive
 * pitch tips the -Z end up).
 */
export function obbBrush(
    center: Vec3,
    half: Vec3,
    yaw: number,
    pitch: number,
    roll: number,
    mat = 0,
    flags = 0,
): Brush {
    if (!(half.x > 0 && half.y > 0 && half.z > 0)) {
        throw new Error(`obbBrush: empty box, half extents (${half.x}, ${half.y}, ${half.z})`)
    }
    const cy = Math.cos(yaw)
    const sy = Math.sin(yaw)
    const cx = Math.cos(pitch)
    const sx = Math.sin(pitch)
    const cz = Math.cos(roll)
    const sz = Math.sin(roll)
    const planes: number[] = []
    // The three columns of the rotation matrix are the box's own axes in world space.
    addSlab(planes, cy * cz + sy * sx * sz, cx * sz, -sy * cz + cy * sx * sz, center, half.x)
    addSlab(planes, -cy * sz + sy * sx * cz, cx * cz, sy * sz + cy * sx * cz, center, half.y)
    addSlab(planes, sy * cx, -sx, cy * cx, center, half.z)
    return finishBrush('obbBrush', planes, mat, flags)
}

/** A vertical prism over a convex footprint given as x, z pairs (either winding), from y0 up to y1. */
export function prismBrush(pointsXZ: number[], y0: number, y1: number, mat = 0, flags = 0): Brush {
    const count = pointsXZ.length >> 1
    if (count < 3 || (pointsXZ.length & 1) !== 0) throw new Error('prismBrush: needs at least three x, z pairs')
    if (!(y0 < y1)) throw new Error(`prismBrush: empty height ${y0} to ${y1}`)
    let centerX = 0
    let centerZ = 0
    for (let i = 0; i < count; i++) {
        centerX += pointsXZ[i * 2]
        centerZ += pointsXZ[i * 2 + 1]
    }
    centerX /= count
    centerZ /= count
    const planes: number[] = [0, 1, 0, y1, 0, -1, 0, -y0]
    for (let i = 0; i < count; i++) {
        const ax = pointsXZ[i * 2]
        const az = pointsXZ[i * 2 + 1]
        const j = (i + 1) % count
        const edgeX = pointsXZ[j * 2] - ax
        const edgeZ = pointsXZ[j * 2 + 1] - az
        if (edgeX * edgeX + edgeZ * edgeZ < 1e-18) continue
        // Facing away from the centroid makes the winding of the footprint irrelevant.
        let nx = edgeZ
        let nz = -edgeX
        if (nx * (ax - centerX) + nz * (az - centerZ) < 0) {
            nx = -nx
            nz = -nz
        }
        addPlane(planes, nx, 0, nz, ax, 0, az)
    }
    for (let p = 8; p < planes.length; p += 4) {
        for (let i = 0; i < count; i++) {
            if (planes[p] * pointsXZ[i * 2] + planes[p + 2] * pointsXZ[i * 2 + 1] - planes[p + 3] > 1e-6) {
                throw new Error('prismBrush: the footprint is not convex')
            }
        }
    }
    return finishBrush('prismBrush', planes, mat, flags)
}

/**
 * A ramp filling the lower half of a box. dir picks the high side: 0 rises toward +X, 1 toward -X, 2 toward +Z,
 * 3 toward -Z. The slope runs from minY at the low edge to maxY at the high edge.
 */
export function wedgeBrush(
    minX: number,
    minY: number,
    minZ: number,
    maxX: number,
    maxY: number,
    maxZ: number,
    dir: 0 | 1 | 2 | 3,
    mat = 0,
    flags = 0,
): Brush {
    if (!(minX < maxX && minY < maxY && minZ < maxZ)) {
        throw new Error(`wedgeBrush: empty box (${minX}, ${minY}, ${minZ}) to (${maxX}, ${maxY}, ${maxZ})`)
    }
    const rise = maxY - minY
    const planes: number[] = [0, -1, 0, -minY]
    if (dir === 0 || dir === 1) {
        const run = maxX - minX
        planes.push(0, 0, 1, maxZ, 0, 0, -1, -minZ)
        if (dir === 0) {
            planes.push(1, 0, 0, maxX)
            addPlane(planes, -rise, run, 0, minX, minY, minZ)
        } else {
            planes.push(-1, 0, 0, -minX)
            addPlane(planes, rise, run, 0, maxX, minY, minZ)
        }
    } else {
        const run = maxZ - minZ
        planes.push(1, 0, 0, maxX, -1, 0, 0, -minX)
        if (dir === 2) {
            planes.push(0, 0, 1, maxZ)
            addPlane(planes, 0, run, -rise, minX, minY, minZ)
        } else {
            planes.push(0, 0, -1, -minZ)
            addPlane(planes, 0, run, rise, minX, minY, maxZ)
        }
    }
    return finishBrush('wedgeBrush', planes, mat, flags)
}

/** Appends the plane with normal (nx, ny, nz) through point (px, py, pz), normalized, unless it is already there. */
function addPlane(planes: number[], nx: number, ny: number, nz: number, px: number, py: number, pz: number): void {
    // A turn of exactly 90 degrees leaves 6e-17 where a zero belongs. Snapping it keeps the brush axial, which
    // keeps its faces exact and saves it the bevel planes.
    if (Math.abs(nx) < 1e-12) nx = 0
    if (Math.abs(ny) < 1e-12) ny = 0
    if (Math.abs(nz) < 1e-12) nz = 0
    const inv = 1 / Math.sqrt(nx * nx + ny * ny + nz * nz)
    nx *= inv
    ny *= inv
    nz *= inv
    const d = nx * px + ny * py + nz * pz
    if (findPlane(planes, planes.length, nx, ny, nz, d) < 0) planes.push(nx, ny, nz, d)
}

/** Two opposite planes at distance half on either side of center along the axis (ax, ay, az). */
function addSlab(planes: number[], ax: number, ay: number, az: number, center: Vec3, half: number): void {
    addPlane(planes, ax, ay, az, center.x + ax * half, center.y + ay * half, center.z + az * half)
    addPlane(planes, -ax, -ay, -az, center.x - ax * half, center.y - ay * half, center.z - az * half)
}

function findPlane(planes: ArrayLike<number>, end: number, nx: number, ny: number, nz: number, d: number): number {
    for (let p = 0; p < end; p += 4) {
        if (
            planes[p] * nx + planes[p + 1] * ny + planes[p + 2] * nz > 1 - 1e-9 &&
            Math.abs(planes[p + 3] - d) < SAME_PLANE
        ) {
            return p
        }
    }
    return -1
}

function finishBrush(who: string, planes: number[], mat: number, flags: number): Brush {
    const brush: Brush = { planes, mins: v3(), maxs: v3(), mat, flags }
    const polys = brushPolygons(brush)
    if (polys.length < 4) throw new Error(`${who}: the planes enclose no volume`)
    polygonBounds(polys, brush.mins, brush.maxs)
    return brush
}

function polygonBounds(polys: Vec3[][], mins: Vec3, maxs: Vec3): void {
    mins.x = mins.y = mins.z = Infinity
    maxs.x = maxs.y = maxs.z = -Infinity
    for (const poly of polys) {
        for (const p of poly) {
            if (p.x < mins.x) mins.x = p.x
            if (p.y < mins.y) mins.y = p.y
            if (p.z < mins.z) mins.z = p.z
            if (p.x > maxs.x) maxs.x = p.x
            if (p.y > maxs.y) maxs.y = p.y
            if (p.z > maxs.z) maxs.z = p.z
        }
    }
}

// ---- face polygons -----------------------------------------------------------------------------------------------

/**
 * One convex polygon per face of the brush, counter-clockwise seen from outside. Each is a huge quad on the face's
 * plane cut down by every other plane. A plane that contributes no face (redundant or duplicated) yields nothing.
 */
export function brushPolygons(b: Brush): Vec3[][] {
    const planes = b.planes
    const end = planes.length - (planes.length % 4)
    const out: Vec3[][] = []
    for (let i = 0; i < end; i += 4) {
        const nx = planes[i]
        const ny = planes[i + 1]
        const nz = planes[i + 2]
        const d = planes[i + 3]
        if (findPlane(planes, i, nx, ny, nz, d) >= 0) continue
        let poly = planeQuad(nx, ny, nz, d)
        for (let j = 0; j < end && poly.length >= 3; j += 4) {
            if (j === i) continue
            const jd = planes[j + 3]
            // An identical later plane would keep the whole face: it must not cut it, only not repeat it.
            if (planes[j] * nx + planes[j + 1] * ny + planes[j + 2] * nz > 1 - 1e-9 && Math.abs(jd - d) < SAME_PLANE) {
                continue
            }
            poly = clipPolygon(poly, planes[j], planes[j + 1], planes[j + 2], jd)
        }
        const face = cleanPolygon(poly, nx, ny, nz)
        if (face.length >= 3) out.push(face)
    }
    return out
}

function planeQuad(nx: number, ny: number, nz: number, d: number): Vec3[] {
    // u is perpendicular to the normal and to the world axis the normal leans on least; v completes the frame with
    // u x v = n, so the corners below run counter-clockwise seen from the side the normal points to.
    const ax = Math.abs(nx)
    const ay = Math.abs(ny)
    const az = Math.abs(nz)
    let ux: number
    let uy: number
    let uz: number
    if (ax <= ay && ax <= az) {
        ux = 0
        uy = nz
        uz = -ny
    } else if (ay <= az) {
        ux = -nz
        uy = 0
        uz = nx
    } else {
        ux = ny
        uy = -nx
        uz = 0
    }
    const inv = QUAD_HALF_M / Math.sqrt(ux * ux + uy * uy + uz * uz)
    ux *= inv
    uy *= inv
    uz *= inv
    const vx = ny * uz - nz * uy
    const vy = nz * ux - nx * uz
    const vz = nx * uy - ny * ux
    const px = nx * d
    const py = ny * d
    const pz = nz * d
    return [
        v3(px - ux - vx, py - uy - vy, pz - uz - vz),
        v3(px + ux - vx, py + uy - vy, pz + uz - vz),
        v3(px + ux + vx, py + uy + vy, pz + uz + vz),
        v3(px - ux + vx, py - uy + vy, pz - uz + vz),
    ]
}

/** Keeps the part of the polygon behind the plane (n.p <= d). Vertices on the plane survive untouched. */
function clipPolygon(poly: Vec3[], nx: number, ny: number, nz: number, d: number): Vec3[] {
    const on = 1e-7
    const out: Vec3[] = []
    const count = poly.length
    for (let i = 0; i < count; i++) {
        const a = poly[i]
        const b = poly[(i + 1) % count]
        const da = nx * a.x + ny * a.y + nz * a.z - d
        const db = nx * b.x + ny * b.y + nz * b.z - d
        if (da <= on) out.push(a)
        if ((da < -on && db > on) || (da > on && db < -on)) {
            const t = da / (da - db)
            out.push(v3(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, a.z + (b.z - a.z) * t))
        }
    }
    return out
}

/** Copies the polygon, rounding away the noise of cutting a huge quad and dropping repeated corners. */
function cleanPolygon(poly: Vec3[], nx: number, ny: number, nz: number): Vec3[] {
    const out: Vec3[] = []
    for (const p of poly) {
        // To the nanometer: corners shared by several faces come out bit-identical, and bounds come out as the
        // numbers the level author typed.
        const x = Math.round(p.x * 1e9) / 1e9 + 0
        const y = Math.round(p.y * 1e9) / 1e9 + 0
        const z = Math.round(p.z * 1e9) / 1e9 + 0
        const last = out.length > 0 ? out[out.length - 1] : null
        if (last !== null && Math.abs(last.x - x) + Math.abs(last.y - y) + Math.abs(last.z - z) < 1e-7) continue
        out.push(v3(x, y, z))
    }
    while (out.length > 1) {
        const first = out[0]
        const last = out[out.length - 1]
        if (Math.abs(last.x - first.x) + Math.abs(last.y - first.y) + Math.abs(last.z - first.z) >= 1e-7) break
        out.pop()
    }
    if (out.length < 3) return []
    // Newell's sum: twice the area, signed along the normal. A sliver left by nearly coincident planes is not a face.
    let area = 0
    for (let i = 0; i < out.length; i++) {
        const a = out[i]
        const b = out[(i + 1) % out.length]
        area += nx * (a.y * b.z - a.z * b.y) + ny * (a.z * b.x - a.x * b.z) + nz * (a.x * b.y - a.y * b.x)
    }
    return area > 1e-10 ? out : []
}

// ---- building the collision world ---------------------------------------------------------------------------------

/**
 * Compiles brushes for tracing: planes packed flat with bevels appended, and a bounding volume hierarchy over the
 * brush bounds. The brushes are not changed, and a brush that encloses no volume is left out rather than made solid.
 */
export function buildCollision(brushes: Brush[]): CollisionWorld {
    const brushCount = brushes.length
    const packed: number[] = []
    const planeStart = new Int32Array(brushCount)
    const faceEnd = new Int32Array(brushCount)
    const planeEnd = new Int32Array(brushCount)
    const bounds = new Float64Array(brushCount * 6)
    const solid: number[] = []
    const own: number[] = []
    const mins = v3()
    const maxs = v3()

    for (let i = 0; i < brushCount; i++) {
        planeStart[i] = faceEnd[i] = planeEnd[i] = packed.length
        const src = brushes[i].planes
        own.length = 0
        let axial = true
        let valid = src.length >= 16
        for (let p = 0; p + 3 < src.length; p += 4) {
            let len = Math.sqrt(src[p] * src[p] + src[p + 1] * src[p + 1] + src[p + 2] * src[p + 2])
            if (!(len > 1e-9) || !Number.isFinite(src[p + 3])) {
                valid = false
                break
            }
            // Builders emit unit normals and those are kept bit for bit, so a trace normal can be matched against
            // Brush.planes with ===. Only a hand-made plane that is visibly not unit length is rescaled.
            if (Math.abs(len - 1) < 1e-9) len = 1
            const nx = src[p] / len
            const ny = src[p + 1] / len
            const nz = src[p + 2] / len
            if ((nx !== 0 ? 1 : 0) + (ny !== 0 ? 1 : 0) + (nz !== 0 ? 1 : 0) !== 1) axial = false
            own.push(nx, ny, nz, src[p + 3] / len)
        }
        if (!valid) continue
        const faces = own.length

        if (axial) {
            // An axial brush is its own bounds: read them straight off the planes, with no rounding at all.
            mins.x = mins.y = mins.z = -Infinity
            maxs.x = maxs.y = maxs.z = Infinity
            for (let p = 0; p < faces; p += 4) {
                const d = own[p + 3]
                if (own[p] > 0) maxs.x = Math.min(maxs.x, d)
                else if (own[p] < 0) mins.x = Math.max(mins.x, -d)
                else if (own[p + 1] > 0) maxs.y = Math.min(maxs.y, d)
                else if (own[p + 1] < 0) mins.y = Math.max(mins.y, -d)
                else if (own[p + 2] > 0) maxs.z = Math.min(maxs.z, d)
                else mins.z = Math.max(mins.z, -d)
            }
            const size = Math.min(maxs.x - mins.x, maxs.y - mins.y, maxs.z - mins.z)
            if (!(size > 0 && Number.isFinite(maxs.x - mins.x + (maxs.y - mins.y) + (maxs.z - mins.z)))) continue
        } else {
            const polys = brushPolygons(brushes[i])
            if (polys.length < 4) continue
            polygonBounds(polys, mins, maxs)
            addBevels(own, polys, mins, maxs)
        }

        for (let p = 0; p < own.length; p++) packed.push(own[p])
        faceEnd[i] = planeStart[i] + faces
        planeEnd[i] = packed.length
        bounds[i * 6] = mins.x
        bounds[i * 6 + 1] = mins.y
        bounds[i * 6 + 2] = mins.z
        bounds[i * 6 + 3] = maxs.x
        bounds[i * 6 + 4] = maxs.y
        bounds[i * 6 + 5] = maxs.z
        solid.push(i)
    }

    const nodeCount = solid.length > 0 ? solid.length * 2 - 1 : 0
    const nodeBox = new Float64Array(nodeCount * 6)
    const nodeChild = new Int32Array(nodeCount * 2)
    const nodeAxis = new Uint8Array(nodeCount)
    const depth = nodeCount > 0 ? buildTree(solid, bounds, nodeBox, nodeChild, nodeAxis) : 0
    return {
        brushCount,
        planes: Float64Array.from(packed),
        planeStart,
        faceEnd,
        planeEnd,
        nodeCount,
        nodeBox,
        nodeChild,
        nodeAxis,
        // The walk pops one node and pushes at most two, so it never holds more than one node per level plus one.
        stack: new Int32Array(depth + 4),
        mins: nodeCount > 0 ? v3(nodeBox[0], nodeBox[1], nodeBox[2]) : v3(),
        maxs: nodeCount > 0 ? v3(nodeBox[3], nodeBox[4], nodeBox[5]) : v3(),
    }
}

/**
 * Appends the planes that make "every plane pushed out by the hull" equal to the true Minkowski sum of the brush and
 * an axis-aligned box: the box's own six faces carried to the brush bounds, and a plane for each brush edge crossed
 * with each axis, kept when the whole brush lies behind it. All of them touch the brush without cutting it.
 */
function addBevels(planes: number[], polys: Vec3[][], mins: Vec3, maxs: Vec3): void {
    const tryAdd = (nx: number, ny: number, nz: number, d: number): void => {
        if (findPlane(planes, planes.length, nx, ny, nz, d) < 0) planes.push(nx, ny, nz, d)
    }
    tryAdd(1, 0, 0, maxs.x)
    tryAdd(-1, 0, 0, -mins.x)
    tryAdd(0, 1, 0, maxs.y)
    tryAdd(0, -1, 0, -mins.y)
    tryAdd(0, 0, 1, maxs.z)
    tryAdd(0, 0, -1, -mins.z)

    for (const poly of polys) {
        for (let i = 0; i < poly.length; i++) {
            const a = poly[i]
            const b = poly[(i + 1) % poly.length]
            let ex = b.x - a.x
            let ey = b.y - a.y
            let ez = b.z - a.z
            const edgeLen = Math.sqrt(ex * ex + ey * ey + ez * ez)
            if (edgeLen < 1e-6) continue
            ex /= edgeLen
            ey /= edgeLen
            ez /= edgeLen
            for (let axis = 0; axis < 3; axis++) {
                // edge x axis
                let nx = axis === 0 ? 0 : axis === 1 ? -ez : ey
                let ny = axis === 0 ? ez : axis === 1 ? 0 : -ex
                let nz = axis === 0 ? -ey : axis === 1 ? ex : 0
                const len = Math.sqrt(nx * nx + ny * ny + nz * nz)
                // An edge along the axis separates nothing new: the axial planes already cover it.
                if (len < 1e-4) continue
                nx /= len
                ny /= len
                nz /= len
                for (let side = 0; side < 2; side++) {
                    const d = nx * a.x + ny * a.y + nz * a.z
                    if (allBehind(polys, nx, ny, nz, d)) tryAdd(nx, ny, nz, d)
                    nx = -nx
                    ny = -ny
                    nz = -nz
                }
            }
        }
    }
}

function allBehind(polys: Vec3[][], nx: number, ny: number, nz: number, d: number): boolean {
    for (const poly of polys) {
        for (const p of poly) {
            if (nx * p.x + ny * p.y + nz * p.z - d > 1e-7) return false
        }
    }
    return true
}

/**
 * Builds the hierarchy top down by surface area heuristic, one brush per leaf, nodes in depth-first order so a walk
 * reads memory forward. Returns the depth of the tree.
 */
function buildTree(
    order: number[],
    bounds: Float64Array,
    nodeBox: Float64Array,
    nodeChild: Int32Array,
    nodeAxis: Uint8Array,
): number {
    let next = 0
    let maxDepth = 0
    const box = new Float64Array(6)
    const suffixArea = new Float64Array(order.length + 1)

    const grow = (brush: number): void => {
        const b = brush * 6
        for (let k = 0; k < 3; k++) {
            if (bounds[b + k] < box[k]) box[k] = bounds[b + k]
            if (bounds[b + 3 + k] > box[k + 3]) box[k + 3] = bounds[b + 3 + k]
        }
    }
    const reset = (): void => {
        box[0] = box[1] = box[2] = Infinity
        box[3] = box[4] = box[5] = -Infinity
    }
    const area = (): number => {
        const x = box[3] - box[0]
        const y = box[4] - box[1]
        const z = box[5] - box[2]
        return x * y + y * z + z * x
    }

    const build = (lo: number, hi: number, depth: number): number => {
        const node = next++
        if (depth > maxDepth) maxDepth = depth
        reset()
        for (let i = lo; i < hi; i++) grow(order[i])
        for (let k = 0; k < 6; k++) nodeBox[node * 6 + k] = box[k]
        if (hi - lo === 1) {
            nodeChild[node * 2] = ~order[lo]
            nodeChild[node * 2 + 1] = -1
            return node
        }

        let bestCost = Infinity
        let bestAxis = 0
        let bestSplit = lo + 1
        let bestOrder: number[] = []
        for (let axis = 0; axis < 3; axis++) {
            // Ties broken by index: the tree, and so the order brushes are tested in, is the same on every machine.
            const sorted = order.slice(lo, hi).sort((p, q) => {
                const centerP = bounds[p * 6 + axis] + bounds[p * 6 + 3 + axis]
                const centerQ = bounds[q * 6 + axis] + bounds[q * 6 + 3 + axis]
                return centerP - centerQ || p - q
            })
            const count = sorted.length
            reset()
            for (let i = count - 1; i > 0; i--) {
                grow(sorted[i])
                suffixArea[i] = area()
            }
            reset()
            for (let i = 1; i < count; i++) {
                grow(sorted[i - 1])
                const cost = area() * i + suffixArea[i] * (count - i)
                if (cost < bestCost) {
                    bestCost = cost
                    bestAxis = axis
                    bestSplit = lo + i
                    bestOrder = sorted
                }
            }
        }
        for (let i = lo; i < hi; i++) order[i] = bestOrder[i - lo]
        nodeAxis[node] = bestAxis
        nodeChild[node * 2] = build(lo, bestSplit, depth + 1)
        nodeChild[node * 2 + 1] = build(bestSplit, hi, depth + 1)
        return node
    }

    build(0, order.length, 0)
    return maxDepth
}

// ---- tracing -----------------------------------------------------------------------------------------------------

export function makeTrace(): Trace {
    return { fraction: 1, endpos: v3(), normal: v3(), startSolid: false, allSolid: false, brush: -1 }
}

/**
 * Sweeps the box [mins, maxs] (relative to the moving point, so a hull standing on its feet has mins.y = 0) from
 * start toward end and reports how far it gets. endpos stops CLIP_EPSILON short of whatever it hit, so the next
 * trace starts in the clear. startSolid means the start overlaps a brush; such a brush does not block the trace, so
 * a stuck hull can still leave. allSolid means the whole move stays inside one brush: fraction is 0 and out.brush
 * names it. Nothing is allocated, and start or end may be out.endpos itself.
 */
export function traceBox(col: CollisionWorld, out: Trace, start: Vec3, end: Vec3, mins: Vec3, maxs: Vec3): Trace {
    return sweep(col, out, start, end, mins, maxs, false)
}

/** A zero-size trace: line of sight, hitscan, probes. The normal is always that of a real face, never of a bevel. */
export function traceRay(col: CollisionWorld, out: Trace, start: Vec3, end: Vec3): Trace {
    return sweep(col, out, start, end, NO_EXTENT, NO_EXTENT, true)
}

const NO_EXTENT: Vec3 = v3(0, 0, 0)

// Takes the hull as the caller's two vectors, not as six numbers: a number handed to a function the optimizer did
// not inline is boxed on the heap, and that would be garbage on every trace.
function sweep(col: CollisionWorld, out: Trace, start: Vec3, end: Vec3, mins: Vec3, maxs: Vec3, ray: boolean): Trace {
    // Everything below works on the hull's center, which turns an off-center box into a symmetric one.
    const halfX = (maxs.x - mins.x) * 0.5
    const halfY = (maxs.y - mins.y) * 0.5
    const halfZ = (maxs.z - mins.z) * 0.5
    const offX = (mins.x + maxs.x) * 0.5
    const offY = (mins.y + maxs.y) * 0.5
    const offZ = (mins.z + maxs.z) * 0.5
    const sx = start.x + offX
    const sy = start.y + offY
    const sz = start.z + offZ
    const ex = end.x + offX
    const ey = end.y + offY
    const ez = end.z + offZ
    const dx = ex - sx
    const dy = ey - sy
    const dz = ez - sz

    let fraction = 1
    let hitPlane = -1
    let hitBrush = -1
    let hitDist = 0
    let startSolid = false
    let allSolid = false

    if (col.nodeCount > 0) {
        const planes = col.planes
        const planeStart = col.planeStart
        const planeEnd = ray ? col.faceEnd : col.planeEnd
        const nodeBox = col.nodeBox
        const nodeChild = col.nodeChild
        const nodeAxis = col.nodeAxis
        const stack = col.stack
        // A zero component gets an infinite inverse, and the slab test below is written so that infinities and the
        // NaN of 0 * Infinity (a start exactly on a slab face) can only ever fail to reject. Always +Infinity: a
        // denormal negative step would overflow to -Infinity, which the NaN case does not survive.
        // Written as 1 / (0 or d), not as (Infinity or 1 / d): V8 boxes the second form on the heap every trace.
        const invX = 1 / (dx > -1e-300 && dx < 1e-300 ? 0 : dx)
        const invY = 1 / (dy > -1e-300 && dy < 1e-300 ? 0 : dy)
        const invZ = 1 / (dz > -1e-300 && dz < 1e-300 ? 0 : dz)
        const padX = halfX + BOUNDS_PAD
        const padY = halfY + BOUNDS_PAD
        const padZ = halfZ + BOUNDS_PAD

        let top = 0
        stack[top++] = 0
        while (top > 0) {
            const node = stack[--top]

            // Exact slab test: the part of the segment not yet blocked, against the node box grown by the hull.
            const b = node * 6
            let tNear = 0
            let tFar = fraction
            let t0 = (nodeBox[b] - padX - sx) * invX
            let t1 = (nodeBox[b + 3] + padX - sx) * invX
            if (t0 > t1) {
                const t = t0
                t0 = t1
                t1 = t
            }
            if (t0 > tNear) tNear = t0
            if (t1 < tFar) tFar = t1
            t0 = (nodeBox[b + 1] - padY - sy) * invY
            t1 = (nodeBox[b + 4] + padY - sy) * invY
            if (t0 > t1) {
                const t = t0
                t0 = t1
                t1 = t
            }
            if (t0 > tNear) tNear = t0
            if (t1 < tFar) tFar = t1
            t0 = (nodeBox[b + 2] - padZ - sz) * invZ
            t1 = (nodeBox[b + 5] + padZ - sz) * invZ
            if (t0 > t1) {
                const t = t0
                t0 = t1
                t1 = t
            }
            if (t0 > tNear) tNear = t0
            if (t1 < tFar) tFar = t1
            // Strictly greater: once something blocks at 0, brushes around the start are still visited, because one
            // of them may contain it and startSolid has to say so.
            if (tNear > tFar) continue

            const first = nodeChild[node * 2]
            if (first >= 0) {
                // Push the far child first so the near one is popped next: an early hit shortens the segment and
                // the far side is then rejected by its box alone.
                const axis = nodeAxis[node]
                if ((axis === 0 ? dx : axis === 1 ? dy : dz) >= 0) {
                    stack[top++] = nodeChild[node * 2 + 1]
                    stack[top++] = first
                } else {
                    stack[top++] = first
                    stack[top++] = nodeChild[node * 2 + 1]
                }
                continue
            }

            const brush = ~first
            let enter = -1
            let leave = 1
            let enterPlane = -1
            let enterDist = 0
            let startOut = false
            let endOut = false
            let apart = false
            for (let p = planeStart[brush], pe = planeEnd[brush]; p < pe; p += 4) {
                const nx = planes[p]
                const ny = planes[p + 1]
                const nz = planes[p + 2]
                // The plane, pushed out by how far the hull reaches along its normal.
                const dist = planes[p + 3] + Math.abs(nx) * halfX + Math.abs(ny) * halfY + Math.abs(nz) * halfZ
                const d1 = nx * sx + ny * sy + nz * sz - dist
                const d2 = nx * ex + ny * ey + nz * ez - dist
                if (d2 > -SOLID_TOLERANCE) endOut = true
                if (d1 > -SOLID_TOLERANCE) {
                    startOut = true
                    // In front of this plane the whole way, or not closing on it: the brush cannot be touched.
                    if (d2 >= CLIP_EPSILON || d2 >= d1 - PARALLEL_TOLERANCE) {
                        apart = true
                        break
                    }
                    // A start already inside the margin (a previous trace stopped here) is blocked at once. Of
                    // several planes that block at once, the contact is the one the start is furthest outside of.
                    const f = d1 > CLIP_EPSILON + RESTING_TOLERANCE ? (d1 - CLIP_EPSILON) / (d1 - d2) : 0
                    if (f > enter || (f === enter && d1 > enterDist)) {
                        enter = f
                        enterPlane = p
                        enterDist = d1
                    }
                } else if (d2 > CLIP_EPSILON) {
                    const f = (d1 - CLIP_EPSILON) / (d1 - d2)
                    if (f < leave) leave = f
                }
            }
            if (apart) continue
            if (!startOut) {
                startSolid = true
                if (!endOut) {
                    allSolid = true
                    fraction = 0
                    hitPlane = -1
                    hitBrush = brush
                    break
                }
                continue
            }
            if (enter < leave && (enter < fraction || (enter === fraction && enterDist > hitDist))) {
                fraction = enter
                hitPlane = enterPlane
                hitBrush = brush
                hitDist = enterDist
            }
        }
    }

    out.fraction = fraction
    out.startSolid = startSolid
    out.allSolid = allSolid
    out.brush = hitBrush
    const endpos = out.endpos
    if (fraction >= 1) {
        endpos.x = end.x
        endpos.y = end.y
        endpos.z = end.z
    } else {
        const x = start.x
        const y = start.y
        const z = start.z
        endpos.x = x + (end.x - x) * fraction
        endpos.y = y + (end.y - y) * fraction
        endpos.z = z + (end.z - z) * fraction
    }
    const normal = out.normal
    if (hitPlane >= 0) {
        const planes = col.planes
        normal.x = planes[hitPlane]
        normal.y = planes[hitPlane + 1]
        normal.z = planes[hitPlane + 2]
    } else {
        normal.x = 0
        normal.y = 0
        normal.z = 0
    }
    return out
}
