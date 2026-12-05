import { hashCell, nextHash } from './hash.ts'
import { buildBvh } from './hierarchy.ts'
import { scatterTown } from './town.ts'

/**
 * A ray's walk through a tree of boxes, with no stack: the reference in script for the Rays track's spikes
 * (docs/ROADMAP.md, Track R; SR1 and SR2). The same walk is written in TSL in `gfx/ray-walk.tsl.ts`, and a spike
 * counts the pixels where the two disagree.
 *
 * E2.3's tree gains one number a node: where to go when the ray misses it. With the nodes laid out parent first, then
 * everything under its left child, then everything under its right, a hit means "go to the next node" and a miss
 * means "skip to `miss`", so the walk is one loop over a list with shortcuts.
 *
 * Every sum and product here is rounded to 32 bits (`Math.fround`), in the order the shader does them, so that a
 * disagreement with the GPU is the GPU's arithmetic and not the difference between a double and a float.
 */
export interface RayTree {
    readonly nodeCount: number
    /** Per node: min xyz, max xyz. A leaf's box is its one object's box. */
    readonly bounds: Float32Array
    /** Per node: the node to go to when the ray misses this one, or `nodeCount` to stop. */
    readonly miss: Int32Array
    /** Per node: the object in a leaf, or -1. */
    readonly box: Int32Array
}

/** Build E2.3's tree with one object a leaf, and lay its nodes out in the order a walk visits them. */
export function buildRayTree(min: Float32Array, max: Float32Array, count: number): RayTree {
    const center = new Float32Array(count * 3)
    const half = new Float32Array(count * 3)
    for (let i = 0; i < count * 3; i++) {
        center[i] = ((min[i] ?? 0) + (max[i] ?? 0)) / 2
        half[i] = ((max[i] ?? 0) - (min[i] ?? 0)) / 2
    }
    const bvh = buildBvh(center, half, count, 1)
    const n = bvh.nodeCount
    // A node's children are made after it, so one pass backwards knows the size of everything under each node.
    const size = new Int32Array(n).fill(1)
    for (let node = n - 1; node >= 0; node--) {
        const left = bvh.left[node] ?? -1
        if (left >= 0) {
            size[node] = 1 + (size[left] ?? 0) + (size[left + 1] ?? 0)
        }
    }
    // And one pass forwards gives each its place: a left child straight after its parent, the right after the left's.
    const place = new Int32Array(n)
    const bounds = new Float32Array(n * 6)
    const miss = new Int32Array(n)
    const box = new Int32Array(n).fill(-1)
    for (let node = 0; node < n; node++) {
        const at = place[node] ?? 0
        const left = bvh.left[node] ?? -1
        if (left >= 0) {
            place[left] = at + 1
            place[left + 1] = at + 1 + (size[left] ?? 0)
        } else {
            const object = bvh.order[bvh.first[node] ?? 0] ?? 0
            box[at] = object
        }
        miss[at] = at + (size[node] ?? 1)
        if (left >= 0) {
            bounds.set(bvh.bounds.subarray(node * 6, node * 6 + 6), at * 6)
        } else {
            // The object's own box, to the bit: the shader reads it from here, and so does the script.
            const object = box[at] ?? 0
            bounds.set(min.subarray(object * 3, object * 3 + 3), at * 6)
            bounds.set(max.subarray(object * 3, object * 3 + 3), at * 6 + 3)
        }
    }
    return { nodeCount: n, bounds, miss, box }
}

/** Texels a node takes in the packed texture: (min, miss) and (max, box). */
export const RAY_NODE_TEXELS = 2

/** The tree as RGBA floats for a texture `widthPx` wide: node n is texels 2n and 2n + 1, row after row. */
export function packRayTree(tree: RayTree, widthPx: number): { data: Float32Array; heightPx: number } {
    const heightPx = Math.max(1, Math.ceil((tree.nodeCount * RAY_NODE_TEXELS) / widthPx))
    const data = new Float32Array(widthPx * heightPx * 4)
    for (let node = 0; node < tree.nodeCount; node++) {
        data.set(tree.bounds.subarray(node * 6, node * 6 + 3), node * 8)
        data[node * 8 + 3] = tree.miss[node] ?? 0
        data.set(tree.bounds.subarray(node * 6 + 3, node * 6 + 6), node * 8 + 4)
        data[node * 8 + 7] = tree.box[node] ?? -1
    }
    return { data, heightPx }
}

/** What a walk found. One is reused for every ray. */
export interface WalkHit {
    /** Distance along the ray, in lengths of its direction; `maxT` when nothing was hit. */
    t: number
    /** The leaf node that was hit, or -1. */
    node: number
    /** Box tests made: nodes visited. */
    tests: number
    /** True when the walk used all its steps before reaching the end of the list (track rule 3). */
    ranOut: boolean
}

export function createWalkHit(): WalkHit {
    return { t: 0, node: -1, tests: 0, ranOut: false }
}

const f = Math.fround

/** What a walk's log says of each node it asked, in its low two bits; the node is the rest. */
export const WALK_MISSED = 0
export const WALK_ENTERED = 1
export const WALK_HIT = 2

/**
 * Walk the tree along a ray. The direction need not be unit length. With `anyHit` the walk stops at the first box
 * it touches, which is all a shadow ray asks. With `log`, each step's node and outcome is written to it, for the
 * observer's view. Returns whether anything was hit.
 */
export function walkRay(
    tree: RayTree,
    ox: number,
    oy: number,
    oz: number,
    dx: number,
    dy: number,
    dz: number,
    maxT: number,
    anyHit: boolean,
    maxSteps: number,
    hit: WalkHit,
    log: Int32Array | null = null,
): boolean {
    const { bounds, miss, box, nodeCount } = tree
    const ix = f(1 / dx)
    const iy = f(1 / dy)
    const iz = f(1 / dz)
    let best = f(maxT)
    let found = -1
    let node = 0
    let steps = 0
    while (node < nodeCount && steps < maxSteps) {
        steps += 1
        const b = node * 6
        // Where the ray crosses the two planes of each pair: it is inside the box between the latest entry and
        // the earliest exit.
        const x0 = f(f((bounds[b] ?? 0) - ox) * ix)
        const x1 = f(f((bounds[b + 3] ?? 0) - ox) * ix)
        const y0 = f(f((bounds[b + 1] ?? 0) - oy) * iy)
        const y1 = f(f((bounds[b + 4] ?? 0) - oy) * iy)
        const z0 = f(f((bounds[b + 2] ?? 0) - oz) * iz)
        const z1 = f(f((bounds[b + 5] ?? 0) - oz) * iz)
        const near = Math.max(Math.min(x0, x1), Math.min(y0, y1), Math.min(z0, z1))
        const far = Math.min(Math.max(x0, x1), Math.max(y0, y1), Math.max(z0, z1))
        const met = near <= far && far >= 0 && near < best
        if (log !== null && steps <= log.length) {
            // What the observer draws: the node, and whether the ray missed it, went inside it or stopped on it.
            log[steps - 1] = node * 4 + (met ? ((box[node] ?? -1) >= 0 ? WALK_HIT : WALK_ENTERED) : WALK_MISSED)
        }
        if (met) {
            if ((box[node] ?? -1) >= 0) {
                best = Math.max(near, 0)
                found = node
                if (anyHit) {
                    break
                }
                node = miss[node] ?? nodeCount
            } else {
                node += 1
            }
        } else {
            node = miss[node] ?? nodeCount
        }
    }
    hit.t = best
    hit.node = found
    hit.tests = steps
    hit.ranOut = node < nodeCount && steps >= maxSteps && !(anyHit && found >= 0)
    return found >= 0
}

/** A camera as the spikes' shader takes it: an eye and three vectors, the last two already scaled by the lens. */
export interface RayCamera {
    readonly widthPx: number
    readonly heightPx: number
    readonly eye: readonly [number, number, number]
    readonly forward: readonly [number, number, number]
    /** Right, times the tangent of half the horizontal field of view. */
    readonly right: readonly [number, number, number]
    /** Up, times the tangent of half the vertical field of view. */
    readonly up: readonly [number, number, number]
}

/** A camera at `eye` looking at `target`, with a vertical field of view in radians. */
export function rayCamera(
    eye: readonly [number, number, number],
    target: readonly [number, number, number],
    fovRad: number,
    widthPx: number,
    heightPx: number,
): RayCamera {
    const fx = target[0] - eye[0]
    const fy = target[1] - eye[1]
    const fz = target[2] - eye[2]
    const fl = Math.hypot(fx, fy, fz)
    const forward = [f(fx / fl), f(fy / fl), f(fz / fl)] as const
    // Right is forward crossed with the world's up; up is right crossed with forward.
    const rl = Math.hypot(forward[2], forward[0])
    const rx = -forward[2] / rl
    const rz = forward[0] / rl
    const ux = -rz * forward[1]
    const uy = rz * forward[0] - rx * forward[2]
    const uz = rx * forward[1]
    const tan = Math.tan(fovRad / 2)
    const wide = (tan * widthPx) / heightPx
    return {
        widthPx,
        heightPx,
        eye: [f(eye[0]), f(eye[1]), f(eye[2])],
        forward,
        right: [f(rx * wide), 0, f(rz * wide)],
        up: [f(ux * tan), f(uy * tan), f(uz * tan)],
    }
}

/** What the spikes trace for each pixel. */
export type TraceMode = 'first' | 'shadow' | 'paths'

/** Steps a walk may take before it is cut off and counted. */
export const WALK_MAX_STEPS = 512
/** `paths`: samples a pixel, and walks a sample. A loop of walks inside a loop, as a path tracer has. */
export const PATH_SAMPLES = 2
export const PATH_WALKS = 3
/** The second ray's direction, towards the light. Not unit length; nothing needs it to be. */
export const SUN = [0.6, 0.45, 0.3] as const
/** How far off the surface a second ray starts, so that it does not begin inside the box it left. */
export const SURFACE_OFFSET_M = 0.01
export const FLAG_LIT = 255
export const FLAG_SHADOWED = 64

/** A traced pixel: the box that was hit (the last, for `paths`), or -1, and one byte that depends on the mode. */
export interface TracedPixel {
    box: number
    /** `first`: tests, capped at 255. `shadow`: FLAG_LIT, FLAG_SHADOWED, or 0 for sky. `paths`: walks that hit. */
    flag: number
    /** Every box test made for this pixel. */
    tests: number
    /** Walks that ran out of steps. */
    ranOut: number
}

const scratch = createWalkHit()
const point = new Float32Array(6)

/** The point a walk reached, moved off the surface along its normal: x, y, z, then the normal. */
function leave(tree: RayTree, ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, hit: WalkHit) {
    const b = hit.node * 6
    const px = f(ox + f(dx * hit.t))
    const py = f(oy + f(dy * hit.t))
    const pz = f(oz + f(dz * hit.t))
    const p = [px, py, pz]
    // The face the point lies on is the one it is nearest to.
    let nearest = Infinity
    let axis = 0
    let sign = 1
    for (let a = 0; a < 3; a++) {
        const toMin = Math.abs(f((p[a] ?? 0) - (tree.bounds[b + a] ?? 0)))
        const toMax = Math.abs(f((p[a] ?? 0) - (tree.bounds[b + 3 + a] ?? 0)))
        if (toMin < nearest) {
            nearest = toMin
            axis = a
            sign = -1
        }
        if (toMax < nearest) {
            nearest = toMax
            axis = a
            sign = 1
        }
    }
    for (let a = 0; a < 3; a++) {
        const n = a === axis ? sign : 0
        point[a] = f((p[a] ?? 0) + f(n * SURFACE_OFFSET_M))
        point[3 + a] = n
    }
}

/** A hash as the shader turns it into a fraction: rounded to a float, then scaled by a power of two. */
function unit(hash: number): number {
    return f(f(hash) * f(1 / 4294967296))
}

/**
 * One pixel, traced in script exactly as the spikes' shader traces it. `first` is one walk. `shadow` is a second
 * walk from the hit towards the sun, stopping at anything. `paths` is `PATH_SAMPLES` paths of `PATH_WALKS` walks,
 * each from the last hit in a direction hashed from the pixel, the sample and the bounce.
 */
export function tracePixel(
    tree: RayTree,
    camera: RayCamera,
    px: number,
    py: number,
    mode: TraceMode,
    out: TracedPixel,
): void {
    const { eye, forward, right, up } = camera
    const u = f(f(f(px + 0.5) * f(2 / camera.widthPx)) - 1)
    const v = f(1 - f(f(py + 0.5) * f(2 / camera.heightPx)))
    const dx = f(f(forward[0] + f(right[0] * u)) + f(up[0] * v))
    const dy = f(f(forward[1] + f(right[1] * u)) + f(up[1] * v))
    const dz = f(f(forward[2] + f(right[2] * u)) + f(up[2] * v))
    out.box = -1
    out.flag = 0
    out.tests = 0
    out.ranOut = 0
    if (mode !== 'paths') {
        const hitFirst = walkRay(tree, eye[0], eye[1], eye[2], dx, dy, dz, 1e9, false, WALK_MAX_STEPS, scratch)
        out.tests += scratch.tests
        out.ranOut += scratch.ranOut ? 1 : 0
        if (!hitFirst) {
            return
        }
        out.box = tree.box[scratch.node] ?? -1
        if (mode === 'first') {
            out.flag = Math.min(255, scratch.tests)
            return
        }
        leave(tree, eye[0], eye[1], eye[2], dx, dy, dz, scratch)
        const [sx = 0, sy = 0, sz = 0] = point
        const blocked = walkRay(tree, sx, sy, sz, SUN[0], SUN[1], SUN[2], 1e9, true, WALK_MAX_STEPS, scratch)
        out.tests += scratch.tests
        out.ranOut += scratch.ranOut ? 1 : 0
        out.flag = blocked ? FLAG_SHADOWED : FLAG_LIT
        return
    }
    for (let sample = 0; sample < PATH_SAMPLES; sample++) {
        let ox: number = eye[0]
        let oy: number = eye[1]
        let oz: number = eye[2]
        let rx = dx
        let ry = dy
        let rz = dz
        for (let walk = 0; walk < PATH_WALKS; walk++) {
            const hit = walkRay(tree, ox, oy, oz, rx, ry, rz, 1e9, false, WALK_MAX_STEPS, scratch)
            out.tests += scratch.tests
            out.ranOut += scratch.ranOut ? 1 : 0
            if (!hit) {
                break
            }
            out.box = tree.box[scratch.node] ?? -1
            out.flag += 1
            leave(tree, ox, oy, oz, rx, ry, rz, scratch)
            // The next direction: the normal, twice, plus a hashed point of the cube round it. Three hashes from
            // (sample and bounce, pixel), each made from the last.
            const h0 = hashCell(sample * 16 + walk + 1, px, py)
            const h1 = nextHash(h0)
            const h2 = nextHash(h1)
            ox = point[0] ?? 0
            oy = point[1] ?? 0
            oz = point[2] ?? 0
            rx = f(f((point[3] ?? 0) * 2) + f(f(unit(h0) * 2) - 1))
            ry = f(f((point[4] ?? 0) * 2) + f(f(unit(h1) * 2) - 1))
            rz = f(f((point[5] ?? 0) * 2) + f(f(unit(h2) * 2) - 1))
        }
    }
}

/** Boxes for a ray to meet. `min` and `max` are xyz per box. */
export interface RayBoxes {
    readonly count: number
    readonly min: Float32Array
    readonly max: Float32Array
}

/**
 * Rough sizes by kind, in kit units: half the footprint, and the height. The spikes run before the art kit has
 * loaded, so a box takes its kind's nominal size and not the model's own; what is measured is the walk, and the
 * walk only needs the town's shape. Kinds are `TOWN_KINDS`: eight buildings, then street furniture.
 */
const KIND_HALF_M = [0.9, 0.9, 0.9, 0.9, 0.9, 0.9, 0.9, 0.9, 0.5, 0.06, 0.3, 0.35, 0.08, 0.25, 0.15, 0.2, 0.1, 0.1]
const KIND_HEIGHT_M = [2, 2.4, 2.8, 3.2, 3.6, 4, 4.4, 5, 3, 1.6, 0.3, 0.5, 0.25, 0.3, 0.3, 0.4, 0.2, 0.25]

/** E2.2's town of `count` objects as boxes, with one more for the ground: its last. */
export function rayTown(seed: number, count: number): RayBoxes {
    const town = scatterTown(seed, count)
    const min = new Float32Array((count + 1) * 3)
    const max = new Float32Array((count + 1) * 3)
    let reach = 0
    for (let i = 0; i < count; i++) {
        const kind = town.kind[i] ?? 0
        const scale = town.scale[i] ?? 1
        const half = (KIND_HALF_M[kind] ?? 0.1) * scale
        const x = town.x[i] ?? 0
        const z = town.z[i] ?? 0
        min.set([x - half, 0, z - half], i * 3)
        max.set([x + half, (KIND_HEIGHT_M[kind] ?? 0.2) * scale, z + half], i * 3)
        reach = Math.max(reach, Math.abs(x) + half, Math.abs(z) + half)
    }
    // The ground is a slab a little wider than the town, so a ray that misses every building still lands.
    min.set([-reach - 20, -1, -reach - 20], count * 3)
    max.set([reach + 20, 0, reach + 20], count * 3)
    return { count: count + 1, min, max }
}

/** The town from a rooftop near its middle, looking along the streets: the view every spike traces. */
export function rayTownCamera(widthPx: number, heightPx: number): RayCamera {
    return rayCamera([12, 12, 14], [0, 0, 0], 0.9, widthPx, heightPx)
}
