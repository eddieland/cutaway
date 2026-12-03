/**
 * The shared visual language (docs/EXHIBITS.md). One table, used by the Lens, the observer
 * view, debug draw and the DOM, so a viewer learns each colour once. Linear-ish sRGB hex.
 *
 * Colour is never the only signal: each meaning also names a line style.
 */
export interface Swatch {
    readonly hex: number
    readonly style: 'solid' | 'wire' | 'dashed' | 'hatched'
}

export const PALETTE = {
    drawn: { hex: 0x3ddc84, style: 'solid' },
    rejectedFrustum: { hex: 0xff4d5e, style: 'wire' },
    rejectedOcclusion: { hex: 0xff9a3d, style: 'dashed' },
    rejectedDistance: { hex: 0xa78bfa, style: 'dashed' },
    nodeAccepted: { hex: 0x3ddc84, style: 'solid' },
    nodeRejected: { hex: 0xff4d5e, style: 'wire' },
    nodeSplit: { hex: 0xffd54a, style: 'dashed' },
    /** Passed the test without really being in view: the price of a conservative test. */
    falsePositive: { hex: 0xffd54a, style: 'hatched' },
    chunkQueued: { hex: 0x8a93a6, style: 'wire' },
    chunkFetching: { hex: 0x4d9bff, style: 'dashed' },
    /** A chunk being made by a generator instead of fetched (E15). */
    chunkGenerating: { hex: 0xb4f05a, style: 'solid' },
    chunkDecoding: { hex: 0x3de0e0, style: 'solid' },
    chunkUploading: { hex: 0xffd54a, style: 'solid' },
    chunkEvicted: { hex: 0xff4dd2, style: 'solid' },
    chunkFailed: { hex: 0xff4d5e, style: 'hatched' },
    /** A voxel face that is never built, because the block beside it is solid. */
    faceHidden: { hex: 0x4d9bff, style: 'wire' },
    /** A room or region the flood fill reached, and one it could not. */
    regionReachable: { hex: 0x3ddc84, style: 'solid' },
    regionSealed: { hex: 0xff4d5e, style: 'hatched' },
    /**
     * A simulation cell that is awake: checked this tick (E24). Green like "drawn", the work done; hatched while
     * only checked, solid where something moved. An asleep cell has no overlay.
     */
    cellAwake: { hex: 0x3ddc84, style: 'hatched' },
    /** A light probe whose light is out of date (E33): a ring round it. And one buried in geometry, which holds none. */
    probeStale: { hex: 0xffd54a, style: 'wire' },
    probeSolid: { hex: 0xff4d5e, style: 'hatched' },
    /** Blueprint ink: the thin bright lines of every X-ray view. */
    ink: { hex: 0x8fd3ff, style: 'solid' },
    /** The culling camera and its frustum. */
    frustum: { hex: 0xffe9a8, style: 'solid' },
    /** The dark stage every diorama sits on. */
    stage: { hex: 0x0b0e14, style: 'solid' },
} as const satisfies Record<string, Swatch>

export type PaletteKey = keyof typeof PALETTE

/**
 * The heat ramp for LOD levels and mip levels: white is finest, through yellow and orange, to deep red. Level 0
 * first. Anything coarser than the ramp is long is the last colour.
 */
export const LOD_RAMP = [0xffffff, 0xfff0a0, 0xffd54a, 0xffa23d, 0xf2602d, 0xc0241e, 0x7a0c12] as const

export function lodRampHex(level: number): number {
    return LOD_RAMP[Math.min(LOD_RAMP.length - 1, Math.max(0, Math.floor(level)))] ?? LOD_RAMP[0]
}

/** "#rrggbb" for CSS. */
export function cssHex(hex: number): string {
    return `#${hex.toString(16).padStart(6, '0')}`
}

/**
 * Where the art kit's one texture keeps its colours: a grid of 8 x 4 swatches, each a
 * gradient from light at the top to dark at the bottom. Geometry we build ourselves (noise
 * terrain, voxels, dungeon walls) is coloured by pointing its UVs at one of these, so it sits
 * beside the kit's own pieces (D17). Column and row, counted from the top-left.
 */
export const KIT_SWATCH = {
    white: [1, 0],
    stone: [2, 0],
    slate: [3, 0],
    charcoal: [4, 0],
    clay: [5, 0],
    brick: [6, 0],
    sky: [0, 1],
    water: [1, 1],
    steel: [2, 1],
    sand: [5, 1],
    rock: [6, 1],
    earth: [7, 1],
    olive: [0, 2],
    teal: [1, 2],
    grass: [2, 2],
    forest: [3, 2],
} as const satisfies Record<string, readonly [number, number]>

export type KitSwatch = keyof typeof KIT_SWATCH

/**
 * Write the UV of a swatch into `out` at `at`. `shade` runs from 0, the swatch's light top,
 * to 1, its dark bottom.
 */
export function writeKitSwatchUv(out: Float32Array, at: number, swatch: KitSwatch, shade = 0.35): void {
    const [column, row] = KIT_SWATCH[swatch]
    // A little in from the swatch's edges: some have a darker stripe down the right-hand side.
    out[at] = (column + 0.4) / 8
    out[at + 1] = (row + 0.12 + 0.76 * shade) / 4
}
