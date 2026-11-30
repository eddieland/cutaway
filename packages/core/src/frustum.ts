/**
 * Frustum planes and the two bounding-volume tests against them. E02 The Frozen Frustum is
 * the exhibit that teaches these; they moved here when E55 Doorways needed them too.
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
 * The signed distance from the centre to a plane is one dot product. If the centre is more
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
