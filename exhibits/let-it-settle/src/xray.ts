import { PALETTE } from '@cutaway/core'
import type { ExhibitGfx } from '@cutaway/kit'

import { BALL_RADIUS_M } from './scene.ts'
import { CELL_M, GRID } from './technique.ts'
import type { SandTable } from './technique.ts'

const CENTER = (GRID - 1) / 2

/**
 * What the simulation is doing, said where it is doing it. Inside the Lens, a label rides above the ball with
 * the count of awake cells. With sleeping off, a label over the middle of the table says what that costs, in
 * every view: it is the broken state, and it must not hide behind the Lens.
 */
export function drawWork(gfx: ExhibitGfx, table: SandTable, sleeping: boolean): void {
    const x = (table.ballX - CENTER) * CELL_M
    const z = (table.ballY - CENTER) * CELL_M
    if (sleeping) {
        const awake = table.awakeCount.toLocaleString('en-US')
        gfx.debugLens.label(`${awake} cells awake`, x, BALL_RADIUS_M * 4, z, PALETTE.cellAwake.hex)
        return
    }
    const all = table.tableCells.toLocaleString('en-US')
    gfx.debug.label(`checking all ${all} cells, every tick`, 0, 0.06, 0, PALETTE.rejectedFrustum.hex)
}
