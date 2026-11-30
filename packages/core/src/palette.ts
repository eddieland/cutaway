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
    chunkDecoding: { hex: 0x3de0e0, style: 'solid' },
    chunkUploading: { hex: 0xffd54a, style: 'solid' },
    chunkEvicted: { hex: 0xff4dd2, style: 'solid' },
    chunkFailed: { hex: 0xff4d5e, style: 'hatched' },
    /** Blueprint ink: the thin bright lines of every X-ray view. */
    ink: { hex: 0x8fd3ff, style: 'solid' },
    /** The culling camera and its frustum. */
    frustum: { hex: 0xffe9a8, style: 'solid' },
    /** The dark stage every diorama sits on. */
    stage: { hex: 0x0b0e14, style: 'solid' },
} as const satisfies Record<string, Swatch>

export type PaletteKey = keyof typeof PALETTE

/** "#rrggbb" for CSS. */
export function cssHex(hex: number): string {
    return `#${hex.toString(16).padStart(6, '0')}`
}
