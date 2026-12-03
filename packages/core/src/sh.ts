/**
 * Spherical harmonics, the first two bands: a way to store "how much light arrives from each direction" in four
 * numbers per colour channel. E33 Bounce is the exhibit that teaches them.
 *
 * Light arriving at a point is a function on a sphere: a colour for every direction. Storing that function exactly
 * would take a picture per point. Spherical harmonics store its low frequencies instead, the way the first few terms
 * of a Fourier series store the broad shape of a wave:
 *
 *   coefficient 0     the average over every direction: how bright it is here
 *   coefficients 1-3  how much brighter one side is than the other, along y, z and x: which way the light leans
 *
 * That is all a matt surface can see anyway. A matt surface adds up the light from the whole hemisphere it faces, and
 * that sum blurs away everything sharper than a lean. So four numbers per channel, twelve floats for a colour, hold
 * nearly everything diffuse lighting needs. The cost is contrast: a single hard lamp comes back about an eighth too
 * dim head on and never quite black from behind (the test file measures it).
 *
 * Twelve floats are laid out coefficient by coefficient: `sh[at + coefficient * 3 + channel]`.
 */

/** Coefficients per colour channel: bands 0 and 1. */
export const SH_COEFFS = 4
/** Floats for one colour's worth of coefficients. */
export const SH_FLOATS = SH_COEFFS * 3

/** The basis functions' constants: band 0 is a constant, band 1 is this times y, z or x. */
export const SH_Y0 = 0.282_094_79
export const SH_Y1 = 0.488_602_51
/**
 * What a matt surface does to each band when it adds up its hemisphere, weighted by the cosine of the angle to its
 * normal: band 0 is scaled by pi, band 1 by two thirds of pi (Ramamoorthi and Hanrahan, 2001).
 */
const COSINE_BAND_0 = Math.PI
const COSINE_BAND_1 = (2 * Math.PI) / 3

/**
 * Evenly spread directions on a sphere: a Fibonacci spiral. The same list every time, so a bake is repeatable and
 * every probe is sampled along the same rays. xyz per direction.
 */
export function sphereDirections(count: number): Float32Array {
    const out = new Float32Array(count * 3)
    const golden = Math.PI * (3 - Math.sqrt(5))
    for (let i = 0; i < count; i++) {
        const y = 1 - (2 * (i + 0.5)) / count
        const ring = Math.sqrt(1 - y * y)
        out[i * 3] = Math.cos(golden * i) * ring
        out[i * 3 + 1] = y
        out[i * 3 + 2] = Math.sin(golden * i) * ring
    }
    return out
}

/**
 * Projection, one sample at a time: light of colour (r, g, b) seen along the unit direction (x, y, z) is added to
 * each coefficient in proportion to that coefficient's basis function in that direction.
 *
 * `weight` is the share of the sphere this sample stands for: `4 * pi / count` when `count` evenly spread directions
 * are each sampled once.
 */
export function shAddSample(
    sh: Float32Array,
    at: number,
    x: number,
    y: number,
    z: number,
    r: number,
    g: number,
    b: number,
    weight: number,
): void {
    const w0 = SH_Y0 * weight
    const wy = SH_Y1 * y * weight
    const wz = SH_Y1 * z * weight
    const wx = SH_Y1 * x * weight
    sh[at] = (sh[at] ?? 0) + r * w0
    sh[at + 1] = (sh[at + 1] ?? 0) + g * w0
    sh[at + 2] = (sh[at + 2] ?? 0) + b * w0
    sh[at + 3] = (sh[at + 3] ?? 0) + r * wy
    sh[at + 4] = (sh[at + 4] ?? 0) + g * wy
    sh[at + 5] = (sh[at + 5] ?? 0) + b * wy
    sh[at + 6] = (sh[at + 6] ?? 0) + r * wz
    sh[at + 7] = (sh[at + 7] ?? 0) + g * wz
    sh[at + 8] = (sh[at + 8] ?? 0) + b * wz
    sh[at + 9] = (sh[at + 9] ?? 0) + r * wx
    sh[at + 10] = (sh[at + 10] ?? 0) + g * wx
    sh[at + 11] = (sh[at + 11] ?? 0) + b * wx
}

/**
 * Reconstruction, for a matt surface: the light arriving on a surface whose unit normal is (nx, ny, nz), summed over
 * the hemisphere it faces. Written to `out[outAt .. outAt + 3)`. Multiply by the surface's colour over pi for what it
 * sends back.
 *
 * Two bands can dip below zero behind a strong light, which no real light does, so the result stops at zero.
 */
export function shIrradiance(
    sh: Float32Array,
    at: number,
    nx: number,
    ny: number,
    nz: number,
    out: Float32Array,
    outAt = 0,
): void {
    const k0 = COSINE_BAND_0 * SH_Y0
    const ky = COSINE_BAND_1 * SH_Y1 * ny
    const kz = COSINE_BAND_1 * SH_Y1 * nz
    const kx = COSINE_BAND_1 * SH_Y1 * nx
    for (let c = 0; c < 3; c++) {
        const value =
            (sh[at + c] ?? 0) * k0 +
            (sh[at + 3 + c] ?? 0) * ky +
            (sh[at + 6 + c] ?? 0) * kz +
            (sh[at + 9 + c] ?? 0) * kx
        out[outAt + c] = Math.max(0, value)
    }
}
