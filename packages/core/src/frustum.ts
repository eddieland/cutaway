/**
 * Frustum planes and the two bounding-volume tests against them. E2.2 The Frozen Frustum is
 * the exhibit that teaches these; they moved here when E6.6 Doorways needed them too.
 *
 * A plane is four numbers (a, b, c, d). A point p is in front of it when
 * a·x + b·y + c·z + d > 0. A frustum is six of them, 24 numbers, in the order left, right,
 * bottom, top, near, far, all facing inward.
 */
export const PLANE_STRIDE = 4
export const PLANE_COUNT = 6
/** Where each plane starts in the array of 24 numbers. */
export const PLANE_LEFT = 0
export const PLANE_RIGHT = 4
export const PLANE_BOTTOM = 8
export const PLANE_TOP = 12
export const PLANE_NEAR = 16
export const PLANE_FAR = 20

/**
 * Get the six planes straight out of the view-projection matrix.
 *
 * The matrix `m` takes a world position to clip space: (x, y, z, w). The GPU keeps a point
 * when -w <= x <= w, -w <= y <= w, and z is in the depth range. Each of those inequalities
 * is linear in the world position, so each one *is* a plane, and its coefficients are just
 * sums and differences of the matrix's rows. (This is the Gribb-Hartmann method.)
 *
 * `m` is column-major, as three stores it: row r, column c is m[c * 4 + r].
 *
 * Depth is the one place the graphics API leaks in. WebGPU keeps 0 <= z <= w; WebGL keeps
 * -w <= z <= w. Only the near plane differs.
 *
 * Each plane is scaled so (a, b, c) has length 1. Then a·x + b·y + c·z + d is a distance in
 * world units, which is what lets us compare it against a sphere's radius.
 */
export function extractPlanes(m: ArrayLike<number>, clipZeroToOne: boolean, out: Float32Array): Float32Array {
    for (let axis = 0; axis < 4; axis++) {
        // Rows 0 to 3 of this column: the x, y, z and w of clip space.
        const x = m[axis * 4] ?? 0
        const y = m[axis * 4 + 1] ?? 0
        const z = m[axis * 4 + 2] ?? 0
        const w = m[axis * 4 + 3] ?? 0
        // x >= -w, x <= w, y >= -w, y <= w, the near rule for this API, and z <= w.
        out[PLANE_LEFT + axis] = w + x
        out[PLANE_RIGHT + axis] = w - x
        out[PLANE_BOTTOM + axis] = w + y
        out[PLANE_TOP + axis] = w - y
        out[PLANE_NEAR + axis] = clipZeroToOne ? z : w + z
        out[PLANE_FAR + axis] = w - z
    }
    return normalizePlanes(out)
}

/** Scale each plane so its normal has length 1, which turns its value at a point into a distance. */
export function normalizePlanes(planes: Float32Array): Float32Array {
    for (let p = 0; p < PLANE_COUNT * PLANE_STRIDE; p += PLANE_STRIDE) {
        const length = Math.hypot(planes[p] ?? 0, planes[p + 1] ?? 0, planes[p + 2] ?? 0)
        planes[p] = (planes[p] ?? 0) / length
        planes[p + 1] = (planes[p + 1] ?? 0) / length
        planes[p + 2] = (planes[p + 2] ?? 0) / length
        planes[p + 3] = (planes[p + 3] ?? 0) / length
    }
    return planes
}

/**
 * Sphere against the frustum.
 *
 * The signed distance from the center to a plane is one dot product. If the center is more
 * than one radius behind any plane, the whole sphere is behind it: rejected.
 *
 * This test is *conservative*: it never rejects something visible, but it sometimes keeps
 * something that is not. A sphere near a corner of the frustum can be in front of all six
 * planes and still outside. That is the right way round: a false "visible" costs a little
 * GPU time, a false "hidden" would be a hole in the picture.
 */
export function sphereInFrustum(planes: Float32Array, x: number, y: number, z: number, radius: number): boolean {
    for (let p = 0; p < PLANE_COUNT * PLANE_STRIDE; p += PLANE_STRIDE) {
        const distance =
            (planes[p] ?? 0) * x + (planes[p + 1] ?? 0) * y + (planes[p + 2] ?? 0) * z + (planes[p + 3] ?? 0)
        if (distance < -radius) {
            return false
        }
    }
    return true
}

/**
 * Axis-aligned box against the frustum.
 *
 * Same idea, but the "radius" depends on the plane: it is how far the box reaches toward
 * that plane, which is its half size projected onto the plane's normal. A box hugs a
 * building far more tightly than a sphere does, so it keeps fewer objects that are not
 * really in view. It costs three extra multiplies and three absolute values per plane.
 */
export function boxInFrustum(
    planes: Float32Array,
    x: number,
    y: number,
    z: number,
    halfX: number,
    halfY: number,
    halfZ: number,
): boolean {
    for (let p = 0; p < PLANE_COUNT * PLANE_STRIDE; p += PLANE_STRIDE) {
        const a = planes[p] ?? 0
        const b = planes[p + 1] ?? 0
        const c = planes[p + 2] ?? 0
        const distance = a * x + b * y + c * z + (planes[p + 3] ?? 0)
        const reach = Math.abs(a) * halfX + Math.abs(b) * halfY + Math.abs(c) * halfZ
        if (distance < -reach) {
            return false
        }
    }
    return true
}

/** What a box is to a frustum: wholly outside it, cut by its surface, or wholly inside it. */
export const BOX_OUTSIDE = 0
export const BOX_STRADDLES = 1
export const BOX_INSIDE = 2

/**
 * Box against the frustum, with three answers instead of two.
 *
 * `boxInFrustum` only asks "could any of it be visible?". A hierarchy needs to know one thing
 * more: is *all* of it visible? If a region's box is entirely in front of all six planes,
 * then so is everything in the region, and none of it needs a test of its own.
 *
 * Per plane: the box's center is `distance` in front of it, and the box reaches `reach`
 * toward it. Further behind than its reach, the whole box is behind: outside. Less far in
 * front than its reach, some of it pokes through: not wholly inside.
 *
 * Like the other tests this one is conservative. It may say "straddles" of a box that is
 * really outside, near a corner of the frustum. It never says "outside" or "inside" wrongly.
 */
export function classifyBox(
    planes: Float32Array,
    x: number,
    y: number,
    z: number,
    halfX: number,
    halfY: number,
    halfZ: number,
): number {
    let result = BOX_INSIDE
    for (let p = 0; p < PLANE_COUNT * PLANE_STRIDE; p += PLANE_STRIDE) {
        const a = planes[p] ?? 0
        const b = planes[p + 1] ?? 0
        const c = planes[p + 2] ?? 0
        const distance = a * x + b * y + c * z + (planes[p + 3] ?? 0)
        const reach = Math.abs(a) * halfX + Math.abs(b) * halfY + Math.abs(c) * halfZ
        if (distance < -reach) {
            return BOX_OUTSIDE
        }
        if (distance < reach) {
            result = BOX_STRADDLES
        }
    }
    return result
}

/**
 * The frustum's eight corners, from its planes: 24 numbers written to `out`. Each corner is
 * where three planes meet (one of left and right, one of bottom and top, one of near and
 * far), and three planes meet at
 *
 *     p = -(d1 (n2 x n3) + d2 (n3 x n1) + d3 (n1 x n2)) / (n1 . (n2 x n3))
 *
 * A uniform grid uses the corners to find which of its cells the frustum can reach at all.
 */
export function frustumCorners(planes: Float32Array, out: Float32Array): Float32Array {
    let corner = 0
    for (const depth of [PLANE_NEAR, PLANE_FAR]) {
        for (const vertical of [PLANE_BOTTOM, PLANE_TOP]) {
            for (const side of [PLANE_LEFT, PLANE_RIGHT]) {
                meetingPoint(planes, side, vertical, depth, out, corner * 3)
                corner += 1
            }
        }
    }
    return out
}

function meetingPoint(planes: Float32Array, p1: number, p2: number, p3: number, out: Float32Array, at: number): void {
    const ax = planes[p1] ?? 0
    const ay = planes[p1 + 1] ?? 0
    const az = planes[p1 + 2] ?? 0
    const bx = planes[p2] ?? 0
    const by = planes[p2 + 1] ?? 0
    const bz = planes[p2 + 2] ?? 0
    const cx = planes[p3] ?? 0
    const cy = planes[p3 + 1] ?? 0
    const cz = planes[p3 + 2] ?? 0
    // The three cross products: b x c, c x a, a x b.
    const bcX = by * cz - bz * cy
    const bcY = bz * cx - bx * cz
    const bcZ = bx * cy - by * cx
    const caX = cy * az - cz * ay
    const caY = cz * ax - cx * az
    const caZ = cx * ay - cy * ax
    const abX = ay * bz - az * by
    const abY = az * bx - ax * bz
    const abZ = ax * by - ay * bx
    const scale = -1 / (ax * bcX + ay * bcY + az * bcZ)
    const d1 = planes[p1 + 3] ?? 0
    const d2 = planes[p2 + 3] ?? 0
    const d3 = planes[p3 + 3] ?? 0
    out[at] = (d1 * bcX + d2 * caX + d3 * abX) * scale
    out[at + 1] = (d1 * bcY + d2 * caY + d3 * abY) * scale
    out[at + 2] = (d1 * bcZ + d2 * caZ + d3 * abZ) * scale
}
