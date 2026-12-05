/**
 * E5.6 One Ray: the technique.
 *
 * Every other exhibit draws by taking each triangle and asking which pixels it covers. This one
 * goes the other way. It takes each pixel and asks one question: looking out through this pixel,
 * what is the nearest thing along the line? The line is a ray. The picture is the answers.
 *
 * The world here is boxes: E5.4's square, as its light bake sees it. Four steps:
 *
 *   pixelRay   the ray that leaves the eye through one pixel
 *   hitBox     where a ray enters one box, if it does
 *   traceRay   ask every box, and keep the nearest
 *   shade      the color of what was found
 *
 * The fragment shader in one-ray.tsl.ts is these same four steps, run for every pixel at once.
 * This file is the reference: the rays the observer shows are traced here, and a capture counts
 * the pixels where the shader's answer is not this file's.
 *
 * Two notes on the arithmetic. `f` rounds a number to 32 bits, which is all a shader has: where
 * the two have to agree on which box is nearest, the sums here are rounded as the shader's are,
 * in the same order. And `!` after an array read means "this index exists": TypeScript cannot
 * prove it, and it costs nothing at run time.
 */
import { BOUNCE_GROUND_ALBEDO, BOUNCE_LIGHT } from '@cutaway/core'
import type { BoxWorld, RayCamera } from '@cutaway/core'

const f = Math.fround

/** The boxes a ray can meet. Box 0 is the ground, a wide slab; the rest stand on it. */
export interface BoxScene {
    readonly count: number
    /** xyz per box. */
    readonly min: Float32Array
    readonly max: Float32Array
    /** Linear RGB per box: the share of light it sends back. */
    readonly color: Float32Array
}

/** The ground's slab reaches this far past the boxes, and is this thick. */
const GROUND_MARGIN_M = 3
const GROUND_THICK_M = 0.5
/** Street clutter lower than this is left out: hundreds of crates would be asked about and add nothing to see. */
const MIN_HEIGHT_M = 1.2

/**
 * The part of a town of boxes within `radiusM` of (x, z), with the ground under it as one more box. A few dozen
 * boxes, on purpose: this exhibit asks every box for every ray, and E5.7 is about what to do when that is too many.
 */
export function boxesNear(world: BoxWorld, x: number, z: number, radiusM: number): BoxScene {
    const kept: number[] = []
    for (let box = 0; box < world.count; box++) {
        const centerX = (world.min[box * 3]! + world.max[box * 3]!) / 2
        const centerZ = (world.min[box * 3 + 2]! + world.max[box * 3 + 2]!) / 2
        const tall = world.max[box * 3 + 1]! >= MIN_HEIGHT_M
        if (tall && Math.hypot(centerX - x, centerZ - z) <= radiusM) {
            kept.push(box)
        }
    }
    // The last box of the world is the red wall, and it goes first here. The order boxes are asked in must not
    // matter, and with the wall asked early the break-it switch shows what happens when it does.
    kept.reverse()
    const count = kept.length + 1
    const scene: BoxScene = {
        count,
        min: new Float32Array(count * 3),
        max: new Float32Array(count * 3),
        color: new Float32Array(count * 3),
    }
    const reach = radiusM + GROUND_MARGIN_M
    scene.min.set([x - reach, -GROUND_THICK_M, z - reach])
    scene.max.set([x + reach, 0, z + reach])
    scene.color.set(BOUNCE_GROUND_ALBEDO)
    kept.forEach((box, at) => {
        scene.min.set(world.min.subarray(box * 3, box * 3 + 3), (at + 1) * 3)
        scene.max.set(world.max.subarray(box * 3, box * 3 + 3), (at + 1) * 3)
        scene.color.set(world.albedo.subarray(box * 3, box * 3 + 3), (at + 1) * 3)
    })
    return scene
}

/** A ray: where it starts and which way it goes. The direction is not unit length; nothing needs it to be. */
export interface Ray {
    ox: number
    oy: number
    oz: number
    dx: number
    dy: number
    dz: number
}

export function createRay(): Ray {
    return { ox: 0, oy: 0, oz: 0, dx: 0, dy: 0, dz: -1 }
}

/**
 * Step 1. The ray through a pixel.
 *
 * Picture the screen as a window one meter in front of the eye. `forward` points at its middle;
 * `right` and `up` reach from the middle to its right and top edges. A pixel's center, as two
 * numbers from -1 to 1 across and up the window, picks a point on it, and the ray goes from the
 * eye through that point. Pixel (0, 0) is the top left.
 */
export function pixelRay(camera: RayCamera, px: number, py: number, ray: Ray): void {
    const u = f(f(f(px + 0.5) * f(2 / camera.widthPx)) - 1)
    const v = f(1 - f(f(py + 0.5) * f(2 / camera.heightPx)))
    ray.ox = camera.eye[0]
    ray.oy = camera.eye[1]
    ray.oz = camera.eye[2]
    ray.dx = f(f(camera.forward[0] + f(camera.right[0] * u)) + f(camera.up[0] * v))
    ray.dy = f(f(camera.forward[1] + f(camera.right[1] * u)) + f(camera.up[1] * v))
    ray.dz = f(f(camera.forward[2] + f(camera.right[2] * u)) + f(camera.up[2] * v))
}

/**
 * Step 2. One ray against one box.
 *
 * A box is the space between three pairs of walls: left and right, floor and roof, front and
 * back. Along the ray, find where it passes each pair: it goes in through one wall and out through
 * the other. The ray is inside the box only while it is between all three pairs at once, which is
 * from the latest of the three ways in to the earliest of the three ways out. If the latest way in
 * comes after the earliest way out, it was never inside all three together: a miss.
 *
 * Returns how far along the ray the box begins, in lengths of the ray's direction, or Infinity for
 * a miss. A ray that starts inside the box is in it from 0.
 */
export function hitBox(scene: BoxScene, box: number, ray: Ray): number {
    const b = box * 3
    const x0 = f(f(scene.min[b]! - ray.ox) * f(1 / ray.dx))
    const x1 = f(f(scene.max[b]! - ray.ox) * f(1 / ray.dx))
    const y0 = f(f(scene.min[b + 1]! - ray.oy) * f(1 / ray.dy))
    const y1 = f(f(scene.max[b + 1]! - ray.oy) * f(1 / ray.dy))
    const z0 = f(f(scene.min[b + 2]! - ray.oz) * f(1 / ray.dz))
    const z1 = f(f(scene.max[b + 2]! - ray.oz) * f(1 / ray.dz))
    const wayIn = Math.max(Math.min(x0, x1), Math.min(y0, y1), Math.min(z0, z1))
    const wayOut = Math.min(Math.max(x0, x1), Math.max(y0, y1), Math.max(z0, z1))
    // A box wholly behind the eye has its way out behind the eye too.
    return wayIn <= wayOut && wayOut >= 0 ? Math.max(wayIn, 0) : Infinity
}

/** What a ray found. One is reused for every ray. */
export interface RayAnswer {
    /** The box, or -1 for the sky. */
    box: number
    /** How far along the ray. */
    t: number
    /** Boxes asked. */
    tests: number
}

export function createRayAnswer(): RayAnswer {
    return { box: -1, t: Infinity, tests: 0 }
}

/**
 * Step 3. The question: what is the nearest thing along this ray?
 *
 * Ask every box, and remember the one that begins soonest. That is all. It is the depth test of
 * every other exhibit, done here in the open: a nearer answer replaces a farther one.
 *
 * `nearestWins` is the break-it switch. Off, a box that is hit replaces whatever was found before
 * it, near or far, so the picture shows whichever box happens to be last in the list.
 */
export function traceRay(scene: BoxScene, ray: Ray, nearestWins: boolean, answer: RayAnswer): void {
    answer.box = -1
    answer.t = Infinity
    answer.tests = 0
    for (let box = 0; box < scene.count; box++) {
        answer.tests += 1
        const t = hitBox(scene, box, ray)
        if (t !== Infinity && (t < answer.t || !nearestWins)) {
            answer.t = t
            answer.box = box
        }
    }
}

/** Which way the surface faces where a ray met a box: the wall of the box the point lies on. Writes x, y, z. */
export function normalAt(scene: BoxScene, ray: Ray, answer: RayAnswer, out: Float32Array): void {
    const point = [ray.ox + ray.dx * answer.t, ray.oy + ray.dy * answer.t, ray.oz + ray.dz * answer.t]
    let nearest = Infinity
    out.fill(0)
    for (let axis = 0; axis < 3; axis++) {
        const toMin = Math.abs(point[axis]! - scene.min[answer.box * 3 + axis]!)
        const toMax = Math.abs(point[axis]! - scene.max[answer.box * 3 + axis]!)
        if (Math.min(toMin, toMax) < nearest) {
            nearest = Math.min(toMin, toMax)
            out.fill(0)
            out[axis] = toMin < toMax ? -1 : 1
        }
    }
}

/**
 * Step 4. The color of what was found.
 *
 * A box sends back its own color times the light that reaches the wall that was hit: the low sun,
 * by how squarely the wall faces it, and the sky, bluer on walls that face up. No ray is sent to
 * ask whether the sun can really be seen from there, so nothing has a shadow: that second question
 * is E5.8's. A ray that found nothing shows the sky it ran off into.
 *
 * Writes linear red, green and blue from 0 to 1.
 */
export function shade(scene: BoxScene, ray: Ray, answer: RayAnswer, out: Float32Array): void {
    const { zenith, horizon } = BOUNCE_LIGHT
    if (answer.box === -1) {
        const up = Math.max(0, ray.dy / Math.hypot(ray.dx, ray.dy, ray.dz))
        for (let c = 0; c < 3; c++) {
            out[c] = squeeze(horizon[c]! + (zenith[c]! - horizon[c]!) * up)
        }
        return
    }
    normalAt(scene, ray, answer, out)
    wallColor(scene, answer.box, out[0]!, out[1]!, out[2]!, out)
}

/** The color of one wall of a box, facing (nx, ny, nz). The observer's view of the boxes is painted with it too. */
export function wallColor(scene: BoxScene, box: number, nx: number, ny: number, nz: number, out: Float32Array): void {
    const { sun, sunColor, zenith, horizon } = BOUNCE_LIGHT
    const facing = Math.max(0, nx * sun[0] + ny * sun[1] + nz * sun[2])
    const skyward = ny * 0.5 + 0.5
    for (let c = 0; c < 3; c++) {
        const light = sunColor[c]! * facing + horizon[c]! + (zenith[c]! - horizon[c]!) * skyward
        out[c] = squeeze(scene.color[box * 3 + c]! * light)
    }
}

/** Bright light squeezed into the screen's range: twice the light is not twice as bright, and nothing clips. */
export function squeeze(light: number): number {
    return light / (1 + light)
}
