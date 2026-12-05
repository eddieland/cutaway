/**
 * E6.2 Octaves: the technique.
 *
 * E6.1 put an unrelated random number in every cell. Terrain cannot be made that way: ground
 * whose height is unrelated from one step to the next is a field of spikes. Terrain needs
 * randomness that is smooth, and it needs it at more than one size at once: a few big hills,
 * smaller bumps on the hills, and roughness on the bumps.
 *
 * Both come from one function, `valueNoise2` in `packages/core/src/noise.ts`. It puts a hash
 * at each corner of a grid and blends between the corners. Ask it about positions spread over
 * a few grid squares and you get big, soft hills. Ask about positions spread over many and
 * you get the same kind of thing, smaller. Each such layer is called an octave, as in music:
 * each one is twice the frequency of the last.
 *
 * Heights live in flat arrays, one number per grid point, row by row. A note on `!`:
 * TypeScript cannot prove a typed-array index is in range, so reads are marked with `!`. It
 * means "this index exists" and costs nothing at run time.
 */
import { hashCell, hashToFloat, valueNoise2 } from '@cutaway/core'

/** How wide the hills of the first octave are. Each later octave halves it. */
export const BASE_WAVELENGTH_M = 64
/** How tall the first octave can be, up or down from the middle. */
export const BASE_AMPLITUDE_M = 9
export const MAX_OCTAVES = 6

/** Octave 0 has hills 64 m wide, octave 1 has 32 m, then 16, 8, 4 and 2. */
export function octaveWavelengthM(octave: number): number {
    return BASE_WAVELENGTH_M / 2 ** octave
}

/**
 * Each octave is weaker than the last by the factor `roughness`. At 0.5, the usual choice,
 * an octave is half as wide and half as tall as the one before, so every layer has the same
 * steepness, which is why the result looks natural at every distance. Lower is smoother;
 * higher lets the small layers shout.
 */
export function octaveAmplitudeM(octave: number, roughness: number): number {
    return BASE_AMPLITUDE_M * roughness ** octave
}

/**
 * Step 1. One octave, by itself, over the whole grid.
 *
 * `out` gets `side * side` heights in meters, between minus and plus the octave's amplitude.
 * Grid point (i, j) stands at (i * spacingM, j * spacingM) in the world. Dividing that by the
 * octave's wavelength is the whole trick: it decides how many noise squares the terrain
 * spans, and so how big the hills are.
 *
 * Every octave gets its own seed. With one seed for all, the layers would be the same shape
 * at different sizes, and the terrain would repeat itself around the origin.
 *
 * `smooth` is the second break-it switch. Without it, each grid point just takes its own
 * hash: the same randomness, with the blending left out. That is E6.1's world as a height
 * map, and it looks like television static.
 */
export function fillOctave(
    out: Float32Array,
    side: number,
    spacingM: number,
    seed: number,
    octave: number,
    roughness: number,
    smooth: boolean,
): void {
    const wavelengthM = octaveWavelengthM(octave)
    const amplitudeM = octaveAmplitudeM(octave, roughness)
    const octaveSeed = seed + octave * 7919
    for (let j = 0; j < side; j++) {
        for (let i = 0; i < side; i++) {
            const noise = smooth
                ? valueNoise2(octaveSeed, (i * spacingM) / wavelengthM, (j * spacingM) / wavelengthM)
                : hashToFloat(hashCell(octaveSeed, i, j))
            // Noise is 0..1; terrain wants to go down as well as up.
            out[j * side + i] = (noise * 2 - 1) * amplitudeM
        }
    }
}

/**
 * Step 2. Add the layers. That is all terrain is.
 *
 * The first `count` layers are summed point by point. The exhibit keeps the layers apart so
 * that it can lift them into a stack and show that nothing else is going on.
 */
export function sumOctaves(layers: readonly Float32Array[], count: number, out: Float32Array): void {
    out.fill(0)
    for (let o = 0; o < count; o++) {
        const layer = layers[o]!
        for (let p = 0; p < out.length; p++) {
            out[p] = out[p]! + layer[p]!
        }
    }
}

/**
 * How steep the ground is at grid point (i, j): rise over run, so 1 is a 45 degree slope.
 * Measured from the neighbors on either side, which is all a grid of heights can offer.
 */
export function slopeAt(heights: Float32Array, side: number, spacingM: number, i: number, j: number): number {
    const i0 = Math.max(0, i - 1)
    const i1 = Math.min(side - 1, i + 1)
    const j0 = Math.max(0, j - 1)
    const j1 = Math.min(side - 1, j + 1)
    const dx = (heights[j * side + i1]! - heights[j * side + i0]!) / ((i1 - i0) * spacingM)
    const dz = (heights[j1 * side + i]! - heights[j0 * side + i]!) / ((j1 - j0) * spacingM)
    return Math.hypot(dx, dz)
}

/** Average steepness over the whole grid. The HUD number that tells smooth hills from static. */
export function meanSlope(heights: Float32Array, side: number, spacingM: number): number {
    let sum = 0
    for (let j = 0; j < side; j++) {
        for (let i = 0; i < side; i++) {
            sum += slopeAt(heights, side, spacingM, i, j)
        }
    }
    return sum / (side * side)
}

export const NOTHING = 0
export const BUILDING = 1
export const BUSH = 2

/**
 * Step 3. The town reads the same field.
 *
 * What may stand on a piece of ground is a rule about its height and slope: buildings want
 * dry, nearly level ground; bushes put up with a hillside; nothing grows in the sea or on a
 * cliff. Change the terrain and the town moves with it, because it is derived from it.
 */
export function whatFits(heightM: number, seaLevelM: number, slope: number): number {
    if (heightM < seaLevelM + 0.4) {
        return NOTHING
    }
    if (slope < 0.22) {
        return BUILDING
    }
    return slope < 0.75 ? BUSH : NOTHING
}
