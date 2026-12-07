/**
 * What the 3D games share: an eye (where the camera is and what it sees), and a way to hand a box or a block's face
 * to `fillTriangle` in technique.ts. One thing is added to that page's steps: a triangle that reaches behind the
 * eye is cut at the near plane first, because a game's camera walks right up to walls.
 */
import { extractPlanes, lookAt, mat4, multiply, perspective } from '@cutaway/core'
import type { Mat4 } from '@cutaway/core'

import { PICTURE_PX } from './game.ts'
import type { Rgb } from './sprites.ts'
import { fillTriangle } from './technique.ts'
import type { Corner, FillOptions, Picture, Program, Tally } from './technique.ts'

/** The camera of a 3D game: its matrix for drawing, and the six planes of what it sees, for the engine's tests. */
export class Eye {
    readonly matrix: Mat4 = mat4()
    readonly planes = new Float32Array(24)
    x = 0
    y = 0
    z = 0
    readonly #view: Mat4 = mat4()
    readonly #projection: Mat4 = mat4()
    readonly nearM: number
    readonly farM: number
    readonly fovRad: number

    constructor(fovRad: number, nearM: number, farM: number) {
        this.fovRad = fovRad
        this.nearM = nearM
        this.farM = farM
        perspective(this.#projection, fovRad, PICTURE_PX.width / PICTURE_PX.height, nearM, farM, true)
    }

    lookFrom(x: number, y: number, z: number, atX: number, atY: number, atZ: number): void {
        this.x = x
        this.y = y
        this.z = z
        lookAt(this.#view, x, y, z, atX, atY, atZ)
        multiply(this.matrix, this.#projection, this.#view)
        extractPlanes(this.matrix, true, this.planes)
    }

    /** Distance in front of the eye, along the way it looks: what `w` is after the matrix. */
    ahead(x: number, y: number, z: number): number {
        const m = this.matrix
        return (m[3] ?? 0) * x + (m[7] ?? 0) * y + (m[11] ?? 0) * z + (m[15] ?? 0)
    }

    /** The frustum's twelve edges, as line segments into `out`, cut short at `drawToM`. Returns floats written. */
    writeLines(out: Float32Array, drawToM: number): number {
        // The view's own axes are the rows of the view matrix: right, up, and back (the camera looks along -back).
        const v = this.#view
        const tanY = Math.tan(this.fovRad / 2)
        const tanX = tanY * (PICTURE_PX.width / PICTURE_PX.height)
        // The four corners of the view at a distance of 1, then scaled to near and to `drawToM`.
        for (let k = 0; k < 4; k++) {
            const sx = (k === 1 || k === 2 ? 1 : -1) * tanX
            const sy = (k >= 2 ? 1 : -1) * tanY
            rays[k * 3] = (v[0] ?? 0) * sx + (v[1] ?? 0) * sy - (v[2] ?? 0)
            rays[k * 3 + 1] = (v[4] ?? 0) * sx + (v[5] ?? 0) * sy - (v[6] ?? 0)
            rays[k * 3 + 2] = (v[8] ?? 0) * sx + (v[9] ?? 0) * sy - (v[10] ?? 0)
        }
        let at = 0
        const put = (k: number, distanceM: number): void => {
            out[at++] = this.x + (rays[k * 3] ?? 0) * distanceM
            out[at++] = this.y + (rays[k * 3 + 1] ?? 0) * distanceM
            out[at++] = this.z + (rays[k * 3 + 2] ?? 0) * distanceM
        }
        for (let k = 0; k < 4; k++) {
            const next = (k + 1) % 4
            put(k, this.nearM)
            put(k, drawToM)
            put(k, drawToM)
            put(next, drawToM)
            put(k, this.nearM)
            put(next, this.nearM)
        }
        return at
    }
}

const rays = new Float32Array(12)

/** The sunlight every 3D game is lit by, coming from up and to one side. */
const SUN = normalize3(0.45, 0.8, 0.35)
const SKY_LIGHT = 0.42

function normalize3(x: number, y: number, z: number): readonly [number, number, number] {
    const length = Math.hypot(x, y, z)
    return [x / length, y / length, z / length]
}

/** How lit a face that points along (nx, ny, nz) is: a little from the sky everywhere, more where it faces the sun. */
export function sunOn(nx: number, ny: number, nz: number): number {
    return SKY_LIGHT + (1 - SKY_LIGHT) * Math.max(0, nx * SUN[0] + ny * SUN[1] + nz * SUN[2]) + ny * 0.08
}

/** Air: what far things fade into, and how far that takes. */
export interface Haze {
    readonly color: Rgb
    readonly nearM: number
    readonly farM: number
}

/** The program a 3D game's pixels run: the color its corners carry, blended across. */
export const carried: Program = (fragment, out) => {
    out[0] = fragment.r
    out[1] = fragment.g
    out[2] = fragment.b
}

const FILL: FillOptions = { depthTest: true, blend: true, perspective: true }

// Scratch, reused by every call: a polygon cut by the near plane has at most four corners.
const POLY_STRIDE = 7
const input = new Float32Array(3 * POLY_STRIDE)
const output = new Float32Array(4 * POLY_STRIDE)
const corners = [corner(), corner(), corner(), corner()] as const

function corner(): Corner {
    return { x: 0, y: 0, depth: 0, invW: 1, r: 1, g: 1, b: 1, nx: 0, ny: 1, nz: 0, u: 0, v: 0 }
}

/**
 * Put one point through the eye's matrix into `input` at slot `slot`, with its color faded by distance. Clip
 * space: x, y, z and w before the divide.
 */
function load(
    eye: Eye,
    slot: number,
    x: number,
    y: number,
    z: number,
    color: ArrayLike<number>,
    shade: number,
    haze: Haze,
): void {
    const m = eye.matrix
    const at = slot * POLY_STRIDE
    const w = (m[3] ?? 0) * x + (m[7] ?? 0) * y + (m[11] ?? 0) * z + (m[15] ?? 0)
    input[at] = (m[0] ?? 0) * x + (m[4] ?? 0) * y + (m[8] ?? 0) * z + (m[12] ?? 0)
    input[at + 1] = (m[1] ?? 0) * x + (m[5] ?? 0) * y + (m[9] ?? 0) * z + (m[13] ?? 0)
    input[at + 2] = (m[2] ?? 0) * x + (m[6] ?? 0) * y + (m[10] ?? 0) * z + (m[14] ?? 0)
    input[at + 3] = w
    const fade = Math.min(1, Math.max(0, (w - haze.nearM) / (haze.farM - haze.nearM)))
    for (let k = 0; k < 3; k++) {
        input[at + 4 + k] = (color[k] ?? 0) * shade * (1 - fade) + (haze.color[k] ?? 0) * fade
    }
}

/**
 * Cut the triangle in `input` at the near plane, where clip z is 0, and fill what is left: nothing, the same
 * triangle, or a four-sided piece as two triangles. `depthBias` pulls the pixels slightly nearer, so that a pass
 * drawn over a depth-only pass of the same triangles passes the depth test.
 */
function fillClipped(picture: Picture, depthBias: number, tally: Tally): void {
    let count = 0
    for (let i = 0; i < 3; i++) {
        const a = i * POLY_STRIDE
        const b = ((i + 1) % 3) * POLY_STRIDE
        const za = input[a + 2] ?? 0
        const zb = input[b + 2] ?? 0
        if (za >= 0) {
            for (let k = 0; k < POLY_STRIDE; k++) {
                output[count * POLY_STRIDE + k] = input[a + k] ?? 0
            }
            count += 1
        }
        if (za >= 0 !== zb >= 0) {
            const t = za / (za - zb)
            for (let k = 0; k < POLY_STRIDE; k++) {
                const from = input[a + k] ?? 0
                output[count * POLY_STRIDE + k] = from + ((input[b + k] ?? 0) - from) * t
            }
            count += 1
        }
    }
    if (count < 3) {
        return
    }
    for (let i = 0; i < count; i++) {
        const at = i * POLY_STRIDE
        const c = corners[i]
        if (c === undefined) {
            return
        }
        const w = Math.max(1e-6, output[at + 3] ?? 1)
        c.x = ((output[at] ?? 0) / w / 2 + 0.5) * picture.widthPx
        c.y = (0.5 - (output[at + 1] ?? 0) / w / 2) * picture.heightPx
        c.depth = (output[at + 2] ?? 0) / w - depthBias
        c.invW = 1 / w
        c.r = output[at + 4] ?? 0
        c.g = output[at + 5] ?? 0
        c.b = output[at + 6] ?? 0
    }
    fillTriangle(picture, corners[0], corners[1], corners[2], carried, FILL, tally)
    if (count === 4) {
        fillTriangle(picture, corners[0], corners[2], corners[3], carried, FILL, tally)
    }
}

/**
 * Draw a four-cornered face, given as twelve numbers from `quadAt` (x, y, z four times, counterclockwise seen
 * from outside),
 * facing along (nx, ny, nz), as two triangles.
 */
export function drawFace(
    picture: Picture,
    eye: Eye,
    quad: ArrayLike<number>,
    quadAt: number,
    normal: ArrayLike<number>,
    color: ArrayLike<number>,
    haze: Haze,
    tally: Tally,
    depthBias = 0,
): void {
    const shade = sunOn(normal[0] ?? 0, normal[1] ?? 0, normal[2] ?? 0)
    for (let half = 0; half < 2; half++) {
        // Corners 0, 1, 2, then 0, 2, 3.
        const q = half + 1
        const r = half + 2
        const a = quadAt
        const b = quadAt + q * 3
        const c = quadAt + r * 3
        load(eye, 0, quad[a] ?? 0, quad[a + 1] ?? 0, quad[a + 2] ?? 0, color, shade, haze)
        load(eye, 1, quad[b] ?? 0, quad[b + 1] ?? 0, quad[b + 2] ?? 0, color, shade, haze)
        load(eye, 2, quad[c] ?? 0, quad[c + 1] ?? 0, quad[c + 2] ?? 0, color, shade, haze)
        tally.vertices += 3
        fillClipped(picture, depthBias, tally)
    }
}

/** A box's six faces: which way each faces, and its corners as signs of the half sizes, counterclockwise. */
export const BOX_FACES = [
    { normal: [1, 0, 0], corners: [1, -1, 1, 1, -1, -1, 1, 1, -1, 1, 1, 1] },
    { normal: [-1, 0, 0], corners: [-1, -1, -1, -1, -1, 1, -1, 1, 1, -1, 1, -1] },
    { normal: [0, 1, 0], corners: [-1, 1, 1, 1, 1, 1, 1, 1, -1, -1, 1, -1] },
    { normal: [0, -1, 0], corners: [-1, -1, -1, 1, -1, -1, 1, -1, 1, -1, -1, 1] },
    { normal: [0, 0, 1], corners: [-1, -1, 1, 1, -1, 1, 1, 1, 1, -1, 1, 1] },
    { normal: [0, 0, -1], corners: [1, -1, -1, -1, -1, -1, -1, 1, -1, 1, 1, -1] },
] as const

const quad = new Float32Array(12)
const boxColor = new Float32Array(3)

/** Draw a box: its middle, its half sizes and its color. Faces that point away from the eye are not drawn. */
export function drawBox(
    picture: Picture,
    eye: Eye,
    box: ArrayLike<number>,
    at: number,
    haze: Haze,
    tally: Tally,
    depthBias = 0,
): void {
    const x = box[at] ?? 0
    const y = box[at + 1] ?? 0
    const z = box[at + 2] ?? 0
    const hx = box[at + 3] ?? 0
    const hy = box[at + 4] ?? 0
    const hz = box[at + 5] ?? 0
    boxColor[0] = box[at + 6] ?? 0
    boxColor[1] = box[at + 7] ?? 0
    boxColor[2] = box[at + 8] ?? 0
    for (const face of BOX_FACES) {
        const [nx, ny, nz] = face.normal
        // Facing away: is the eye behind the plane of this face? One comparison saves two triangles.
        const toEye = nx * (eye.x - x - nx * hx) + ny * (eye.y - y - ny * hy) + nz * (eye.z - z - nz * hz)
        if (toEye <= 0) {
            continue
        }
        for (let k = 0; k < 4; k++) {
            quad[k * 3] = x + (face.corners[k * 3] ?? 0) * hx
            quad[k * 3 + 1] = y + (face.corners[k * 3 + 1] ?? 0) * hy
            quad[k * 3 + 2] = z + (face.corners[k * 3 + 2] ?? 0) * hz
        }
        drawFace(picture, eye, quad, 0, face.normal, boxColor, haze, tally, depthBias)
    }
}

/** Fill the picture with a sky: a color at the top fading to another at the horizon, and far depth everywhere. */
export function clearToSky(picture: Picture, top: Rgb, horizon: Rgb): void {
    const { widthPx, heightPx, color, depth } = picture
    for (let y = 0; y < heightPx; y++) {
        const t = Math.min(1, y / (heightPx * 0.55))
        const r = top[0] + (horizon[0] - top[0]) * t
        const g = top[1] + (horizon[1] - top[1]) * t
        const b = top[2] + (horizon[2] - top[2]) * t
        for (let x = 0; x < widthPx; x++) {
            const at = y * widthPx + x
            color[at * 3] = r
            color[at * 3 + 1] = g
            color[at * 3 + 2] = b
            depth[at] = 1
        }
    }
}
