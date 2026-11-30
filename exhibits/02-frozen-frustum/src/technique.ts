/**
 * E02 The Frozen Frustum: the technique.
 *
 * Frustum culling answers one question per object, before anything is sent to the GPU:
 * "could any part of this be on screen?" If not, the object is never submitted.
 *
 * The camera sees a frustum: a pyramid with its tip cut off, bounded by six planes
 * (left, right, bottom, top, near, far). An object is tested through a simple stand-in
 * shape, a sphere or a box, that fully contains it. If the stand-in lies entirely behind
 * any one of the six planes, the object cannot be visible.
 *
 * Everything here is plain arithmetic on typed arrays. There is no graphics library in this
 * file, and three's own culling is switched off in this exhibit (`frustumCulled = false`).
 *
 * A note on `!`: TypeScript cannot prove that a typed-array index is in range, so reads are
 * marked with `!`. It means "this index exists" and costs nothing at run time.
 */

/** A plane is four numbers (a, b, c, d). A point p is in front of it when a·x + b·y + c·z + d > 0. */
export const PLANE_STRIDE = 4
export const PLANE_COUNT = 6
/** Where each plane starts in the array of 24 numbers. */
const LEFT = 0
const RIGHT = 4
const BOTTOM = 8
const TOP = 12
const NEAR = 16
const FAR = 20

/** Bit set on a slot whose object passed the sphere test but whose box is out of view. */
export const FLAG_FALSE_POSITIVE = 1 << 24
/** The low 24 bits of a slot are the object's index. */
export const SLOT_INDEX_MASK = 0xffffff

/**
 * Step 1. Get the six planes straight out of the view-projection matrix.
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
        const x = m[axis * 4]! // row 0
        const y = m[axis * 4 + 1]! // row 1
        const z = m[axis * 4 + 2]! // row 2
        const w = m[axis * 4 + 3]! // row 3
        out[LEFT + axis] = w + x // left:   x >= -w
        out[RIGHT + axis] = w - x // right:  x <=  w
        out[BOTTOM + axis] = w + y // bottom: y >= -w
        out[TOP + axis] = w - y // top:    y <=  w
        out[NEAR + axis] = clipZeroToOne ? z : w + z // near
        out[FAR + axis] = w - z // far:    z <=  w
    }
    for (let p = 0; p < PLANE_COUNT * PLANE_STRIDE; p += PLANE_STRIDE) {
        const length = Math.hypot(out[p]!, out[p + 1]!, out[p + 2]!)
        out[p] = out[p]! / length
        out[p + 1] = out[p + 1]! / length
        out[p + 2] = out[p + 2]! / length
        out[p + 3] = out[p + 3]! / length
    }
    return out
}

/**
 * Step 2a. Sphere against the frustum.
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
        const distance = planes[p]! * x + planes[p + 1]! * y + planes[p + 2]! * z + planes[p + 3]!
        if (distance < -radius) {
            return false
        }
    }
    return true
}

/**
 * Step 2b. Axis-aligned box against the frustum.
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
        const a = planes[p]!
        const b = planes[p + 1]!
        const c = planes[p + 2]!
        const distance = a * x + b * y + c * z + planes[p + 3]!
        const reach = Math.abs(a) * halfX + Math.abs(b) * halfY + Math.abs(c) * halfZ
        if (distance < -reach) {
            return false
        }
    }
    return true
}

/** The objects' stand-in shapes, laid out flat so the loop below reads memory in order. */
export interface CullBounds {
    /** xyz per object. */
    readonly center: Float32Array
    /** One per object. */
    readonly radius: Float32Array
    /** xyz per object: half the box's size. */
    readonly half: Float32Array
}

/**
 * Step 3. The loop: test objects `first..end` and sort their indices into `slots`.
 *
 * Survivors are written upward from `keepAt`; rejects are written downward, ending just
 * below `rejectEnd`. The renderer draws the survivors (and, in the X-ray view, draws the
 * rejects as red ghosts). Returns the number of survivors.
 *
 * This is the whole cost of the technique: for 50,000 objects, 50,000 trips round this
 * loop, every frame. No allocation, no function calls that cannot be inlined, memory read
 * front to back. E03 is about not having to visit every object at all.
 */
export function cullRange(
    planes: Float32Array,
    bounds: CullBounds,
    useBoxes: boolean,
    first: number,
    end: number,
    slots: Uint32Array,
    keepAt: number,
    rejectEnd: number,
): number {
    const { center, radius, half } = bounds
    let keep = keepAt
    let reject = rejectEnd
    for (let i = first; i < end; i++) {
        const x = center[i * 3]!
        const y = center[i * 3 + 1]!
        const z = center[i * 3 + 2]!
        const visible = useBoxes
            ? boxInFrustum(planes, x, y, z, half[i * 3]!, half[i * 3 + 1]!, half[i * 3 + 2]!)
            : sphereInFrustum(planes, x, y, z, radius[i]!)
        if (visible) {
            slots[keep++] = i
        } else {
            slots[--reject] = i
        }
    }
    return keep - keepAt
}

/**
 * Step 4, for the lesson only. Mark what "conservative" let through.
 *
 * After a sphere pass, re-test each survivor with its box. A survivor whose box is outside
 * the frustum was only kept because its sphere is a loose fit. We set a flag bit on its
 * slot so the X-ray view can hatch it yellow, and return how many there were.
 */
export function flagFalsePositives(
    planes: Float32Array,
    bounds: CullBounds,
    slots: Uint32Array,
    first: number,
    count: number,
): number {
    const { center, half } = bounds
    let flagged = 0
    for (let s = first; s < first + count; s++) {
        const i = slots[s]! & SLOT_INDEX_MASK
        const inside = boxInFrustum(
            planes,
            center[i * 3]!,
            center[i * 3 + 1]!,
            center[i * 3 + 2]!,
            half[i * 3]!,
            half[i * 3 + 1]!,
            half[i * 3 + 2]!,
        )
        if (!inside) {
            slots[s] = i | FLAG_FALSE_POSITIVE
            flagged += 1
        }
    }
    return flagged
}
