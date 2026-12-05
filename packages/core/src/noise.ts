import { hashCell, hashToFloat } from './hash.ts'

/**
 * Value noise: smoothed randomness. E6.2 Octaves is the exhibit that teaches it.
 *
 * Put a random number, a hash, at every whole-number corner of a grid. Anywhere between the
 * corners, blend the four nearest. The result is as random as the hash from one grid square
 * to the next, and smooth inside each one: rolling ground instead of static.
 *
 * Returns a value in [0, 1). One unit of x or z is one grid square, so the caller chooses
 * the size of the hills by scaling the position before asking.
 */
export function valueNoise2(seed: number, x: number, z: number): number {
    const x0 = Math.floor(x)
    const z0 = Math.floor(z)
    // How far across the square, eased so the slope is zero at every corner. Blending in a straight line
    // instead would leave a visible crease along each grid line.
    const tx = ease(x - x0)
    const tz = ease(z - z0)
    const a = hashToFloat(hashCell(seed, x0, z0))
    const b = hashToFloat(hashCell(seed, x0 + 1, z0))
    const c = hashToFloat(hashCell(seed, x0, z0 + 1))
    const d = hashToFloat(hashCell(seed, x0 + 1, z0 + 1))
    const near = a + (b - a) * tx
    const far = c + (d - c) * tx
    return near + (far - near) * tz
}

/** Smoothstep: 0 at 0, 1 at 1, and flat at both ends. */
function ease(t: number): number {
    return t * t * (3 - 2 * t)
}

/**
 * Several octaves of value noise added together: each twice as fine as the last and `gain`
 * times as strong. E6.2 builds this a layer at a time so the layers can be shown; this is the
 * same sum at one point, for worlds that ask about a position instead of filling a grid.
 * With a gain of 0.5 the result stays inside -2..2.
 */
export function fractalNoise2(seed: number, x: number, z: number, octaves: number, gain: number): number {
    let sum = 0
    let strength = 1
    let frequency = 1
    for (let octave = 0; octave < octaves; octave++) {
        // Each octave has its own seed, so the layers are not copies of one another at different sizes.
        sum += (valueNoise2(seed + octave * 7919, x * frequency, z * frequency) * 2 - 1) * strength
        strength *= gain
        frequency *= 2
    }
    return sum
}

/** A hash of a 3D lattice point: the 2D hash, with y folded into the seed. */
function hashCell3(seed: number, x: number, y: number, z: number): number {
    return hashCell(seed ^ Math.imul(y, 0x27d4eb2d), x, z)
}

/**
 * Value noise in three dimensions, for density rather than height (E6.8 Caves): the same idea as `valueNoise2`,
 * with eight corners to blend instead of four. Returns a value in [0, 1).
 */
export function valueNoise3(seed: number, x: number, y: number, z: number): number {
    const x0 = Math.floor(x)
    const y0 = Math.floor(y)
    const z0 = Math.floor(z)
    const tx = ease(x - x0)
    const ty = ease(y - y0)
    const tz = ease(z - z0)
    let below = 0
    let above = 0
    for (let dy = 0; dy < 2; dy++) {
        const a = hashToFloat(hashCell3(seed, x0, y0 + dy, z0))
        const b = hashToFloat(hashCell3(seed, x0 + 1, y0 + dy, z0))
        const c = hashToFloat(hashCell3(seed, x0, y0 + dy, z0 + 1))
        const d = hashToFloat(hashCell3(seed, x0 + 1, y0 + dy, z0 + 1))
        const near = a + (b - a) * tx
        const far = c + (d - c) * tx
        const layer = near + (far - near) * tz
        if (dy === 0) {
            below = layer
        } else {
            above = layer
        }
    }
    return below + (above - below) * ty
}

/** Octaves of `valueNoise3`, as `fractalNoise2` sums octaves of the 2D noise. */
export function fractalNoise3(seed: number, x: number, y: number, z: number, octaves: number, gain: number): number {
    let sum = 0
    let strength = 1
    let frequency = 1
    for (let octave = 0; octave < octaves; octave++) {
        sum += (valueNoise3(seed + octave * 7919, x * frequency, y * frequency, z * frequency) * 2 - 1) * strength
        strength *= gain
        frequency *= 2
    }
    return sum
}
