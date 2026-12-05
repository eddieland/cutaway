import type { Program } from './technique.ts'

/**
 * The small programs the hall's screens run for each pixel, in script. Each has a twin in specimen.tsl.ts or ball.tsl.ts that the
 * graphics card runs: the same sums, written as a shader.
 */

/** The hall's light rig as plain numbers: a warm key light from one direction, and a fill from sky and ground. */
export interface Light {
    /** Unit vector towards the key light. */
    readonly dir: readonly [number, number, number]
    readonly key: readonly [number, number, number]
    readonly sky: readonly [number, number, number]
    readonly ground: readonly [number, number, number]
}

/** How many times a program worked out the light. Where that sum is done is what fifty years of hardware moved. */
export interface LightCount {
    lit: number
}

/** The stage's key light is this much brighter than its color says (gfx/stage.tsl.ts, `lit`). */
const KEY_GAIN = 1.25
/** The Shaders room's vertex program: a sway that grows with height. Per meter, per second, and how far. */
export const WAVE = { perM: 3, perS: 2.2, reachM: 0.09 } as const

/** Where the sway moves a vertex at height `y`: the shift along x. specimen.tsl.ts has the same line. */
export function swayAt(y: number, timeS: number): number {
    return Math.sin(y * WAVE.perM + timeS * WAVE.perS) * y * WAVE.reachM
}

/** The cartoon program rounds light to this many steps. */
export const BANDS = 3
/** Squares across the floor tile. */
export const CHECKER_SQUARES = 6
/** How dark the checkerboard's dark squares are. */
export const CHECKER_DARK = 0.42

/** The floor's texture: a checkerboard, as a function of where on the tile. 1 on light squares. */
export function checker(u: number, v: number): number {
    const square = Math.floor(u * CHECKER_SQUARES) + Math.floor(v * CHECKER_SQUARES)
    return square % 2 === 0 ? 1 : CHECKER_DARK
}

/**
 * The light arriving on a surface that faces (nx, ny, nz): the key light by how squarely the surface faces it,
 * plus a fill that runs from the ground's color underneath to the sky's on top. Written into `out`.
 */
export function lightOn(light: Light, nx: number, ny: number, nz: number, out: Float32Array): void {
    const length = Math.hypot(nx, ny, nz) || 1
    const facing = Math.max(0, (nx * light.dir[0] + ny * light.dir[1] + nz * light.dir[2]) / length) * KEY_GAIN
    const up = ny / length / 2 + 0.5
    for (let k = 0; k < 3; k++) {
        const fill = (light.ground[k] ?? 0) + ((light.sky[k] ?? 0) - (light.ground[k] ?? 0)) * up
        out[k] = (light.key[k] ?? 0) * facing + fill
    }
}

export const PROGRAM_NAMES = ['color', 'normal', 'light', 'bands'] as const
export type ProgramName = (typeof PROGRAM_NAMES)[number]

const arriving = new Float32Array(3)

/** Light rounded up to the next of a few steps. */
function banded(light: number): number {
    return Math.ceil(light * BANDS) / BANDS
}

/** The fragment programs of the Shaders room, by name. `count` is told each time one works out the light. */
export function createPrograms(light: Light, count: LightCount): Record<ProgramName, Program> {
    return {
        // What the vertices carried, and the floor's texture: no light at all.
        color(fragment, out) {
            const paint = checker(fragment.u, fragment.v)
            out[0] = fragment.r * paint
            out[1] = fragment.g * paint
            out[2] = fragment.b * paint
        },
        // The way the surface faces, shown as a color: x is red, y is green, z is blue.
        normal(fragment, out) {
            const length = Math.hypot(fragment.nx, fragment.ny, fragment.nz) || 1
            out[0] = fragment.nx / length / 2 + 0.5
            out[1] = fragment.ny / length / 2 + 0.5
            out[2] = fragment.nz / length / 2 + 0.5
        },
        // The color times the light that arrives: the program most of the hall is drawn with.
        light(fragment, out) {
            lightOn(light, fragment.nx, fragment.ny, fragment.nz, arriving)
            count.lit += 1
            const paint = checker(fragment.u, fragment.v)
            out[0] = fragment.r * paint * (arriving[0] ?? 0)
            out[1] = fragment.g * paint * (arriving[1] ?? 0)
            out[2] = fragment.b * paint * (arriving[2] ?? 0)
        },
        // The same light, rounded to three steps: a cartoon.
        bands(fragment, out) {
            lightOn(light, fragment.nx, fragment.ny, fragment.nz, arriving)
            count.lit += 1
            const paint = checker(fragment.u, fragment.v)
            out[0] = fragment.r * paint * banded(arriving[0] ?? 0)
            out[1] = fragment.g * paint * banded(arriving[1] ?? 0)
            out[2] = fragment.b * paint * banded(arriving[2] ?? 0)
        },
    }
}

/** The Hardware room's picture is this much wider than it is tall. */
export const BALL_ASPECT = 4 / 3
export const BALL_RADIUS = 0.72

/**
 * The Hardware room's program: a lit ball in front of moving rings. It needs nothing but where the pixel is
 * (u across, v down, each 0 to 1) and the time, so any pixel can be worked out without any other: which is what
 * lets a graphics card work them all out at once.
 */
export function ball(u: number, v: number, timeS: number, out: Float32Array): void {
    const x = (u * 2 - 1) * BALL_ASPECT
    const y = 1 - v * 2
    const fromCenter = Math.hypot(x, y)
    if (fromCenter < BALL_RADIUS) {
        // On the ball: the surface faces outwards, and a light circles it.
        const z = Math.sqrt(BALL_RADIUS * BALL_RADIUS - fromCenter * fromCenter)
        const lx = Math.cos(timeS) * 0.8
        const lz = Math.sin(timeS) * 0.8
        const facing = Math.max(0, (x * lx + y * 0.6 + z * lz) / BALL_RADIUS)
        const shade = 0.12 + 0.88 * facing
        out[0] = 0.95 * shade
        out[1] = 0.5 * shade
        out[2] = 0.2 * shade
        return
    }
    // Behind it: rings that spread outwards.
    const ring = Math.sin(fromCenter * 14 - timeS * 3) / 2 + 0.5
    out[0] = 0.02 + 0.04 * ring
    out[1] = 0.06 + 0.3 * ring
    out[2] = 0.14 + 0.36 * ring
}

/** Linear light to the byte a screen is sent: the sRGB curve, from a table. */
const BYTE_OF = new Uint8Array(4097)
for (let i = 0; i <= 4096; i++) {
    const linear = i / 4096
    const encoded = linear <= 0.003_130_8 ? linear * 12.92 : 1.055 * linear ** (1 / 2.4) - 0.055
    BYTE_OF[i] = Math.round(encoded * 255)
}

export function toByte(linear: number): number {
    return BYTE_OF[Math.round(Math.min(1, Math.max(0, linear)) * 4096)] ?? 0
}
