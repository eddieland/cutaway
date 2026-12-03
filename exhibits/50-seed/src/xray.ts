import { Vector3 } from 'three'
import type { PerspectiveCamera } from 'three'

import { PALETTE } from '@cutaway/core'
import type { DebugDraw } from '@cutaway/gfx'

import type { LiveCells } from './live.ts'
import { CELL_M } from './scene.ts'

const ray = new Vector3()

/**
 * Where a point on screen meets the ground, as a cell. `ndcX` and `ndcY` run -1..1.
 * Writes the cell into `out` and returns false when the ray never reaches the ground.
 */
export function cellUnderScreenPoint(camera: PerspectiveCamera, ndcX: number, ndcY: number, out: Int32Array): boolean {
    ray.set(ndcX, ndcY, 0.5).unproject(camera).sub(camera.position)
    if (ray.y >= -1e-6) {
        return false
    }
    const t = -camera.position.y / ray.y
    out[0] = Math.floor((camera.position.x + ray.x * t) / CELL_M)
    out[1] = Math.floor((camera.position.z + ray.z * t) / CELL_M)
    return true
}

/** How many cells either side of the Lens center get their number printed. */
const LABEL_REACH = 3

/**
 * Under the Lens: the number each cell was decided by, printed over it. Green and boxed
 * when it fell under the density bar and the cell holds an object, gray when it did not.
 */
export function labelCells(debugLens: DebugDraw, live: LiveCells, cellX: number, cellZ: number, density: number): void {
    for (let dz = -LABEL_REACH; dz <= LABEL_REACH; dz++) {
        for (let dx = -LABEL_REACH; dx <= LABEL_REACH; dx++) {
            const slot = live.slotOf(cellX + dx, cellZ + dz)
            if (slot === -1) {
                continue
            }
            const roll = live.roll[slot] ?? 0
            const filled = roll < density
            const x = (cellX + dx) * CELL_M
            const z = (cellZ + dz) * CELL_M
            const hex = filled ? PALETTE.drawn.hex : PALETTE.chunkQueued.hex
            if (filled) {
                debugLens.box(x + 0.06, 0.02, z + 0.06, x + CELL_M - 0.06, 0.02, z + CELL_M - 0.06, hex)
            }
            debugLens.label(roll.toFixed(2).slice(1), x + CELL_M / 2, 0.05, z + CELL_M / 2, hex)
        }
    }
}

/** Most crosses drawn in one frame. */
const CROSS_BUDGET = 1500

/**
 * A red cross on every live cell that differs from the first time it was made. With the
 * position hash there are never any. Returns how many were drawn.
 */
export function crossChangedCells(debug: DebugDraw, live: LiveCells, focusX: number, focusZ: number): number {
    if (live.matching === live.seenAgain) {
        return 0
    }
    let drawn = 0
    const hex = PALETTE.chunkFailed.hex
    for (let i = 0; i < live.diskCells && drawn < CROSS_BUDGET; i++) {
        const cx = focusX + (live.offsets[i * 2] ?? 0)
        const cz = focusZ + (live.offsets[i * 2 + 1] ?? 0)
        const slot = live.slotOf(cx, cz)
        if (slot === -1 || !live.changed(slot)) {
            continue
        }
        const x = cx * CELL_M
        const z = cz * CELL_M
        debug.line(x, 0.03, z, x + CELL_M, 0.03, z + CELL_M, hex)
        debug.line(x + CELL_M, 0.03, z, x, 0.03, z + CELL_M, hex)
        drawn += 1
    }
    return drawn
}
