/**
 * E3.2 Sharpen on Approach: texture streaming.
 *
 * A texture is a pyramid of levels, each half the size of the one before: 2,048 texels across, then 1,024, and so
 * on down to one. The GPU samples whichever level puts about one texel under each screen pixel. Any level finer
 * than that is never seen, so it need not be downloaded or held. This file works out, for each surface, which level
 * that is. The rules for fetching and dropping levels are in a package: packages/stream/src/textures.ts.
 *
 *   one screen pixel, at distance d, covers   d / (pixels per radian)       meters
 *   one texel of level 0 covers               panel width / texels across  meters
 *   texels under one pixel                    pixel size / texel size
 *   level wanted                              floor(log2(texels under one pixel))
 *
 * Each level up halves the texels across, so it doubles a texel's size: log2 counts how many halvings bring a texel
 * up to a pixel. Using the nearest point of the panel is conservative: the far edge of a panel seen at an angle
 * would be happy with a coarser level, and the GPU uses one there, from what is held.
 */
import { pixelsPerRadian, sphereInFrustum } from '@cutaway/core'
import type { TexturePolicy } from '@cutaway/stream'

/** The panels: eight photographs side by side, facing +z. */
export const PANEL_M = 6
export const GAP_M = 1.5
export const PANEL_BOTTOM_M = 0.4
/** The simulated device's texture memory: passing it is the out-of-memory of the break-it switch. */
export const DEVICE_LIMIT_MB = 96
export const DEFAULT_BUDGET_MB = 40
export const BUDGET_STEPS_MB = [4, 8, 12, 16, 24, 32, 40, 48, 64, 80, 96] as const

/** Where panel `i`'s center is. */
export function panelCenterX(i: number): number {
    return i * (PANEL_M + GAP_M)
}

/** Distance from (x, y, z) to the nearest point of panel `i`, a square in the plane z = 0. */
export function distanceToPanelM(i: number, x: number, y: number, z: number): number {
    const half = PANEL_M / 2
    const cx = panelCenterX(i)
    const nearX = Math.min(cx + half, Math.max(cx - half, x))
    const nearY = Math.min(PANEL_BOTTOM_M + PANEL_M, Math.max(PANEL_BOTTOM_M, y))
    return Math.hypot(x - nearX, y - nearY, z)
}

/** Texels under one screen pixel, for a level-0 texel of `texelM` meters seen at `distanceM`. */
export function texelsPerPixel(distanceM: number, texelM: number, pxPerRadian: number): number {
    return distanceM / pxPerRadian / texelM
}

/** The coarsest level that still puts a texel under every pixel. */
export function wantedLevel(distanceM: number, texelM: number, pxPerRadian: number, levelCount: number): number {
    const ratio = texelsPerPixel(distanceM, texelM, pxPerRadian)
    const level = ratio <= 1 ? 0 : Math.floor(Math.log2(ratio))
    return Math.min(levelCount - 1, level)
}

export interface Viewer {
    readonly x: number
    readonly y: number
    readonly z: number
    /** The frustum's six planes, for "is this panel on screen at all". */
    readonly planes: Float32Array
    /** Height of the drawing buffer in device pixels, and the vertical field of view. */
    readonly heightPx: number
    readonly fovRad: number
}

/**
 * For each panel: the level it wants and how much it matters (its size on screen in pixels). A panel off screen
 * wants nothing finer than its coarsest level and matters not at all; the streamer keeps its tail regardless.
 */
export function assess(
    viewer: Viewer,
    texels: number,
    levelCount: number,
    wanted: Int8Array,
    priority: Float32Array,
): void {
    const pxPerRadian = pixelsPerRadian(viewer.heightPx, viewer.fovRad)
    const texelM = PANEL_M / texels
    const radius = PANEL_M * Math.SQRT1_2
    for (let i = 0; i < wanted.length; i++) {
        const visible = sphereInFrustum(viewer.planes, panelCenterX(i), PANEL_BOTTOM_M + PANEL_M / 2, 0, radius)
        if (!visible) {
            wanted[i] = levelCount - 1
            priority[i] = 0
            continue
        }
        const distanceM = Math.max(0.01, distanceToPanelM(i, viewer.x, viewer.y, viewer.z))
        wanted[i] = wantedLevel(distanceM, texelM, pxPerRadian, levelCount)
        priority[i] = (PANEL_M / distanceM) * pxPerRadian
    }
}

/** Break it: no streaming. Every file whole, every level held, no budget; only the device's limit. */
export function applySettings(policy: TexturePolicy, streaming: boolean, budgetMb: number): void {
    policy.wholeFiles = !streaming
    policy.budgetBytes = streaming ? budgetMb * 2 ** 20 : Infinity
    policy.deviceLimitBytes = DEVICE_LIMIT_MB * 2 ** 20
}
