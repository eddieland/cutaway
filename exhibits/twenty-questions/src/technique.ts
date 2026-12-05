/**
 * E5.7 Twenty Questions: the technique.
 *
 * E5.6 asked every box about every ray. That is fine for 26 boxes and hopeless for 50,000. The way
 * out is the one E2.3 found for culling: put the boxes in bigger boxes, and those in bigger ones
 * still. A ray that misses a big box has missed everything inside it, with one test.
 *
 * A frustum walks that tree with a stack: a list of nodes still to visit. A fragment shader has
 * no good place to keep a stack, so the tree is laid out to make one unnecessary. The nodes are
 * put in a list in the order a walk would visit them: a node, then everything under its left
 * child, then everything under its right. Then:
 *
 *   the ray meets this node's box    go to the next node in the list (its first child)
 *   the ray misses it                skip everything under it: jump to the node's `miss` link
 *
 * So the walk is one loop over a list, and `miss` is one extra number a node. `buildRayTree` in
 * `core/ray-walk.ts` builds E2.3's tree and lays it out this way; this file is the walk.
 *
 * A note on `fround`: a shader works in 32-bit floats and script in 64-bit ones. Each step here
 * is rounded to 32 bits, in the shader's order, so that the two give the same answer for every
 * ray and a capture can check it. And on `!`: TypeScript cannot prove a typed-array index is in
 * range, so reads are marked with `!`. It means "this index exists" and costs nothing at run time.
 */
import type { RayTree } from '@cutaway/core'

const f = Math.fround

/** A ray: where it starts and which way it goes. The direction need not be unit length. */
export interface Ray {
    ox: number
    oy: number
    oz: number
    dx: number
    dy: number
    dz: number
}

/** What a ray found. One is reused for every ray. */
export interface Asked {
    /** The box that was hit, or -1 for none. */
    box: number
    /** How far along the ray, in lengths of its direction. */
    t: number
    /** Box tests made. This is the exhibit's headline. */
    tests: number
    /** True if the walk ran out of steps with nodes still to ask. */
    cutOff: boolean
}

export function createAsked(): Asked {
    return { box: -1, t: 0, tests: 0, cutOff: false }
}

/**
 * Step 1. One box, one ray: E5.6's test.
 *
 * Along each axis the box lies between two walls. The ray is between the x walls from one distance
 * to another, between the y walls from one to another, and the same for z. It is inside the box
 * while it is between all three pairs at once: from the latest of the three entries to the
 * earliest of the three exits. Returns the entry distance, or Infinity if the ray never is.
 */
function meet(bounds: Float32Array, node: number, ray: Ray, ix: number, iy: number, iz: number): number {
    const b = node * 6
    const x0 = f(f(bounds[b]! - ray.ox) * ix)
    const x1 = f(f(bounds[b + 3]! - ray.ox) * ix)
    const y0 = f(f(bounds[b + 1]! - ray.oy) * iy)
    const y1 = f(f(bounds[b + 4]! - ray.oy) * iy)
    const z0 = f(f(bounds[b + 2]! - ray.oz) * iz)
    const z1 = f(f(bounds[b + 5]! - ray.oz) * iz)
    const enter = Math.max(Math.min(x0, x1), Math.min(y0, y1), Math.min(z0, z1))
    const leave = Math.min(Math.max(x0, x1), Math.max(y0, y1), Math.max(z0, z1))
    return enter <= leave && leave >= 0 ? enter : Infinity
}

/**
 * Step 2. The walk.
 *
 * `node` is a place in the list. Each turn of the loop asks one box and then moves: forward by one
 * to look inside a box that was met, or along the `miss` link to skip one that was not.
 *
 * A box only counts as met if the ray enters it nearer than the nearest hit so far. So once a
 * wall has been found, every box behind it is skipped as if it had been missed, however big. That
 * is why the count stays small: most of the town is behind something.
 *
 * `maxSteps` is the loop's fixed length. A shader's loop must end, so the walk is given a number
 * of steps and no more. A ray that uses them all is cut off, and says so.
 */
export function walk(tree: RayTree, ray: Ray, maxSteps: number, asked: Asked): void {
    const ix = f(1 / ray.dx)
    const iy = f(1 / ray.dy)
    const iz = f(1 / ray.dz)
    let nearest = f(1e9)
    let found = -1
    let node = 0
    let steps = 0
    while (node < tree.nodeCount && steps < maxSteps) {
        steps += 1
        const enter = meet(tree.bounds, node, ray, ix, iy, iz)
        if (enter < nearest) {
            if (tree.box[node]! >= 0) {
                // A leaf: one real box, and the nearest so far. Nothing is under it; move past.
                nearest = Math.max(enter, 0)
                found = node
                node = tree.miss[node]!
            } else {
                // A box of boxes: its first child is the next node in the list.
                node += 1
            }
        } else {
            // Missed, or farther than what is already found: skip everything inside.
            node = tree.miss[node]!
        }
    }
    asked.box = found === -1 ? -1 : tree.box[found]!
    asked.t = nearest
    asked.tests = steps
    asked.cutOff = node < tree.nodeCount
}

/**
 * Break it: do not use the tree. Every real box is asked, in the list's order, and the nearest
 * kept. The answer is the same as the walk's. The count is the number of boxes.
 */
export function askEveryBox(tree: RayTree, ray: Ray, asked: Asked): void {
    const ix = f(1 / ray.dx)
    const iy = f(1 / ray.dy)
    const iz = f(1 / ray.dz)
    let nearest = f(1e9)
    let found = -1
    let tests = 0
    for (let node = 0; node < tree.nodeCount; node++) {
        if (tree.box[node]! < 0) {
            continue
        }
        tests += 1
        const enter = meet(tree.bounds, node, ray, ix, iy, iz)
        if (enter < nearest) {
            nearest = Math.max(enter, 0)
            found = node
        }
    }
    asked.box = found === -1 ? -1 : tree.box[found]!
    asked.t = nearest
    asked.tests = tests
    asked.cutOff = false
}
