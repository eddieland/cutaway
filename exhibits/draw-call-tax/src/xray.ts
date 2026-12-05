import type { PerspectiveCamera } from 'three'

import { PALETTE } from '@cutaway/core'
import type { DebugDraw } from '@cutaway/gfx'

import type { Tax, TaxPlot } from './technique.ts'

/** The chart's size in the world, and where its middle floats above the park. */
const WIDTH_M = 40
const HEIGHT_M = 14
const CENTER_Y = 25

/**
 * The plot, standing in the world above the park and turned to face whoever is looking:
 * draw calls along the bottom, the renderer's time up the side, a cross per measured point
 * and, once there are two, the line through them. The line's slope is the tax.
 *
 * `maxDraws` is the right-hand end of the bottom axis.
 */
export function drawTaxPlot(
    draw: DebugDraw,
    camera: PerspectiveCamera,
    plot: TaxPlot,
    tax: Tax | null,
    maxDraws: number,
    currentDraws: number,
): void {
    // The camera's own right and up directions, so the chart is always square to the view.
    const m = camera.matrixWorld.elements
    const [rx, ry, rz, , ux, uy, uz] = m
    let maxMs = 4
    for (let i = 0; i < plot.count; i++) {
        maxMs = Math.max(maxMs, (plot.ms[i] ?? 0) * 1.15)
    }
    // A point of the chart, from its two fractions (0 to 1 across, 0 to 1 up), as world x, y, z.
    const px = (across: number, up: number): number => (across - 0.5) * WIDTH_M * rx + (up - 0.5) * HEIGHT_M * ux
    const py = (across: number, up: number): number =>
        CENTER_Y + (across - 0.5) * WIDTH_M * ry + (up - 0.5) * HEIGHT_M * uy
    const pz = (across: number, up: number): number => (across - 0.5) * WIDTH_M * rz + (up - 0.5) * HEIGHT_M * uz
    const line = (a0: number, u0: number, a1: number, u1: number, hex: number, dashed = false): void => {
        draw.line(px(a0, u0), py(a0, u0), pz(a0, u0), px(a1, u1), py(a1, u1), pz(a1, u1), hex, dashed)
    }
    const label = (text: string, across: number, up: number, hex: number): void => {
        draw.label(text, px(across, up), py(across, up), pz(across, up), hex)
    }
    const ink = PALETTE.ink.hex

    // Axes.
    line(0, 0, 1, 0, ink)
    line(0, 0, 0, 1, ink)
    label('draw calls', 0.5, -0.12, ink)
    label(maxDraws.toLocaleString('en-US'), 1, -0.12, ink)
    label(`${maxMs.toFixed(0)} ms in the renderer`, 0, 1.08, ink)

    // The fitted line, and what its slope says.
    if (tax !== null) {
        const atZero = tax.baseMs / maxMs
        const atMax = (tax.baseMs + tax.msPerDraw * maxDraws) / maxMs
        line(0, Math.min(1.2, Math.max(0, atZero)), 1, Math.min(1.2, Math.max(0, atMax)), PALETTE.frustum.hex, true)
        label(
            `${(tax.msPerDraw * 1000).toFixed(1)} µs per draw call`,
            0.62,
            Math.min(1.2, atMax) + 0.1,
            PALETTE.frustum.hex,
        )
    }
    // The measured points: a cross each, and a taller mark where the slider is now.
    for (let i = 0; i < plot.count; i++) {
        const across = (plot.draws[i] ?? 0) / maxDraws
        const up = Math.min(1.2, (plot.ms[i] ?? 0) / maxMs)
        const now = plot.draws[i] === currentDraws
        const hex = now ? PALETTE.falsePositive.hex : PALETTE.drawn.hex
        const arm = now ? 0.03 : 0.016
        line(across - arm * 0.45, up - arm, across + arm * 0.45, up + arm, hex)
        line(across - arm * 0.45, up + arm, across + arm * 0.45, up - arm, hex)
        if (now) {
            line(across, 0, across, up, hex, true)
        }
    }
}
