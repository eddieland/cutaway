/**
 * The island's heights as a picture: what the island is shaded from. The island's own color and light are looked
 * up here by position, for each pixel, so they do not depend on which triangles are drawn. Headless: this file
 * packs the bytes and scene.ts hands them to the GPU.
 *
 * One texel a vertex, four bytes a texel, no float texture: a phone need not be able to filter one, and half
 * floats step by millimeters, which bands a normal worked out from them.
 *
 *   R, G   the ground's normal there, its x and z: 128 is 0, and 127 either side is 1
 *   B, A   the height as 16 bits, high byte then low, from the island's lowest ground to its highest
 *
 * A height split over two channels still filters: each channel is blended by itself, and blending is linear, so
 * the blended bytes put together again are the blended height.
 */

/** Bytes a texel. */
const TEXEL = 4
/** A normal's x or z as a byte: this much either side of `NORMAL_ZERO` is 1. */
export const NORMAL_SCALE = 127
export const NORMAL_ZERO = 128
/** The largest 16-bit height. */
export const HEIGHT_STEPS = 65_535

export interface HeightTexels {
    /** `widthPx` by `widthPx` texels, row by row as the island's vertices are stored. */
    readonly texels: Uint8Array
    /** Vertices along the island's side: one more than its cells. */
    readonly widthPx: number
    /** The island's lowest ground, in meters: what a height of 0 means. */
    readonly lowM: number
    /** Its highest ground less its lowest: what a height of `HEIGHT_STEPS` adds to that. */
    readonly rangeM: number
}

/**
 * Pack the heights of an island of `side` cells a side: `positions` holds x, y, z for vertex (i, j) at index
 * `j * (side + 1) + i`, as the bake writes them. A vertex's normal is from the heights either side of it, each
 * way; at the shore, from the one side there is.
 */
export function packHeights(positions: Float32Array, side: number): HeightTexels {
    const row = side + 1
    const heightAt = (i: number, j: number): number => positions[(j * row + i) * 3 + 1] ?? 0
    const cellM = ((positions[side * 3] ?? 0) - (positions[0] ?? 0)) / side
    let lowM = Infinity
    let highM = -Infinity
    for (let vertex = 0; vertex < row * row; vertex++) {
        const heightM = positions[vertex * 3 + 1] ?? 0
        lowM = Math.min(lowM, heightM)
        highM = Math.max(highM, heightM)
    }
    // A level island has no range to divide by: any range will do, since every height is then its lowest.
    const rangeM = highM > lowM ? highM - lowM : 1
    const texels = new Uint8Array(row * row * TEXEL)
    for (let j = 0; j <= side; j++) {
        for (let i = 0; i <= side; i++) {
            const west = Math.max(0, i - 1)
            const east = Math.min(side, i + 1)
            const north = Math.max(0, j - 1)
            const south = Math.min(side, j + 1)
            const slopeX = (heightAt(east, j) - heightAt(west, j)) / ((east - west) * cellM)
            const slopeZ = (heightAt(i, south) - heightAt(i, north)) / ((south - north) * cellM)
            // The surface y = h(x, z) faces along (-dh/dx, 1, -dh/dz).
            const length = Math.hypot(slopeX, 1, slopeZ)
            const steps = Math.round(((heightAt(i, j) - lowM) / rangeM) * HEIGHT_STEPS)
            const at = (j * row + i) * TEXEL
            texels[at] = NORMAL_ZERO + Math.round((-slopeX / length) * NORMAL_SCALE)
            texels[at + 1] = NORMAL_ZERO + Math.round((-slopeZ / length) * NORMAL_SCALE)
            texels[at + 2] = steps >> 8
            texels[at + 3] = steps & 255
        }
    }
    return { texels, widthPx: row, lowM, rangeM }
}

/**
 * How far across the picture a meter of the island is, along one axis: the shader's scale from the world to the
 * picture. The island's center is the picture's, at 0.5, so a point `meters` from the center is at 0.5 plus this
 * many times `meters`.
 *
 * Vertex i is the middle of texel i. The island's `side` cells therefore span `side` of the picture's `side + 1`
 * texels and not all of it: the shore is half a texel in from the picture's edge.
 */
export function heightTexturePerMeter(sizeM: number, side: number): number {
    return side / (side + 1) / sizeM
}
