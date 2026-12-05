/**
 * E5.8 Line of Sight: the technique.
 *
 * E5.6 and E5.7 asked one question for every pixel: what is the nearest thing along this line? The
 * answer was a wall, and the wall was painted as if the sun shone on it. Nobody had asked whether
 * the sun does.
 *
 * So ask. Stand where the first ray landed and look towards the sun. If the line reaches it, the
 * spot is lit. If anything at all is in the way, it is in shadow. That is a second ray, and it is
 * the whole of a ray traced shadow:
 *
 *   land          where the first ray stopped, which wall that is, and a step off it
 *   sunPoint      a point of the sun to look at: the sun has a width, so there are many
 *   blocked       the walk again, but stopping at the first box met: any box answers
 *   askTheSun     several of those for one pixel; the share that arrive is how lit it is
 *
 * The first ray's walk is E5.7's, and is not repeated here (`walkRay` in `core/ray-walk.ts`).
 *
 * A note on `fround`: a shader works in 32-bit floats and script in 64-bit ones. Each step here
 * is rounded to 32 bits, in the shader's order, so that the two give the same answer for every
 * ray and a capture can check it. And on `!`: TypeScript cannot prove a typed-array index is in
 * range, so reads are marked with `!`. It means "this index exists" and costs nothing at run time.
 */
import { hashCell, nextHash } from '@cutaway/core'
import type { RayTree, SunSettings } from '@cutaway/core'

const f = Math.fround

/** Where a first ray landed. */
export interface Landing {
    /** The point the rays to the sun start from: the hit, moved off the wall. xyz. */
    start: Float32Array
    /** The wall's normal: one of the six axis directions. xyz. */
    normal: Float32Array
}

export function createLanding(): Landing {
    return { start: new Float32Array(3), normal: new Float32Array(3) }
}

/**
 * Step 1. Where the first ray landed.
 *
 * The ray started at `origin`, went along `direction`, and stopped `t` lengths of it later on the
 * box in tree node `node`. The hit point lies on one of that box's six walls: the one it is
 * nearest to. The wall's normal says which way is "off" the box.
 *
 * The second ray must not start exactly on the wall. The hit point was computed in 32-bit
 * floats, so it is a hair in front of the wall or a hair behind it, at random. A ray that starts
 * a hair behind hits the wall it is leaving, and the wall shadows itself in speckles. So the
 * start is moved `offsetM` along the normal first. Set `offsetM` to 0 to see the speckles: it is
 * the exhibit's second break-it switch.
 */
export function land(
    tree: RayTree,
    node: number,
    origin: readonly [number, number, number],
    direction: Float32Array,
    t: number,
    offsetM: number,
    out: Landing,
): void {
    let nearest = Infinity
    let axis = 0
    let sign = 1
    for (let a = 0; a < 3; a++) {
        const p = f(origin[a]! + f(direction[a]! * t))
        out.start[a] = p
        const toLow = Math.abs(f(p - tree.bounds[node * 6 + a]!))
        const toHigh = Math.abs(f(p - tree.bounds[node * 6 + 3 + a]!))
        if (toLow < nearest) {
            nearest = toLow
            axis = a
            sign = -1
        }
        if (toHigh < nearest) {
            nearest = toHigh
            axis = a
            sign = 1
        }
    }
    for (let a = 0; a < 3; a++) {
        const n = a === axis ? sign : 0
        out.normal[a] = n
        out.start[a] = f(out.start[a]! + f(n * offsetM))
    }
}

/** A hash as a number from -1 to 1. */
function signed(hash: number): number {
    return f(f(f(f(hash) * f(1 / 4294967296)) * 2) - 1)
}

/**
 * Step 2. A point of the sun.
 *
 * A sun that is a single point gives shadows with a knife edge: every spot sees all of it or
 * none. The real sun has a width. Near the foot of a wall a spot sees all or none of it anyway,
 * and the shadow is sharp. Far from the wall a spot can see part of the sun past the wall's top
 * edge, and the shadow fades out. One ray cannot see "part": it sees one point. So each ray looks
 * at a different point, chosen by a hash of the pixel and the ray's number, and the answers are
 * averaged.
 *
 * The sun here is a square, `sunHalfWidth` either side of its middle, as a share of its distance:
 * the direction to the middle plus two random offsets along the two directions of its face.
 * The hash, not a random number generator: the same pixel and ray always pick the same point, so
 * the picture does not shimmer, and script and shader pick the same one.
 *
 * Writes a direction (not unit length; nothing needs it to be) to `out` at `at`.
 */
export function sunPoint(sun: SunSettings, ray: number, px: number, py: number, out: Float32Array, at: number): void {
    const first = hashCell(ray + 1, px, py)
    const a = f(signed(first) * sun.sunHalfWidth)
    const c = f(signed(nextHash(first)) * sun.sunHalfWidth)
    for (let k = 0; k < 3; k++) {
        out[at + k] = f(f(sun.sun[k]! + f(sun.across[k]! * a)) + f(sun.along[k]! * c))
    }
}

/**
 * Step 3. Is anything in the way?
 *
 * E5.7's walk, with one change: it stops at the first box the ray meets. The first ray needed
 * the nearest box, so it had to keep looking after every hit. This ray only asks "anything?",
 * and any box is a yes. Shadow rays are the cheap ones.
 *
 * Returns how far along the ray the box was met, or -1 if the ray got away. `count` gets one
 * more test for each box asked, and one more cut-off if the walk ran out of steps.
 */
export function blocked(
    tree: RayTree,
    start: Float32Array,
    direction: Float32Array,
    at: number,
    maxSteps: number,
    count: SunAnswer,
): number {
    const ix = f(1 / direction[at]!)
    const iy = f(1 / direction[at + 1]!)
    const iz = f(1 / direction[at + 2]!)
    let node = 0
    let steps = 0
    while (node < tree.nodeCount && steps < maxSteps) {
        steps += 1
        count.tests += 1
        const b = node * 6
        const x0 = f(f(tree.bounds[b]! - start[0]!) * ix)
        const x1 = f(f(tree.bounds[b + 3]! - start[0]!) * ix)
        const y0 = f(f(tree.bounds[b + 1]! - start[1]!) * iy)
        const y1 = f(f(tree.bounds[b + 4]! - start[1]!) * iy)
        const z0 = f(f(tree.bounds[b + 2]! - start[2]!) * iz)
        const z1 = f(f(tree.bounds[b + 5]! - start[2]!) * iz)
        const enter = Math.max(Math.min(x0, x1), Math.min(y0, y1), Math.min(z0, z1))
        const leave = Math.min(Math.max(x0, x1), Math.max(y0, y1), Math.max(z0, z1))
        if (enter <= leave && leave >= 0) {
            if (tree.box[node]! >= 0) {
                // A real box, anywhere along the line. That is the answer; stop.
                return Math.max(enter, 0)
            }
            node += 1
        } else {
            node = tree.miss[node]!
        }
    }
    count.cutOff += node < tree.nodeCount ? 1 : 0
    return -1
}

/** What one pixel's rays to the sun found. One is reused for every pixel. */
export interface SunAnswer {
    /** Rays that reached the sun, of `asked`. */
    seen: number
    asked: number
    tests: number
    cutOff: number
    /** Per ray: its direction (xyz), and how far along it something stood in the way, or -1. */
    direction: Float32Array
    blockedAt: Float32Array
}

export function createSunAnswer(maxRays: number): SunAnswer {
    return {
        seen: 0,
        asked: 0,
        tests: 0,
        cutOff: 0,
        direction: new Float32Array(maxRays * 3),
        blockedAt: new Float32Array(maxRays),
    }
}

/**
 * Step 4. The second question, asked `shadowRays` times for pixel (px, py).
 *
 * `seen / asked` is the share of the sun this spot can see, and the sun's light on it is
 * multiplied by that. With one ray it is 0 or 1 and the soft edge is grain; with more rays the
 * grain is finer, and each one costs a walk. With no ray at all nothing is asked, and the exhibit
 * paints every wall as lit: the first break-it switch.
 */
export function askTheSun(
    tree: RayTree,
    landing: Landing,
    px: number,
    py: number,
    sun: SunSettings,
    answer: SunAnswer,
): void {
    answer.seen = 0
    answer.asked = sun.shadowRays
    answer.tests = 0
    answer.cutOff = 0
    for (let ray = 0; ray < sun.shadowRays; ray++) {
        sunPoint(sun, ray, px, py, answer.direction, ray * 3)
        const at = blocked(tree, landing.start, answer.direction, ray * 3, sun.maxSteps, answer)
        answer.blockedAt[ray] = at
        answer.seen += at === -1 ? 1 : 0
    }
}
