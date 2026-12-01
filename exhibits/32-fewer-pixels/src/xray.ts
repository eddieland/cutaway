import type { PerspectiveCamera } from 'three'

import { PALETTE } from '@cutaway/core'
import type { RingBuffer } from '@cutaway/core'
import type { DebugDraw } from '@cutaway/gfx'

/** The chart's size as a share of the camera's distance to it, so it looks the same from anywhere. */
const WIDTH = 0.46
const HEIGHT = 0.15
/** Frames between plotted points. The whole history is 1,200 frames; this draws 150 segments. */
const STRIDE = 8
/** The top of the frame-time scale, in budgets. */
const TIME_RANGE = 3

/**
 * The plot, standing in the sky over the town and turned to face whoever is looking: time runs left to right
 * and ends at now. The staircase is the pixel ratio the governor chose, from its floor at the bottom to the
 * device's own at the top. The thin line is the frame time, against its budget (dashed).
 *
 * `(x, y, z)` is the chart's centre and `scale` the size of one unit of it in metres.
 */
export function drawResolutionPlot(
    draw: DebugDraw,
    camera: PerspectiveCamera,
    x: number,
    y: number,
    z: number,
    scale: number,
    ratios: RingBuffer,
    frameMs: RingBuffer,
    minRatio: number,
    maxRatio: number,
    budgetMs: number,
): void {
    // The camera's own right and up directions, so the chart is always square to the view.
    const [rx, ry, rz, , ux, uy, uz] = camera.matrixWorld.elements
    const w = WIDTH * scale
    const h = HEIGHT * scale
    const line = (a0: number, u0: number, a1: number, u1: number, hex: number, dashed = false): void => {
        draw.line(
            x + (a0 - 0.5) * w * rx + (u0 - 0.5) * h * ux,
            y + (a0 - 0.5) * w * ry + (u0 - 0.5) * h * uy,
            z + (a0 - 0.5) * w * rz + (u0 - 0.5) * h * uz,
            x + (a1 - 0.5) * w * rx + (u1 - 0.5) * h * ux,
            y + (a1 - 0.5) * w * ry + (u1 - 0.5) * h * uy,
            z + (a1 - 0.5) * w * rz + (u1 - 0.5) * h * uz,
            hex,
            dashed,
        )
    }
    const label = (text: string, across: number, up: number, hex: number): void => {
        draw.label(
            text,
            x + (across - 0.5) * w * rx + (up - 0.5) * h * ux,
            y + (across - 0.5) * w * ry + (up - 0.5) * h * uy,
            z + (across - 0.5) * w * rz + (up - 0.5) * h * uz,
            hex,
        )
    }
    const ink = PALETTE.ink.hex
    const green = PALETTE.drawn.hex

    // The frame: time along the bottom, and the budget across the middle of the time scale.
    line(0, 0, 1, 0, ink)
    line(0, 0, 0, 1, ink)
    line(1, 0, 1, 1, ink)
    const budgetUp = 1 / TIME_RANGE
    line(0, budgetUp, 1, budgetUp, PALETTE.frustum.hex, true)
    label('budget', 0, budgetUp, PALETTE.frustum.hex)
    label('native', 1.02, 1, green)
    label('floor', 1.02, 0, green)

    const span = Math.max(1e-6, maxRatio - minRatio)
    const capacity = ratios.capacity
    const count = Math.min(ratios.length, frameMs.length)
    let lastRatioUp = 0
    let lastTimeUp = 0
    for (let age = count - 1, first = true; age >= 0; age -= STRIDE, first = false) {
        const across = 1 - age / capacity
        const ratioUp = (ratios.recent(age) - minRatio) / span
        const timeUp = Math.min(1, frameMs.recent(age) / (budgetMs * TIME_RANGE))
        if (!first) {
            const before = 1 - (age + STRIDE) / capacity
            // A staircase: hold the old value up to this point, then step.
            line(before, lastRatioUp, across, lastRatioUp, green)
            if (ratioUp !== lastRatioUp) {
                line(across, lastRatioUp, across, ratioUp, green)
            }
            line(before, lastTimeUp, across, timeUp, ink)
        }
        lastRatioUp = ratioUp
        lastTimeUp = timeUp
    }
}
