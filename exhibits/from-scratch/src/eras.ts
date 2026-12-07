import type { Mat4 } from '@cutaway/core'

import { fillModel, projectModel } from './mesh.ts'
import type { Model, Projected } from './mesh.ts'
import { checker, lightOn } from './programs.ts'
import type { Light, LightCount } from './programs.ts'
import { clearPicture, copySprite, createPicture, createTally, drawLine, fillTriangle } from './technique.ts'
import type { Picture, Program, Sprite, Tally } from './technique.ts'

/**
 * Five ways the same model has been drawn, each on the renderer in technique.ts and each at a picture size of its
 * day (a quarter of it, so the pixels can be seen). What changes from one to the next is where the work is done:
 * nothing is filled, then nothing is 3D, then the light is worked out once a triangle, once a vertex, once a pixel.
 *
 * The years are when each way of drawing reached living rooms and arcades, not when it was invented: lines on a
 * vector screen (1979), sprites (1985), flat triangles filled in software (1992), the first 3D cards, which lit
 * vertices and blended between them (1996), and programmable shaders, which light pixels (2001).
 */
export interface Era {
    readonly id: string
    readonly year: number
    readonly name: string
    readonly widthPx: number
    readonly heightPx: number
}

export const ERAS: readonly Era[] = [
    { id: 'lines', year: 1979, name: 'lines', widthPx: 160, heightPx: 120 },
    { id: 'sprites', year: 1985, name: 'sprites', widthPx: 64, heightPx: 48 },
    { id: 'flat', year: 1992, name: 'flat triangles', widthPx: 80, heightPx: 60 },
    { id: 'vertex', year: 1996, name: 'light per vertex', widthPx: 128, heightPx: 96 },
    { id: 'pixel', year: 2001, name: 'light per pixel', widthPx: 160, heightPx: 120 },
]

/** A sprite era keeps this many pictures of the model, one for each direction it can be seen from. */
export const SPRITE_TURNS = 8
/** The dark every era's screen starts from. */
const DARK = [0.012, 0.016, 0.03] as const
/** A vector screen's one color: green phosphor. */
const PHOSPHOR = [0.25, 1, 0.45] as const
/** How tight the highlight of the last era is, and how bright. */
const SHINE_POWER = 24
const SHINE = 0.5

const BLEND = { depthTest: true, blend: true, perspective: true } as const
const SWIM = { depthTest: true, blend: true, perspective: false } as const
const FLAT = { depthTest: false, blend: false, perspective: false } as const

export interface EraInputs {
    readonly model: Model
    readonly projected: Projected
    readonly camera: Mat4
    /** How far the model has turned on its stand. */
    readonly turnRad: number
    readonly light: Light
    /** Unit vector from the model towards the eye, for the highlight. */
    readonly toEye: readonly [number, number, number]
    /** Blend textures correctly across triangles that lean away. Off, they swim, as they did on some machines. */
    readonly perspective: boolean
}

const arriving = new Float32Array(3)
const flatColor = new Float32Array(3)
const flatProgram: Program = (_fragment, out) => {
    out.set(flatColor)
}

/** The sprites of the 1985 era: the model drawn in advance from eight sides. Made once, by the last era's method. */
export function drawSprites(inputs: EraInputs, widthPx: number, heightPx: number): Sprite[] {
    const sprites: Sprite[] = []
    for (let turn = 0; turn < SPRITE_TURNS; turn++) {
        const picture = createPicture(widthPx, heightPx)
        const turnRad = (turn / SPRITE_TURNS) * Math.PI * 2
        drawLit(picture, { ...inputs, turnRad, perspective: true }, createTally(), { lit: 0 }, false)
        // Wherever the model was drawn, depth is nearer than the far limit: that is the sprite's cover.
        const cover = new Uint8Array(widthPx * heightPx)
        for (let i = 0; i < cover.length; i++) {
            cover[i] = (picture.depth[i] ?? 1) < 1 ? 1 : 0
        }
        sprites.push({ widthPx, heightPx, color: picture.color, cover })
    }
    return sprites
}

/** What the two lit eras' programs read: set by `drawLit` before it fills. */
let litLight: Light | undefined
let litCount: LightCount = { lit: 0 }
/** The key light and the eye, halfway between: a surface facing that way mirrors the light into the eye. */
const half = new Float32Array(3)

/** 1996's program: the light already rides in the blended vertex colors. Only the texture is left to look up. */
const vertexLitProgram: Program = (fragment, out) => {
    const paint = checker(fragment.u, fragment.v)
    out[0] = fragment.r * paint
    out[1] = fragment.g * paint
    out[2] = fragment.b * paint
}

/** 2001's program: the light sum done again for every pixel, from the pixel's own blend of its corners' normals. */
const pixelLitProgram: Program = (fragment, out) => {
    if (litLight === undefined) {
        return
    }
    lightOn(litLight, fragment.nx, fragment.ny, fragment.nz, arriving)
    litCount.lit += 1
    const length = Math.hypot(fragment.nx, fragment.ny, fragment.nz) || 1
    const mirror = (fragment.nx * (half[0] ?? 0) + fragment.ny * (half[1] ?? 0) + fragment.nz * (half[2] ?? 0)) / length
    const shine = Math.max(0, mirror) ** SHINE_POWER * SHINE
    const paint = checker(fragment.u, fragment.v)
    out[0] = fragment.r * paint * (arriving[0] ?? 0) + shine
    out[1] = fragment.g * paint * (arriving[1] ?? 0) + shine
    out[2] = fragment.b * paint * (arriving[2] ?? 0) + shine
}

/** Light worked out per vertex (`perPixel` false: the light rides in the vertex colors) or per pixel. */
function drawLit(picture: Picture, inputs: EraInputs, tally: Tally, count: LightCount, perPixel: boolean): void {
    const { model, projected, light, toEye } = inputs
    clearPicture(picture, DARK[0], DARK[1], DARK[2])
    projectModel(model, inputs.camera, inputs.turnRad, picture, projected, tally)
    if (!perPixel) {
        // 1996: the light is a sum done once for each vertex, and the card blends the results across the triangle.
        for (let v = 0; v < model.vertexCount; v++) {
            const corner = projected.corners[v]
            if (corner === undefined) {
                continue
            }
            lightOn(light, corner.nx, corner.ny, corner.nz, arriving)
            count.lit += 1
            corner.r *= arriving[0] ?? 0
            corner.g *= arriving[1] ?? 0
            corner.b *= arriving[2] ?? 0
        }
    }
    litLight = light
    litCount = count
    const hx = light.dir[0] + toEye[0]
    const hy = light.dir[1] + toEye[1]
    const hz = light.dir[2] + toEye[2]
    const length = Math.hypot(hx, hy, hz) || 1
    half[0] = hx / length
    half[1] = hy / length
    half[2] = hz / length
    const program = perPixel ? pixelLitProgram : vertexLitProgram
    fillModel(model, projected, picture, program, inputs.perspective ? BLEND : SWIM, tally)
}

/** 1979: every edge of every triangle as a line. Nothing is filled, so nothing hides anything. */
function drawLines(picture: Picture, inputs: EraInputs, tally: Tally): void {
    const { model, projected } = inputs
    clearPicture(picture, DARK[0], DARK[1], DARK[2])
    projectModel(model, inputs.camera, inputs.turnRad, picture, projected, tally)
    for (let triangle = 0; triangle < model.triangleCount; triangle++) {
        for (let side = 0; side < 3; side++) {
            const from = model.indices[triangle * 3 + side] ?? 0
            const to = model.indices[triangle * 3 + ((side + 1) % 3)] ?? 0
            const a = projected.corners[from]
            const b = projected.corners[to]
            if (a === undefined || b === undefined || projected.ahead[from] === 0 || projected.ahead[to] === 0) {
                continue
            }
            drawLine(picture, a.x, a.y, b.x, b.y, PHOSPHOR[0], PHOSPHOR[1], PHOSPHOR[2], tally)
        }
    }
}

/** Scratch for the 1992 era's sort: triangle numbers, and how far each is. */
let order = new Uint16Array(0)
let farness = new Float32Array(0)

/**
 * 1992: triangles filled one flat color each, with the light worked out once a triangle. There is no depth to
 * test against (memory for it cost too much), so the triangles are sorted and drawn farthest first: sprites'
 * rule, applied to triangles.
 */
function drawFlat(picture: Picture, inputs: EraInputs, tally: Tally, count: LightCount): void {
    const { model, projected, light } = inputs
    clearPicture(picture, DARK[0], DARK[1], DARK[2])
    projectModel(model, inputs.camera, inputs.turnRad, picture, projected, tally)
    if (order.length !== model.triangleCount) {
        order = new Uint16Array(model.triangleCount)
        farness = new Float32Array(model.triangleCount)
    }
    for (let triangle = 0; triangle < model.triangleCount; triangle++) {
        let sum = 0
        for (let side = 0; side < 3; side++) {
            sum += projected.corners[model.indices[triangle * 3 + side] ?? 0]?.depth ?? 0
        }
        order[triangle] = triangle
        farness[triangle] = sum
    }
    order.sort((one, two) => (farness[two] ?? 0) - (farness[one] ?? 0))
    for (const triangle of order) {
        const ia = model.indices[triangle * 3] ?? 0
        const ib = model.indices[triangle * 3 + 1] ?? 0
        const ic = model.indices[triangle * 3 + 2] ?? 0
        const a = projected.corners[ia]
        const b = projected.corners[ib]
        const c = projected.corners[ic]
        if (a === undefined || b === undefined || c === undefined) {
            continue
        }
        if (projected.ahead[ia] === 0 || projected.ahead[ib] === 0 || projected.ahead[ic] === 0) {
            continue
        }
        lightOn(light, a.nx + b.nx + c.nx, a.ny + b.ny + c.ny, a.nz + b.nz + c.nz, arriving)
        count.lit += 1
        flatColor[0] = ((a.r + b.r + c.r) / 3) * (arriving[0] ?? 0)
        flatColor[1] = ((a.g + b.g + c.g) / 3) * (arriving[1] ?? 0)
        flatColor[2] = ((a.b + b.b + c.b) / 3) * (arriving[2] ?? 0)
        fillTriangle(picture, a, b, c, flatProgram, FLAT, tally)
    }
}

/**
 * Draw era number `era` into `picture`, which must be that era's size. `sprites` are the 1985 era's eight
 * pictures; the other eras ignore them.
 */
export function drawEra(
    era: number,
    picture: Picture,
    inputs: EraInputs,
    sprites: readonly Sprite[],
    tally: Tally,
    count: LightCount,
): void {
    const id = ERAS[era]?.id
    if (id === 'lines') {
        drawLines(picture, inputs, tally)
    } else if (id === 'sprites') {
        // 1985: no model at all at run time. Pick the picture drawn from nearest this side, and copy it.
        clearPicture(picture, DARK[0], DARK[1], DARK[2])
        const turns = Math.round((inputs.turnRad / (Math.PI * 2)) * SPRITE_TURNS)
        const sprite = sprites[((turns % SPRITE_TURNS) + SPRITE_TURNS) % SPRITE_TURNS]
        if (sprite !== undefined) {
            copySprite(picture, sprite, 0, 0, tally)
        }
    } else if (id === 'flat') {
        drawFlat(picture, inputs, tally, count)
    } else {
        drawLit(picture, inputs, tally, count, id === 'pixel')
    }
}
