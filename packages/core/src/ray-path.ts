import { BOUNCE_LIGHT } from './bounce-town.ts'
import { hashCell, nextHash } from './hash.ts'
import { landOn, signed } from './ray-light.ts'
import type { SunSettings } from './ray-light.ts'
import { createWalkHit, walkRay } from './ray-walk.ts'
import type { RayCamera, RayTree } from './ray-walk.ts'

/**
 * One path of a path tracer (docs/ROADMAP.md, Track R, E5.9). A ray leaves the camera and lands; from there one ray
 * asks the sun, as E5.8's do, and one more leaves in a direction chosen by a hash, lands somewhere else, and asks
 * again. What the path brings back is one guess at the light reaching the pixel. This is the reference in script;
 * `gfx/ray-path.tsl.ts` is the same path in the fragment stage, and a capture counts the pixels where the two
 * landed on different boxes.
 */

/** The most times a path leaves a surface. */
export const PATH_MAX_BOUNCES = 4
/** The directions a path may leave a surface in: a table this many across and down. */
export const GUESS_SIDE = 64
/**
 * Light is multiplied by this before it is shown. A matte surface sends back its color's share of what arrives
 * spread over a hemisphere, which divides by pi; this puts a sunlit wall back where E5.8 shows it.
 */
export const PATH_EXPOSURE = Math.PI

const f = Math.fround

/**
 * The table of directions, four floats each (x, y, z and nothing): `GUESS_SIDE` squared of them about +z, more of
 * them near +z than near the horizon, in proportion to how squarely light from there lands on the surface. So a
 * path that picks one evenly has already weighed the light by its angle, and only the surface's color is left to
 * multiply by.
 *
 * A table, and not the formula worked out at each bounce, because the formula has a sine, a cosine and a square
 * root, and those are where script and a shader differ in the last bit. Both read the same 32-bit floats from
 * here, and a box's wall faces along an axis, so turning +z onto the wall is a matter of which number goes where.
 */
export function createGuesses(): Float32Array {
    const guesses = new Float32Array(GUESS_SIDE * GUESS_SIDE * 4)
    for (let n = 0; n < GUESS_SIDE * GUESS_SIDE; n++) {
        const u = ((n % GUESS_SIDE) + 0.5) / GUESS_SIDE
        const v = (Math.floor(n / GUESS_SIDE) + 0.5) / GUESS_SIDE
        // An even spread over a disk, lifted onto the dome above it.
        const radius = Math.sqrt(u)
        const angle = 2 * Math.PI * v
        guesses.set([radius * Math.cos(angle), radius * Math.sin(angle), Math.sqrt(1 - u)], n * 4)
    }
    return guesses
}

/** What one path found. One is reused for every path. */
export interface TracedPath {
    /** The light it brought back: linear red, green and blue, before `PATH_EXPOSURE`. */
    light: Float32Array
    /** Surfaces it landed on, 0 to `PATH_MAX_BOUNCES` + 1. */
    hits: number
    /** Per landing: the box, whether the ray to the sun arrived, and where the landing is (xyz). */
    box: Int32Array
    lit: Uint8Array
    points: Float32Array
    /** Whether its last ray went off into the sky, and that ray's direction. */
    escaped: boolean
    away: Float32Array
    /** Walks cut off for running out of steps. */
    ranOut: number
}

export function createTracedPath(): TracedPath {
    return {
        light: new Float32Array(3),
        hits: 0,
        box: new Int32Array(PATH_MAX_BOUNCES + 1),
        lit: new Uint8Array(PATH_MAX_BOUNCES + 1),
        points: new Float32Array((PATH_MAX_BOUNCES + 1) * 3),
        escaped: false,
        away: new Float32Array(3),
        ranOut: 0,
    }
}

const scratch = createWalkHit()
const normal = new Float32Array(3)
const start = new Float32Array(3)
const through = new Float32Array(3)

/** The sky along a direction: the horizon's color level, the zenith's straight up. As the probes of E5.4 see it. */
function sky(dx: number, dy: number, dz: number, channel: number): number {
    const { zenith, horizon } = BOUNCE_LIGHT
    const up = Math.sqrt(Math.max(0, dy / Math.hypot(dx, dy, dz)))
    return (horizon[channel] ?? 0) + ((zenith[channel] ?? 0) - (horizon[channel] ?? 0)) * up
}

/**
 * Trace path number `sample` of pixel (px, py), counted from the picture's top left, leaving a surface at most
 * `bounces` times. `albedo` is each box's color. `settings.shadowRays` is not read: a landing asks the sun once.
 */
export function tracePath(
    tree: RayTree,
    albedo: Float32Array,
    camera: RayCamera,
    px: number,
    py: number,
    sample: number,
    bounces: number,
    settings: SunSettings,
    guesses: Float32Array,
    out: TracedPath,
): void {
    const { eye, forward, right, up } = camera
    const { sun, across, along } = settings
    const { sunColor } = BOUNCE_LIGHT
    const u = f(f(f(px + 0.5) * f(2 / camera.widthPx)) - 1)
    const v = f(1 - f(f(py + 0.5) * f(2 / camera.heightPx)))
    let dx = f(f(forward[0] + f(right[0] * u)) + f(up[0] * v))
    let dy = f(f(forward[1] + f(right[1] * u)) + f(up[1] * v))
    let dz = f(f(forward[2] + f(right[2] * u)) + f(up[2] * v))
    let [ox, oy, oz] = eye
    out.light.fill(0)
    out.hits = 0
    out.escaped = false
    out.ranOut = 0
    // How much of the light found from here on reaches the camera: each surface on the way keeps some.
    through.fill(1)

    for (let bounce = 0; bounce <= bounces; bounce++) {
        const hit = walkRay(tree, ox, oy, oz, dx, dy, dz, 1e9, false, settings.maxSteps, scratch)
        out.ranOut += scratch.ranOut ? 1 : 0
        if (!hit) {
            // The sky: the path ends, with the sky's light.
            out.escaped = true
            out.away.set([dx, dy, dz])
            for (let c = 0; c < 3; c++) {
                out.light[c] = (out.light[c] ?? 0) + (through[c] ?? 0) * sky(dx, dy, dz, c)
            }
            return
        }
        const box = tree.box[scratch.node] ?? 0
        landOn(tree, scratch.node, ox, oy, oz, dx, dy, dz, scratch.t, settings.offsetM, normal, start)
        const [sx = 0, sy = 0, sz = 0] = start
        const [nx = 0, ny = 0, nz = 0] = normal

        // Ask the sun, at a point of it this path's own hash picks.
        const h0 = hashCell(sample * 8 + bounce + 1, px, py)
        const h1 = nextHash(h0)
        const a = f(signed(h0) * settings.sunHalfWidth)
        const c = f(signed(h1) * settings.sunHalfWidth)
        const rx = f(f(sun[0] + f(across[0] * a)) + f(along[0] * c))
        const ry = f(f(sun[1] + f(across[1] * a)) + f(along[1] * c))
        const rz = f(f(sun[2] + f(across[2] * a)) + f(along[2] * c))
        const blocked = walkRay(tree, sx, sy, sz, rx, ry, rz, 1e9, true, settings.maxSteps, scratch)
        out.ranOut += scratch.ranOut ? 1 : 0
        const facing = Math.max(0, nx * sun[0] + ny * sun[1] + nz * sun[2])
        for (let channel = 0; channel < 3; channel++) {
            const own = albedo[box * 3 + channel] ?? 0
            if (!blocked) {
                const sunlight = ((sunColor[channel] ?? 0) * facing) / Math.PI
                out.light[channel] = (out.light[channel] ?? 0) + (through[channel] ?? 0) * own * sunlight
            }
            through[channel] = (through[channel] ?? 0) * own
        }
        out.box[out.hits] = box
        out.lit[out.hits] = blocked ? 0 : 1
        out.points.set(start, out.hits * 3)
        out.hits += 1

        // Go again: a direction from the table, with the table's +z turned onto this wall.
        const pick = nextHash(h1) % (GUESS_SIDE * GUESS_SIDE)
        const gx = guesses[pick * 4] ?? 0
        const gy = guesses[pick * 4 + 1] ?? 0
        const gz = guesses[pick * 4 + 2] ?? 0
        if (nx === 0 && ny === 0) {
            dx = gx
            dy = gy
            dz = f(nz * gz)
        } else if (nx === 0) {
            dx = gy
            dy = f(ny * gz)
            dz = gx
        } else {
            dx = f(nx * gz)
            dy = gx
            dz = gy
        }
        ox = sx
        oy = sy
        oz = sz
    }
}

/** How bright a color is to the eye, after the squeeze every traced picture gets: 0 to 1. */
export function shownBrightness(light: ArrayLike<number>, at = 0): number {
    let sum = 0
    const weights = [0.2126, 0.7152, 0.0722]
    for (let c = 0; c < 3; c++) {
        const exposed = (light[at + c] ?? 0) * PATH_EXPOSURE
        sum += (weights[c] ?? 0) * (exposed / (1 + exposed))
    }
    return sum
}
