import { PALETTE } from '@cutaway/core'
import type { WaveCollapse } from '@cutaway/core'
import type { DebugDraw } from '@cutaway/gfx'

import { CELL_M } from './technique.ts'

/** Labels are DOM elements: only the cells about to be decided get one. */
const MAX_LABELS = 48
const NUMBERS = Array.from({ length: 33 }, (_, n) => String(n))
const LIFT_M = 0.08

function cross(draw: DebugDraw, cells: number, cell: number, hex: number): void {
    const x0 = (cell % cells) * CELL_M + 0.3
    const z0 = Math.floor(cell / cells) * CELL_M + 0.3
    const x1 = x0 + CELL_M - 0.6
    const z1 = z0 + CELL_M - 0.6
    draw.line(x0, LIFT_M, z0, x1, LIFT_M, z1, hex)
    draw.line(x0, LIFT_M, z1, x1, LIFT_M, z0, hex)
    draw.box(x0, 0, z0, x1, LIFT_M, z1, hex)
}

/**
 * Under the Lens: the number of options left on the cells the solve is about to reach, the frontier. Few options
 * first, since those are the cells the solver will pick next. The colour under them says the same.
 */
export function drawOptionLabels(draw: DebugDraw, wave: WaveCollapse, cells: number): void {
    let shown = 0
    // Two, then three, and so on: the most constrained cells get their labels first.
    for (let left = 2; left < 32 && shown < MAX_LABELS; left++) {
        for (let cell = 0; cell < wave.options.length && shown < MAX_LABELS; cell++) {
            if (wave.options[cell] !== left || wave.changedAt[cell] === 0) {
                continue
            }
            const x = (cell % cells) * CELL_M + CELL_M / 2
            const z = Math.floor(cell / cells) * CELL_M + CELL_M / 2
            draw.label(NUMBERS[left] ?? '', x, 0.2, z, PALETTE.ink.hex)
            shown += 1
        }
    }
}

/** Holes, where a contradiction was left standing: a red cross each. Seen everywhere. */
export function drawHoles(draw: DebugDraw, wave: WaveCollapse, cells: number): void {
    for (let cell = 0; cell < wave.domain.length; cell++) {
        if (wave.domain[cell] === 0) {
            cross(draw, cells, cell, PALETTE.chunkFailed.hex)
        }
    }
}

/**
 * The last contradiction, for a moment: a red cross where a cell ran out of options, and a magenta outline on every
 * cell the backtrack gave its options back to.
 */
export function drawFlash(draw: DebugDraw, wave: WaveCollapse, cells: number, cell: number, step: number): void {
    cross(draw, cells, cell, PALETTE.chunkFailed.hex)
    for (let c = 0; c < wave.changedAt.length; c++) {
        if (wave.changedAt[c] !== step || (wave.options[c] ?? 0) < 2) {
            continue
        }
        const x0 = (c % cells) * CELL_M + 0.15
        const z0 = Math.floor(c / cells) * CELL_M + 0.15
        draw.box(x0, 0, z0, x0 + CELL_M - 0.3, LIFT_M, z0 + CELL_M - 0.3, PALETTE.chunkEvicted.hex)
    }
}
