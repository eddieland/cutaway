/**
 * The shape of a depth pyramid (hierarchical Z), and a CPU reference for building one. The GPU builds it in
 * `gfx/depth-pyramid.tsl.ts` by exactly this rule; tests and probes compare the two.
 *
 * Level 0 is half the depth image's size. Each texel holds the farthest depth of the 3 x 3 block starting at twice
 * its coordinates in the level below (or the image), clamped at the edges. Three and not two, so that a level of odd
 * size still covers every texel beneath it; the extra reach only makes an occlusion test more cautious.
 */
export interface PyramidLevel {
    readonly width: number
    readonly height: number
    /** Where the level starts in the flat array of all levels. */
    readonly offset: number
}

/** Levels from half the image's size down to one texel. */
export function pyramidLevels(widthPx: number, heightPx: number): PyramidLevel[] {
    const levels: PyramidLevel[] = []
    let width = Math.max(1, Math.ceil(widthPx / 2))
    let height = Math.max(1, Math.ceil(heightPx / 2))
    let offset = 0
    for (;;) {
        levels.push({ width, height, offset })
        offset += width * height
        if (width === 1 && height === 1) {
            return levels
        }
        width = Math.max(1, Math.ceil(width / 2))
        height = Math.max(1, Math.ceil(height / 2))
    }
}

/** Texels in all levels together. */
export function pyramidTexels(levels: readonly PyramidLevel[]): number {
    const last = levels.at(-1)
    return last === undefined ? 0 : last.offset + last.width * last.height
}

/** The farthest of the 3 x 3 block of `source` (srcW by srcH, starting at `from`) whose corner is (2x, 2y). */
function farthestBelow(source: Float32Array, from: number, srcW: number, srcH: number, x: number, y: number): number {
    let farthest = 0
    for (let dy = 0; dy < 3; dy++) {
        const sy = Math.min(y * 2 + dy, srcH - 1)
        for (let dx = 0; dx < 3; dx++) {
            const sx = Math.min(x * 2 + dx, srcW - 1)
            farthest = Math.max(farthest, source[from + sy * srcW + sx] ?? 1)
        }
    }
    return farthest
}

/** Build the pyramid of `depth` (row-major, `widthPx` by `heightPx`, top row first) on the CPU. */
export function buildPyramid(depth: Float32Array, widthPx: number, heightPx: number): Float32Array {
    const levels = pyramidLevels(widthPx, heightPx)
    const out = new Float32Array(pyramidTexels(levels))
    let below: PyramidLevel | null = null
    for (const level of levels) {
        for (let y = 0; y < level.height; y++) {
            for (let x = 0; x < level.width; x++) {
                out[level.offset + y * level.width + x] =
                    below === null
                        ? farthestBelow(depth, 0, widthPx, heightPx, x, y)
                        : farthestBelow(out, below.offset, below.width, below.height, x, y)
            }
        }
        below = level
    }
    return out
}
