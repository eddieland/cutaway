/**
 * E2.2 The Frozen Frustum: the technique.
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

import { boxInFrustum, sphereInFrustum } from '@cutaway/core'

/** Bit set on a slot whose object passed the sphere test but whose box is out of view. */
export const FLAG_FALSE_POSITIVE = 1 << 24
/** The low 24 bits of a slot are the object's index. */
export const SLOT_INDEX_MASK = 0xffffff

/**
 * Steps 1 and 2 began in this file and moved to `packages/core/src/frustum.ts` when E6.6
 * Doorways needed them too. Read them there before the loop below:
 *
 *   extractPlanes(m, clipZeroToOne, out)      Step 1. The six planes, straight out of the
 *                                             view-projection matrix: each clip-space rule
 *                                             (-w <= x <= w, ...) is a plane.
 *   sphereInFrustum(planes, x, y, z, radius)  Step 2a. One dot product per plane; rejected when
 *                                             the center is more than a radius behind any.
 *   boxInFrustum(planes, x, y, z, hx, hy, hz) Step 2b. The same, with the box's reach toward
 *                                             each plane in place of the radius.
 *
 * Both tests are conservative: they never reject something visible, and sometimes keep
 * something that is not.
 */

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
 * front to back. E2.3 is about not having to visit every object at all.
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
