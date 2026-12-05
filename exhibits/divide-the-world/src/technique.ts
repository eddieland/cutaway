/**
 * E2.3 Divide the World: a spatial hierarchy rejects whole regions with one test.
 *
 * E2.2 asks one question of every object, every frame: 50,000 objects, 50,000 tests. That
 * cost follows how many objects *exist*. This town has half a million, and the camera still
 * only sees a few thousand of them.
 *
 * So group objects that stand near each other, and put a box round each group. One test of
 * the box can settle everything in it:
 *
 *     wholly outside the frustum   skip the whole group, untested
 *     wholly inside                take the whole group, untested
 *     cut by the frustum's edge    no shortcut: look inside
 *
 * The structures are reusable, so they live in a package, and that is the page to read
 * first: packages/core/src/hierarchy.ts. It has two, built from the same three answers:
 *
 *   buildGrid, cullGrid   squares of one size laid over the ground. Only the squares under
 *                         the frustum are even looked at.
 *   buildBvh, cullBvh     a tree of boxes inside boxes. A box that is skipped or taken
 *                         settles everything beneath it at once.
 *
 * The three-way test itself, `classifyBox`, is beside E2.2's two-way one in
 * packages/core/src/frustum.ts.
 *
 * This file is the exhibit's half: the brute-force loop the break-it switch goes back to,
 * and turning a list of visible objects into something to draw. A note on `!`: TypeScript
 * cannot prove a typed-array index is in range, so reads are marked with `!`. It means "this
 * index exists" and costs nothing at run time.
 */
import { boxInFrustum } from '@cutaway/core'
import type { CullStats } from '@cutaway/core'

/**
 * Break it: test every object, as E2.2 does. One trip round this loop for each thing that
 * exists, whether or not it is anywhere near the camera. Writes the visible objects' numbers
 * to `out` and returns how many there are.
 */
export function cullEvery(
    planes: Float32Array,
    center: Float32Array,
    half: Float32Array,
    count: number,
    out: Uint32Array,
    stats: CullStats,
): number {
    let visible = 0
    stats.overflowed = false
    for (let o = 0; o < count; o++) {
        const at = o * 3
        if (
            !boxInFrustum(
                planes,
                center[at]!,
                center[at + 1]!,
                center[at + 2]!,
                half[at]!,
                half[at + 1]!,
                half[at + 2]!,
            )
        ) {
            continue
        }
        if (visible >= out.length) {
            stats.overflowed = true
            break
        }
        out[visible++] = o
    }
    stats.tests = count
    stats.wholeIn = 0
    stats.wholeOut = 0
    stats.split = 0
    stats.untested = 0
    return visible
}

/**
 * From visible objects to draws. A hierarchy hands back objects in the order it found them,
 * street by street. The renderer wants them model by model: one draw call for all the
 * visible benches, one for all the visible lamp posts (E2.1). This is a counting sort by kind:
 * count each kind, give each a stretch of the slot list, and drop every object into its
 * kind's stretch. Its cost follows what is visible, like everything else here.
 *
 * `runFirst[k]` and `runCount[k]` come back saying where kind k's objects are in `slots`.
 */
export function groupByKind(
    visible: Uint32Array,
    visibleCount: number,
    kind: Uint8Array,
    slots: Uint32Array,
    runFirst: Uint32Array,
    runCount: Uint32Array,
    cursor: Uint32Array,
): void {
    runCount.fill(0)
    for (let i = 0; i < visibleCount; i++) {
        const k = kind[visible[i]!]!
        runCount[k] = runCount[k]! + 1
    }
    let next = 0
    for (let k = 0; k < runCount.length; k++) {
        runFirst[k] = next
        cursor[k] = next
        next += runCount[k]!
    }
    for (let i = 0; i < visibleCount; i++) {
        const o = visible[i]!
        const k = kind[o]!
        slots[cursor[k]!] = o
        cursor[k] = cursor[k]! + 1
    }
}

/**
 * The grid's cell size for a wanted number of objects per cell: the side of a square that,
 * at the world's average density, holds that many. It makes "leaf size" mean the same thing
 * for both structures, so one slider can drive either.
 */
export function cellSizeFor(objectsPerCell: number, areaM2: number, count: number): number {
    return Math.sqrt((areaM2 * objectsPerCell) / Math.max(1, count))
}
