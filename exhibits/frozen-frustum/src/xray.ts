import type { PerspectiveCamera } from 'three'

import { PALETTE } from '@cutaway/core'
import type { TownBounds } from '@cutaway/core'
import type { DebugDraw } from '@cutaway/gfx'
import type { ExhibitGfx } from '@cutaway/kit'

import type { TownScene } from './scene.ts'
import { FLAG_FALSE_POSITIVE, SLOT_INDEX_MASK } from './technique.ts'

/**
 * The frozen view: the culling camera's frustum as bright edges and a faint glowing volume,
 * plus a marker where the camera stands. Rejected objects are drawn as red wire boxes by
 * the instance set itself.
 */
export function drawFrozenFrustum(gfx: ExhibitGfx, scene: TownScene): void {
    const { cameras, debugObserver, clipZeroToOne } = gfx
    const inverse = cameras.cullViewProjectionInverse
    debugObserver.frustum(inverse, clipZeroToOne, PALETTE.frustum.hex)
    scene.volume.update(debugObserver.frustumCorners(inverse, clipZeroToOne))
    const p = cameras.cull.position
    debugObserver.sphere(p.x, p.y, p.z, 0.35, PALETTE.frustum.hex)
    debugObserver.line(p.x, 0, p.z, p.x, p.y + 3, p.z, PALETTE.frustum.hex, true)
    debugObserver.label('culling camera', p.x, p.y + 3, p.z, PALETTE.frustum.hex)
}

/** Most volumes drawn per frame, across all building kinds. Keeps the Lens cheap. */
export const VOLUME_BUDGET = 40

/**
 * Under the Lens: show the stand-in shapes the test actually used, for the buildings nearest
 * the camera. Spheres when testing spheres, boxes when testing boxes; yellow and dashed
 * when the object is a false positive. Draws at most `budget` and returns how many it drew.
 */
export function drawTestedVolumes(
    debugLens: DebugDraw,
    bounds: TownBounds,
    slots: Uint32Array,
    firstSlot: number,
    count: number,
    camera: PerspectiveCamera,
    useBoxes: boolean,
    budget: number,
): number {
    const { center, half, radius } = bounds
    const cx = camera.position.x
    const cz = camera.position.z
    let shown = 0
    for (let s = firstSlot; s < firstSlot + count && shown < budget; s++) {
        const slot = slots[s] ?? 0
        const i = slot & SLOT_INDEX_MASK
        const x = center[i * 3] ?? 0
        const y = center[i * 3 + 1] ?? 0
        const z = center[i * 3 + 2] ?? 0
        const dx = x - cx
        const dz = z - cz
        if (dx * dx + dz * dz > 9 * 9) {
            continue
        }
        const flagged = (slot & FLAG_FALSE_POSITIVE) !== 0
        const hex = flagged ? PALETTE.falsePositive.hex : PALETTE.drawn.hex
        if (useBoxes) {
            const hx = half[i * 3] ?? 0
            const hy = half[i * 3 + 1] ?? 0
            const hz = half[i * 3 + 2] ?? 0
            debugLens.box(x - hx, y - hy, z - hz, x + hx, y + hy, z + hz, hex, flagged)
        } else {
            debugLens.sphere(x, y, z, radius[i] ?? 0, hex)
        }
        shown += 1
    }
    return shown
}
