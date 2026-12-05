import { Vector3 } from 'three'
import type { PerspectiveCamera } from 'three'

import { PALETTE } from '@cutaway/core'
import type { DebugDraw } from '@cutaway/gfx'
import type { ExhibitGfx } from '@cutaway/kit'

import { PLOT_CPU, PLOT_GPU } from './scene.ts'
import type { SieveScene } from './scene.ts'
import { MAX_OBJECTS, PATH_CPU, PATH_GPU } from './technique.ts'
import type { CostPlot } from './technique.ts'

/** The frozen view, as E2.2 draws it: the culling camera's frustum, a glowing volume, and where it stands. */
export function drawFrozenFrustum(gfx: ExhibitGfx, scene: SieveScene): void {
    const { cameras, debugObserver, clipZeroToOne } = gfx
    const inverse = cameras.cullViewProjectionInverse
    debugObserver.frustum(inverse, clipZeroToOne, PALETTE.frustum.hex)
    scene.volume.update(debugObserver.frustumCorners(inverse, clipZeroToOne))
    const p = cameras.cull.position
    debugObserver.line(p.x, 0, p.z, p.x, p.y + 4, p.z, PALETTE.frustum.hex, true)
    debugObserver.label('culling camera', p.x, p.y + 4, p.z, PALETTE.frustum.hex)
}

/** A rectangle of the screen in CSS pixels. */
export interface ScreenRect {
    left: number
    top: number
    width: number
    height: number
}

const ray = new Vector3()

/**
 * The plot is drawn with the debug lines, which live in the world, at points just in front of the view camera
 * that land on the wanted screen positions: a chart that stays put on the screen as the camera moves.
 */
class ScreenPen {
    camera: PerspectiveCamera | null = null
    widthCss = 1
    heightCss = 1
    readonly #a = new Vector3()
    readonly #b = new Vector3()

    at(xCss: number, yCss: number, out: Vector3): Vector3 {
        const camera = this.camera
        if (camera === null) {
            return out.set(0, 0, 0)
        }
        ray.set((xCss / this.widthCss) * 2 - 1, 1 - (yCss / this.heightCss) * 2, 0.5).unproject(camera)
        ray.sub(camera.position).normalize()
        // Close enough to be in front of everything, far enough to be past the near plane at the screen's corners.
        return out.copy(camera.position).addScaledVector(ray, camera.near * 1.8)
    }

    line(draw: DebugDraw, x0: number, y0: number, x1: number, y1: number, hex: number, dashed = false): void {
        const a = this.at(x0, y0, this.#a)
        const b = this.at(x1, y1, this.#b)
        draw.line(a.x, a.y, a.z, b.x, b.y, b.z, hex, dashed)
    }

    label(draw: DebugDraw, text: string, x: number, y: number, hex: number): void {
        const a = this.at(x, y, this.#a)
        draw.label(text, a.x, a.y, a.z, hex)
    }
}

const pen = new ScreenPen()

/**
 * The break-it's plot: main-thread cull time (up) against objects in the field (across), a line per path. The
 * GPU's is green and solid, the CPU's pale yellow and dashed. A tall mark shows the count the slider is at now.
 */
export function drawCostPlot(gfx: ExhibitGfx, plot: CostPlot, rect: ScreenRect, count: number): void {
    const draw = gfx.debug
    pen.camera = gfx.cameras.view
    pen.heightCss = gfx.heightPx
    pen.widthCss = gfx.heightPx * gfx.aspect
    let topMs = 2
    for (const series of plot.ms) {
        for (const ms of series) {
            topMs = Math.max(topMs, ms * 1.15)
        }
    }
    const x = (objects: number): number => rect.left + (objects / MAX_OBJECTS) * rect.width
    const y = (ms: number): number => rect.top + rect.height - Math.min(1, ms / topMs) * rect.height
    const ink = PALETTE.ink.hex
    const bottom = rect.top + rect.height
    pen.line(draw, rect.left, bottom, rect.left + rect.width, bottom, ink)
    pen.line(draw, rect.left, bottom, rect.left, rect.top, ink)
    pen.label(draw, `${topMs.toFixed(topMs < 10 ? 1 : 0)} ms`, rect.left, rect.top - 10, ink)
    pen.label(draw, '1M objects', rect.left + rect.width - 30, bottom + 12, ink)
    pen.line(draw, x(count), bottom, x(count), rect.top, PALETTE.falsePositive.hex, true)

    for (const path of [PATH_GPU, PATH_CPU]) {
        const series = plot.ms[path === PATH_CPU ? 1 : 0]
        const hex = path === PATH_CPU ? PLOT_CPU : PLOT_GPU
        let lastX = -1
        let lastY = -1
        for (let b = 0; b < plot.buckets; b++) {
            const ms = series[b] ?? -1
            if (ms < 0) {
                continue
            }
            const px = x(b * plot.step)
            const py = y(ms)
            if (lastX >= 0) {
                pen.line(draw, lastX, lastY, px, py, hex, path === PATH_CPU)
            }
            // A small tick at each measured count, so a single point shows too.
            pen.line(draw, px, py - 3, px, py + 3, hex)
            lastX = px
            lastY = py
        }
        if (lastX >= 0) {
            pen.label(draw, path === PATH_CPU ? 'CPU' : 'GPU', lastX + 14, lastY, hex)
        }
    }
}
