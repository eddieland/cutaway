import { BOUNCE_LIGHT } from './bounce-town.ts'
import { hashCell, nextHash } from './hash.ts'
import { createWalkHit, walkRay } from './ray-walk.ts'
import type { RayCamera, RayTree } from './ray-walk.ts'

/**
 * A traced pixel with its light: the first ray's walk through the tree, then, from where it landed, rays towards
 * the sun that stop at anything (docs/ROADMAP.md, Track R; E5.7 uses it with no second ray, E5.8 with up to eight).
 * This is the reference in script. `gfx/ray-town.tsl.ts` is the same arithmetic in the fragment stage, in the same
 * order, and a capture counts the pixels where the two disagree.
 */

/** The most rays one pixel sends towards the sun. */
export const MAX_SHADOW_RAYS = 8

const f = Math.fround

export interface SunSettings {
    /** Towards the sun, and two directions square to it and to each other: the sun's face lies along these. */
    readonly sun: readonly [number, number, number]
    readonly across: readonly [number, number, number]
    readonly along: readonly [number, number, number]
    /** Half the sun's width, as a share of its distance. 0 is a point. */
    sunHalfWidth: number
    /** Rays a pixel sends towards the sun: 0 asks nothing and calls every surface lit. */
    shadowRays: number
    /** How far off the surface a ray to the sun starts. 0 starts on it, and the surface then shadows itself. */
    offsetM: number
    /** Steps a walk may take before it is cut off. */
    maxSteps: number
}

/** The sun's direction with the two that span its face, each rounded as a shader holds it. */
export function sunSettings(sun: readonly [number, number, number]): SunSettings {
    const length = Math.hypot(sun[0], sun[1], sun[2])
    const [x, y, z] = [sun[0] / length, sun[1] / length, sun[2] / length]
    // Across is level: the sun's direction turned a quarter turn about the vertical. Along is square to both.
    const level = Math.hypot(x, z)
    const across = [z / level, 0, -x / level] as const
    const along = [y * across[2], z * across[0] - x * across[2], -y * across[0]] as const
    return {
        sun: [f(x), f(y), f(z)],
        across: [f(across[0]), 0, f(across[2])],
        along: [f(along[0]), f(along[1]), f(along[2])],
        sunHalfWidth: 0,
        shadowRays: 1,
        offsetM: 0.01,
        maxSteps: 512,
    }
}

/** What one pixel found. One is reused for every pixel. */
export interface LitPixel {
    /** The box the first ray hit, or -1 for sky. */
    box: number
    /** Rays that reached the sun, 0 to `shadowRays`. */
    lit: number
    /** Box tests made by the first ray, and by all the pixel's rays. */
    firstTests: number
    tests: number
    /** Walks cut off for running out of steps. */
    ranOut: number
    /** The first ray: its direction and how far along it the hit is. */
    direction: Float32Array
    t: number
    /** Where the rays to the sun start, and the normal there. */
    start: Float32Array
    normal: Float32Array
    /** Per ray to the sun: its direction (xyz), and how far along it something stood in the way, or -1. */
    shadowDirection: Float32Array
    shadowT: Float32Array
}

export function createLitPixel(): LitPixel {
    return {
        box: -1,
        lit: 0,
        firstTests: 0,
        tests: 0,
        ranOut: 0,
        direction: new Float32Array(3),
        t: 0,
        start: new Float32Array(3),
        normal: new Float32Array(3),
        shadowDirection: new Float32Array(MAX_SHADOW_RAYS * 3),
        shadowT: new Float32Array(MAX_SHADOW_RAYS),
    }
}

const scratch = createWalkHit()

/** A hash as the shader turns it into a number from -1 to 1. */
export function signed(hash: number): number {
    return f(f(f(f(hash) * f(1 / 4294967296)) * 2) - 1)
}

/**
 * Where a ray landed and the wall it landed on: the wall of node `node`'s box that the point is nearest to. Writes
 * the wall's normal, and the point moved `offsetM` off the wall, which is where the next ray starts.
 */
export function landOn(
    tree: RayTree,
    node: number,
    ox: number,
    oy: number,
    oz: number,
    dx: number,
    dy: number,
    dz: number,
    t: number,
    offsetM: number,
    normal: Float32Array,
    start: Float32Array,
): void {
    const b = node * 6
    const point = [f(ox + f(dx * t)), f(oy + f(dy * t)), f(oz + f(dz * t))]
    let nearest = Infinity
    let axis = 0
    let sign = 1
    for (let a = 0; a < 3; a++) {
        const toMin = Math.abs(f((point[a] ?? 0) - (tree.bounds[b + a] ?? 0)))
        const toMax = Math.abs(f((point[a] ?? 0) - (tree.bounds[b + 3 + a] ?? 0)))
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
        normal[a] = n
        start[a] = f((point[a] ?? 0) + f(n * offsetM))
    }
}

/**
 * Trace pixel (px, py), counted from the picture's top left. `log`, if given, receives the first ray's walk
 * (see `walkRay`).
 */
export function traceLit(
    tree: RayTree,
    camera: RayCamera,
    px: number,
    py: number,
    settings: SunSettings,
    out: LitPixel,
    log: Int32Array | null = null,
): void {
    const { eye, forward, right, up } = camera
    const u = f(f(f(px + 0.5) * f(2 / camera.widthPx)) - 1)
    const v = f(1 - f(f(py + 0.5) * f(2 / camera.heightPx)))
    const dx = f(f(forward[0] + f(right[0] * u)) + f(up[0] * v))
    const dy = f(f(forward[1] + f(right[1] * u)) + f(up[1] * v))
    const dz = f(f(forward[2] + f(right[2] * u)) + f(up[2] * v))
    out.direction.set([dx, dy, dz])
    out.box = -1
    out.lit = 0
    out.ranOut = 0
    const hit = walkRay(tree, eye[0], eye[1], eye[2], dx, dy, dz, 1e9, false, settings.maxSteps, scratch, log)
    out.firstTests = scratch.tests
    out.tests = scratch.tests
    out.ranOut += scratch.ranOut ? 1 : 0
    out.t = scratch.t
    if (!hit) {
        return
    }
    out.box = tree.box[scratch.node] ?? -1

    landOn(tree, scratch.node, eye[0], eye[1], eye[2], dx, dy, dz, scratch.t, settings.offsetM, out.normal, out.start)

    // The second question, asked `shadowRays` times: from here, can this point of the sun be seen?
    const { sun, across, along } = settings
    const [sx = 0, sy = 0, sz = 0] = out.start
    for (let ray = 0; ray < settings.shadowRays; ray++) {
        const h0 = hashCell(ray + 1, px, py)
        const a = f(signed(h0) * settings.sunHalfWidth)
        const c = f(signed(nextHash(h0)) * settings.sunHalfWidth)
        const rx = f(f(sun[0] + f(across[0] * a)) + f(along[0] * c))
        const ry = f(f(sun[1] + f(across[1] * a)) + f(along[1] * c))
        const rz = f(f(sun[2] + f(across[2] * a)) + f(along[2] * c))
        const blocked = walkRay(tree, sx, sy, sz, rx, ry, rz, 1e9, true, settings.maxSteps, scratch)
        out.tests += scratch.tests
        out.ranOut += scratch.ranOut ? 1 : 0
        out.lit += blocked ? 0 : 1
        out.shadowDirection.set([rx, ry, rz], ray * 3)
        out.shadowT[ray] = blocked ? scratch.t : -1
    }
}

/** Bright light squeezed into the screen's range: twice the light is not twice as bright, and nothing clips. */
function squeeze(light: number): number {
    return light / (1 + light)
}

/**
 * The color of a wall at dusk: its own color times the light that reaches it. The sun's share is how squarely the
 * wall faces it times `sunShare`, the part of the sun that can be seen from there; the sky's is bluer on walls that
 * face up. Linear red, green and blue, 0 to 1.
 */
export function duskColor(
    albedo: Float32Array,
    box: number,
    normal: Float32Array,
    sun: readonly [number, number, number],
    sunShare: number,
    out: Float32Array,
): void {
    const { sunColor, zenith, horizon } = BOUNCE_LIGHT
    const [nx = 0, ny = 0, nz = 0] = normal
    const facing = Math.max(0, nx * sun[0] + ny * sun[1] + nz * sun[2]) * sunShare
    const skyward = ny * 0.5 + 0.5
    for (let c = 0; c < 3; c++) {
        const sky = (horizon[c] ?? 0) + ((zenith[c] ?? 0) - (horizon[c] ?? 0)) * skyward
        out[c] = squeeze((albedo[box * 3 + c] ?? 0) * ((sunColor[c] ?? 0) * facing + sky))
    }
}

/** The sky a ray ran off into: warm at the horizon, deep blue overhead. */
export function duskSky(direction: Float32Array, out: Float32Array): void {
    const { zenith, horizon } = BOUNCE_LIGHT
    const [dx = 0, dy = 0, dz = 0] = direction
    const upward = Math.max(0, dy / Math.hypot(dx, dy, dz))
    for (let c = 0; c < 3; c++) {
        out[c] = squeeze((horizon[c] ?? 0) + ((zenith[c] ?? 0) - (horizon[c] ?? 0)) * upward)
    }
}
