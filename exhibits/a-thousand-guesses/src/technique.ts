/**
 * E5.9 A Thousand Guesses: the technique.
 *
 * E5.8 asked two questions: what does this pixel see, and can that spot see the sun? A spot the
 * sun cannot see came out with only a flat wash of sky color, because the real answer is hard.
 * Light reaches that spot from everywhere: from the sky, from the sunlit wall across the square,
 * from the paving. Every direction above the surface brings some, and there is no end of
 * directions to ask.
 *
 * A path tracer does not ask them all. It asks one, picked at random, and takes the answer as
 * its guess. The guess is wrong. But the next guess is wrong differently, and the average of
 * many is right. That is the whole method:
 *
 *   guessDirection   a random direction off a surface, favoring the ones that matter
 *   leave            that direction, turned to stand on a particular wall
 *   followPath       land, ask the sun, pick a direction, go again: one guess for one pixel
 *   fold             add one more guess into a running average
 *   noiseBetween     how wrong the average still is, without knowing the right answer
 *
 * The walk through the tree is E5.7's (`walkRay`), the landing and the ray to the sun are E5.8's
 * (`landOn`, and the square sun), and they are not repeated here.
 *
 * A note on `fround`: a shader works in 32-bit floats and script in 64-bit ones. Where a ray's
 * direction is computed, each step is rounded to 32 bits in the shader's order, so that both
 * follow the same path and a capture can check it. And on `!`: TypeScript cannot prove a
 * typed-array index is in range, so reads are marked with `!`. It costs nothing at run time.
 */
import { BOUNCE_LIGHT, GUESS_SIDE, createWalkHit, hashCell, landOn, nextHash, walkRay } from '@cutaway/core'
import type { RayCamera, RayTree, SunSettings } from '@cutaway/core'

const f = Math.fround

/**
 * Step 1. A direction to guess in.
 *
 * `u` and `v` are two random numbers from 0 to 1. The result is a direction above a floor whose
 * "up" is +z. Not every direction is equally worth asking: light that arrives skimming the
 * surface lands spread thin, and light from straight above lands at full strength. So the
 * directions are not spread evenly over the dome. Take a point spread evenly over a flat disk
 * (`sqrt(u)` from the middle, at angle `v` of a turn), and lift it straight up onto the dome.
 * More of them end up near the top, in exactly the proportion that light counts for there. A
 * guess picked this way needs no weighting for its angle afterwards.
 *
 * The exhibit does not call this at every bounce. `core` works it out once for a table of 64 by
 * 64 pairs (`createGuesses`), and a hash picks an entry, because script and shader must read the
 * same 32-bit floats, and a sine does not come out the same on both.
 */
export function guessDirection(u: number, v: number, out: Float32Array, at = 0): void {
    const fromMiddle = Math.sqrt(u)
    const angle = 2 * Math.PI * v
    out[at] = fromMiddle * Math.cos(angle)
    out[at + 1] = fromMiddle * Math.sin(angle)
    out[at + 2] = Math.sqrt(1 - u)
}

/**
 * Step 2. The same direction, standing on a wall.
 *
 * Every wall here is the side of a box, so its normal points along x, y or z, one way or the
 * other. Turning the table's +z onto it is not a rotation that needs arithmetic: it is a choice
 * of which of the three numbers goes where, and one sign.
 */
export function leave(normal: Float32Array, guess: Float32Array, pick: number, out: Float32Array): void {
    const gx = guess[pick * 4]!
    const gy = guess[pick * 4 + 1]!
    const gz = guess[pick * 4 + 2]!
    if (normal[0] !== 0) {
        out.set([f(normal[0]! * gz), gx, gy])
    } else if (normal[1] === 0) {
        out.set([gx, gy, f(normal[2]! * gz)])
    } else {
        out.set([gy, f(normal[1]! * gz), gx])
    }
}

/** What one path found. */
export interface Guess {
    /** The light it brought back: red, green, blue. */
    light: Float32Array
    /** Surfaces it landed on, and per landing the box and whether the sun was seen from there. */
    hits: number
    box: Int32Array
    sawSun: Uint8Array
}

export function createGuess(mostBounces: number): Guess {
    return {
        light: new Float32Array(3),
        hits: 0,
        box: new Int32Array(mostBounces + 1),
        sawSun: new Uint8Array(mostBounces + 1),
    }
}

const hit = createWalkHit()
const normal = new Float32Array(3)
const start = new Float32Array(3)
const direction = new Float32Array(3)
const keeps = new Float32Array(3)

/** A hash as a number from -1 to 1. */
function signed(hash: number): number {
    return f(f(f(f(hash) * f(1 / 4294967296)) * 2) - 1)
}

/**
 * Step 3. One path: one guess at the light reaching pixel (px, py).
 *
 * Start at the camera. Then, at most `bounces` + 1 times:
 *
 *   1. Walk the ray. If it finds nothing, it has reached the sky: add the sky's light and stop.
 *   2. It landed on a box. Ask the sun from there, as E5.8 does. If the sun is seen, add the
 *      sunlight that wall sends back towards where the ray came from.
 *   3. Pick a direction off the wall and go again from 1. Whatever that ray finds is light
 *      arriving at this wall from that direction: this wall's share of the answer.
 *
 * `keeps` is the bookkeeping that makes "add" correct. A surface sends on only its own color's
 * share of the light that reaches it: a red wall keeps red and loses most of the green and
 * blue. So light found after two walls is multiplied by both walls' colors before it counts.
 * That is how the paving near the red wall turns red: paths that leave the paving, land on the
 * sunlit wall and find the sun there bring back sunlight times red times the paving's gray.
 *
 * `sample` is which guess this is. It goes into the hash with the pixel and the bounce, so
 * guess 7 of a pixel is always the same path, and guess 8 a different one.
 */
export function followPath(
    tree: RayTree,
    albedo: Float32Array,
    camera: RayCamera,
    px: number,
    py: number,
    sample: number,
    bounces: number,
    sun: SunSettings,
    guesses: Float32Array,
    out: Guess,
): void {
    // The first ray: from the eye through the middle of the pixel, as in E5.6.
    const u = f(f(f(px + 0.5) * f(2 / camera.widthPx)) - 1)
    const v = f(1 - f(f(py + 0.5) * f(2 / camera.heightPx)))
    const { forward, right, up } = camera
    direction.set([
        f(f(forward[0] + f(right[0] * u)) + f(up[0] * v)),
        f(f(forward[1] + f(right[1] * u)) + f(up[1] * v)),
        f(f(forward[2] + f(right[2] * u)) + f(up[2] * v)),
    ])
    start.set(camera.eye)
    out.light.fill(0)
    out.hits = 0
    keeps.fill(1)

    for (let bounce = 0; bounce <= bounces; bounce++) {
        const [ox, oy, oz] = [start[0]!, start[1]!, start[2]!]
        const [dx, dy, dz] = [direction[0]!, direction[1]!, direction[2]!]
        if (!walkRay(tree, ox, oy, oz, dx, dy, dz, 1e9, false, sun.maxSteps, hit)) {
            // The sky: warm at the horizon, deep blue overhead.
            const climb = Math.sqrt(Math.max(0, dy / Math.hypot(dx, dy, dz)))
            for (let c = 0; c < 3; c++) {
                const sky = BOUNCE_LIGHT.horizon[c]! + (BOUNCE_LIGHT.zenith[c]! - BOUNCE_LIGHT.horizon[c]!) * climb
                out.light[c] = out.light[c]! + keeps[c]! * sky
            }
            return
        }
        const box = tree.box[hit.node]!
        landOn(tree, hit.node, ox, oy, oz, dx, dy, dz, hit.t, sun.offsetM, normal, start)

        // Ask the sun: one ray, at a point of the sun's face this guess's hash picks.
        const first = hashCell(sample * 8 + bounce + 1, px, py)
        const second = nextHash(first)
        const a = f(signed(first) * sun.sunHalfWidth)
        const c = f(signed(second) * sun.sunHalfWidth)
        const sx = f(f(sun.sun[0] + f(sun.across[0] * a)) + f(sun.along[0] * c))
        const sy = f(f(sun.sun[1] + f(sun.across[1] * a)) + f(sun.along[1] * c))
        const sz = f(f(sun.sun[2] + f(sun.across[2] * a)) + f(sun.along[2] * c))
        const shaded = walkRay(tree, start[0]!, start[1]!, start[2]!, sx, sy, sz, 1e9, true, sun.maxSteps, hit)
        // How squarely the wall faces the sun. Spread over the dome a matte wall sends light into: divide by pi.
        const facing = Math.max(0, normal[0]! * sun.sun[0] + normal[1]! * sun.sun[1] + normal[2]! * sun.sun[2])
        for (let k = 0; k < 3; k++) {
            const own = albedo[box * 3 + k]!
            if (!shaded) {
                out.light[k] = out.light[k]! + keeps[k]! * own * ((BOUNCE_LIGHT.sunColor[k]! * facing) / Math.PI)
            }
            keeps[k] = keeps[k]! * own
        }
        out.box[out.hits] = box
        out.sawSun[out.hits] = shaded ? 0 : 1
        out.hits += 1

        // Go again, in a direction a third hash picks from the table.
        leave(normal, guesses, nextHash(second) % (GUESS_SIDE * GUESS_SIDE), direction)
    }
}

/**
 * Step 4. Fold one more guess into the average.
 *
 * `average` holds the mean of `count` guesses. The mean of `count` + 1 is the old mean moved a
 * `1 / (count + 1)` share of the way towards the new guess. Nothing else is kept: not the sum,
 * not the guesses. On the GPU this is one draw that reads the old average and writes the new.
 *
 * Break it: always use a share of 1. The average is then just the last guess, and the picture
 * never settles.
 */
export function fold(average: Float32Array, at: number, count: number, light: Float32Array): void {
    const share = 1 / (count + 1)
    for (let c = 0; c < 3; c++) {
        average[at + c] = average[at + c]! + (light[c]! - average[at + c]!) * share
    }
}

/**
 * Step 5. How wrong is the picture still?
 *
 * Nobody has the finished picture to compare with. But keep two averages instead of one, the
 * even-numbered guesses in one and the odd-numbered in the other. Both are honest pictures of
 * the same scene made from different guesses, so where they differ, the difference is noise.
 * This is the mean difference over all pixels, in whatever units `brightness` gives.
 *
 * It falls slowly. Four times the guesses halves it: to see half the grain costs four times
 * the rays, and that is why 1, 4, 16, 64, 256 is the scale to watch.
 */
export function noiseBetween(
    even: Float32Array,
    odd: Float32Array,
    brightness: (light: Float32Array, at: number) => number,
): number {
    let sum = 0
    for (let at = 0; at < even.length; at += 3) {
        sum += Math.abs(brightness(even, at) - brightness(odd, at))
    }
    return sum / (even.length / 3)
}
