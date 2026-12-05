/**
 * The Rays track's budget (docs/ROADMAP.md, Track R, rule 1; D80). Rays are a budget, as bytes are in Streaming and
 * milliseconds in The frame: a traced picture is drawn into a target sized by what the phone can walk in its share
 * of a frame, and stretched over the canvas.
 */

/** First rays a millisecond on the reference phone, warm: spike SR2's slowest run, rounded. */
export const RAYS_PER_MS = 185_000
/** The share of a frame rays may have, in milliseconds of GPU time. */
export const RAY_SHARE_MS = 4
/** Rays a frame: 740,000. */
export const RAYS_PER_FRAME = RAYS_PER_MS * RAY_SHARE_MS

/** A trace target's size in pixels. */
export interface TraceSize {
    widthPx: number
    heightPx: number
}

/**
 * The largest picture in the canvas's shape that `budgetRays` can trace at `raysPerPixel`, and never more pixels
 * than the canvas has. Written into `out`.
 */
export function traceSize(
    canvasWidthPx: number,
    canvasHeightPx: number,
    raysPerPixel: number,
    budgetRays: number,
    out: TraceSize,
): void {
    const canvasPixels = canvasWidthPx * canvasHeightPx
    const scale = Math.min(1, Math.sqrt(budgetRays / raysPerPixel / canvasPixels))
    out.widthPx = Math.max(1, Math.floor(canvasWidthPx * scale))
    out.heightPx = Math.max(1, Math.floor(canvasHeightPx * scale))
}
