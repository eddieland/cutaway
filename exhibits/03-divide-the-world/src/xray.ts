import { BOX_INSIDE, BOX_OUTSIDE, PALETTE } from '@cutaway/core'
import type { CullTrail } from '@cutaway/core'
import type { DebugDraw } from '@cutaway/gfx'
import type { ExhibitGfx } from '@cutaway/kit'

import type { DividedScene } from './scene.ts'

/** Most boxes drawn per frame. Each is twelve lines of the debug batch. */
export const BOX_BUDGET = 560
/** In a tree, nodes are numbered level by level; these are its top five levels. */
const TOP_OF_TREE = 31
const CROSS_UP_TO_M = 80

/**
 * Under the Lens: the boxes the cull looked at this frame, in the shared colours.
 *
 *   green, solid          taken whole: everything in it is drawn, and none of it was tested
 *   red, with a cross     skipped whole: nothing in it was looked at again
 *   yellow, dashed        cut by the frustum's edge: looked inside
 *
 * `bounds` holds six numbers per group (min xyz, max xyz) and `trail` says which groups were
 * visited and what was decided. In a tree, a box that was looked inside contains the boxes
 * of its two children, so only the top few levels of those are drawn, with every final
 * answer below them. Returns how many boxes were drawn.
 */
export function drawTrail(
    draw: DebugDraw,
    trail: CullTrail,
    bounds: Float32Array,
    leftChild: Int32Array | null,
): number {
    let drawn = 0
    for (let i = 0; i < trail.length && drawn < BOX_BUDGET; i++) {
        const entry = trail.entries[i] ?? 0
        const group = entry >> 2
        const answer = entry & 3
        const at = group * 6
        const x0 = bounds[at] ?? 0
        const y0 = bounds[at + 1] ?? 0
        const z0 = bounds[at + 2] ?? 0
        const x1 = bounds[at + 3] ?? 0
        const y1 = bounds[at + 4] ?? 0
        const z1 = bounds[at + 5] ?? 0
        if (answer === BOX_INSIDE) {
            draw.box(x0, y0, z0, x1, y1, z1, PALETTE.nodeAccepted.hex)
        } else if (answer === BOX_OUTSIDE) {
            draw.box(x0, y0, z0, x1, y1, z1, PALETTE.nodeRejected.hex)
            // The cross: colour is not the only sign that a box was thrown out. The few huge boxes near the top
            // of a tree go without, or their crosses would cover the picture.
            if (x1 - x0 < CROSS_UP_TO_M && z1 - z0 < CROSS_UP_TO_M) {
                draw.line(x0, y1, z0, x1, y1, z1, PALETTE.nodeRejected.hex)
                draw.line(x0, y1, z1, x1, y1, z0, PALETTE.nodeRejected.hex)
            }
        } else if (leftChild === null || (leftChild[group] ?? -1) === -1 || group < TOP_OF_TREE) {
            draw.box(x0, y0, z0, x1, y1, z1, PALETTE.nodeSplit.hex, true)
        } else {
            continue
        }
        drawn += 1
    }
    return drawn
}

/** The observer's view: the culling camera's frustum as bright edges and a faint volume, and where it stands. */
export function drawCullingCamera(gfx: ExhibitGfx, scene: DividedScene): void {
    const { cameras, debugObserver, clipZeroToOne } = gfx
    const inverse = cameras.cullViewProjectionInverse
    debugObserver.frustum(inverse, clipZeroToOne, PALETTE.frustum.hex)
    scene.volume.update(debugObserver.frustumCorners(inverse, clipZeroToOne))
    const p = cameras.cull.position
    debugObserver.sphere(p.x, p.y, p.z, 0.6, PALETTE.frustum.hex)
    debugObserver.label('you', p.x, p.y + 2.5, p.z, PALETTE.frustum.hex)
}
