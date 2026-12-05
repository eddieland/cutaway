import { PALETTE } from '@cutaway/core'
import type { CrowdClip } from '@cutaway/core'
import type { ExhibitGfx } from '@cutaway/kit'

import { WALL_BASE_M, WALL_HEIGHT_M, WALL_WIDTH_M } from './scene.ts'
import { HEIGHT_M } from './technique.ts'
import type { CrowdLayout } from './technique.ts'

/** Where a frame's column stands on the wall, in world x. */
function columnX(row: number, frames: number): number {
    return ((row + 0.5) / frames - 0.5) * WALL_WIDTH_M
}

/**
 * The picked character and the column of the wall it is reading: a box round the one, a line to the other,
 * and what it is doing in words. Shown in every view; it is the reveal.
 */
export function drawPicked(
    gfx: ExhibitGfx,
    layout: CrowdLayout,
    i: number,
    clip: CrowdClip,
    row: number,
    frames: number,
    wallZ: number,
): void {
    const x = layout.x[i] ?? 0
    const z = layout.z[i] ?? 0
    const hex = PALETTE.frustum.hex
    const half = 0.45
    const top = HEIGHT_M * 1.15
    gfx.debug.box(x - half, 0, z - half, x + half, top, z + half, hex)
    const wallX = columnX(row, frames)
    gfx.debug.line(x, top, z, wallX, WALL_BASE_M, wallZ, hex, true)
    gfx.debug.line(wallX, WALL_BASE_M, wallZ + 0.05, wallX, WALL_BASE_M + WALL_HEIGHT_M, wallZ + 0.05, hex)
    const frame = row - clip.firstFrame + 1
    gfx.debug.label(`${clip.name}: frame ${frame} of ${clip.frames}`, x, top + 0.3, z, hex)
}

/** The wall's parts, named: each clip's stretch along the top, and under the Lens, time and bones. */
export function drawWallLabels(gfx: ExhibitGfx, clips: readonly CrowdClip[], frames: number, wallZ: number): void {
    const top = WALL_BASE_M + WALL_HEIGHT_M
    for (const clip of clips) {
        const x0 = columnX(clip.firstFrame - 0.5, frames)
        gfx.debug.line(x0, WALL_BASE_M, wallZ + 0.04, x0, top + 0.6, wallZ + 0.04, PALETTE.ink.hex)
        gfx.debugLens.label(
            clip.name,
            columnX(clip.firstFrame + clip.frames / 2 - 0.5, frames),
            top + 0.9,
            wallZ,
            PALETTE.ink.hex,
        )
    }
    gfx.debugLens.label('a column is a frame', 0, WALL_BASE_M - 0.5, wallZ, PALETTE.ink.hex)
    gfx.debugLens.label(
        'a band is a bone',
        -WALL_WIDTH_M / 2 - 1,
        WALL_BASE_M + WALL_HEIGHT_M / 2,
        wallZ,
        PALETTE.ink.hex,
    )
}
