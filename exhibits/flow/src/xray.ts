import { PALETTE } from '@cutaway/core'
import type { ExhibitGfx } from '@cutaway/kit'
import { UNREACHED } from '@cutaway/sim'

import { HALF_H_M, HALF_W_M } from './scene.ts'
import { CELL_M, GATE_CELLS, MAP_HEIGHT, SPAWN_COLUMNS } from './technique.ts'
import type { FlowWorld } from './technique.ts'

/** The gate and the strip agents appear on: outlines in every view, so the flow has a from and a to. */
export function drawEnds(gfx: ExhibitGfx): void {
    const gateTop = ((MAP_HEIGHT - GATE_CELLS) >> 1) * CELL_M - HALF_H_M
    const x1 = HALF_W_M
    const x0 = x1 - CELL_M
    gfx.debug.box(x0, 0, gateTop, x1, 1.6, gateTop + GATE_CELLS * CELL_M, PALETTE.frustum.hex)
    gfx.debug.label('gate', x1, 2.2, 0, PALETTE.frustum.hex)
    gfx.debug.box(-HALF_W_M, 0, -HALF_H_M, -HALF_W_M + SPAWN_COLUMNS * CELL_M, 0.05, HALF_H_M, PALETTE.ink.hex, true)
}

/** What the path-finding is doing right now, said where it is happening. */
export function drawWork(gfx: ExhibitGfx, world: FlowWorld, usingField: boolean, searchers: number): void {
    const { solver } = world
    if (!usingField) {
        const text = `${searchers} agents searching: ${world.pathCells.toLocaleString('en-US')} cells this tick`
        gfx.debug.label(text, 0, 3, 0, PALETTE.rejectedFrustum.hex)
        return
    }
    if (solver.solving) {
        // The wave spreads from the gate; the label rides its leading edge along the middle row.
        const x = Math.max(-HALF_W_M, HALF_W_M - solver.frontDist * CELL_M)
        gfx.debug.label(`re-solving: step ${solver.frontDist}`, x, 1.5, 0, PALETTE.ink.hex)
    }
}

/** A label over the first sealed pocket, in every view: it is the failure a wall can cause. */
export function drawSealed(gfx: ExhibitGfx, world: FlowWorld): void {
    const { walls, width } = world.grid
    const { dist } = world.solver.field
    for (let cell = 0; cell < walls.length; cell++) {
        if (walls[cell] === 0 && dist[cell] === UNREACHED) {
            const cx = cell % width
            const cy = (cell - cx) / width
            const x = (cx + 0.5) * CELL_M - HALF_W_M
            const z = (cy + 0.5) * CELL_M - HALF_H_M
            gfx.debug.label('sealed: no way to the gate', x, 1.5, z, PALETTE.regionSealed.hex)
            return
        }
    }
}
