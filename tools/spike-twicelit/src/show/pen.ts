/**
 * Plain shapes in whole pixels. The canvas would blur the edge of anything that is not a rectangle, so these are
 * filled row by row. A pose (squash, tilt, side) is worked into the points before they are filled, and so never
 * leaves half a pixel.
 */
import { PALETTE } from './palette.ts'
import type { Color } from './palette.ts'

export type Paint = CanvasRenderingContext2D

export interface Pose {
    readonly x: number
    readonly y: number
    /** 1 looks to the right, -1 to the left. */
    readonly face?: number
    /** Width over 1 and height under it is a squash. */
    readonly wide?: number
    readonly tall?: number
    /** Radians, forward. */
    readonly tilt?: number
    /** One color for all of it: a flash, or a cast. */
    readonly all?: Color | undefined
}

const crossings: number[] = []

function byNumber(a: number, b: number): number {
    return a - b
}

/** Fill a polygon given as x, y, x, y ... */
export function fillPoints(paint: Paint, points: readonly number[]): void {
    let top = Infinity
    let bottom = -Infinity
    for (let i = 1; i < points.length; i += 2) {
        top = Math.min(top, points[i] ?? 0)
        bottom = Math.max(bottom, points[i] ?? 0)
    }
    for (let row = Math.round(top); row < Math.round(bottom); row++) {
        const y = row + 0.5
        crossings.length = 0
        for (let i = 0; i < points.length; i += 2) {
            const j = (i + 2) % points.length
            const y0 = points[i + 1] ?? 0
            const y1 = points[j + 1] ?? 0
            if (y0 > y !== y1 > y) {
                const x0 = points[i] ?? 0
                crossings.push(x0 + ((y - y0) / (y1 - y0)) * ((points[j] ?? 0) - x0))
            }
        }
        crossings.sort(byNumber)
        for (let i = 0; i + 1 < crossings.length; i += 2) {
            const from = Math.round(crossings[i] ?? 0)
            const to = Math.round(crossings[i + 1] ?? 0)
            if (to > from) {
                paint.fillRect(from, row, to - from, 1)
            }
        }
    }
}

/** Draws in a thing's own space: 0, 0 is where it stands, y goes up from there as negative. */
export class Pen {
    private readonly paint: Paint
    private readonly pose: Pose
    private readonly cos: number
    private readonly sin: number

    constructor(paint: Paint, pose: Pose) {
        this.paint = paint
        this.pose = pose
        this.cos = Math.cos(pose.tilt ?? 0)
        this.sin = Math.sin(pose.tilt ?? 0)
    }

    private points(points: readonly number[]): number[] {
        const { x, y, face = 1, wide = 1, tall = 1 } = this.pose
        const out: number[] = []
        for (let i = 0; i < points.length; i += 2) {
            const px = (points[i] ?? 0) * wide
            const py = (points[i + 1] ?? 0) * tall
            out.push(
                Math.round(x) + (px * this.cos - py * this.sin) * face,
                Math.round(y) + px * this.sin + py * this.cos,
            )
        }
        return out
    }

    poly(color: Color, points: readonly number[]): this {
        this.paint.fillStyle = PALETTE[this.pose.all ?? color]
        fillPoints(this.paint, this.points(points))
        return this
    }

    /** An ellipse, or with `from` and `to` in turns a piece of one. */
    round(color: Color, cx: number, cy: number, rx: number, ry: number): this {
        const points: number[] = []
        for (let i = 0; i < 20; i++) {
            const turn = (i / 20) * Math.PI * 2
            points.push(cx + Math.cos(turn) * rx, cy + Math.sin(turn) * ry)
        }
        return this.poly(color, points)
    }

    box(color: Color, x: number, y: number, w: number, h: number): this {
        return this.poly(color, [x, y, x + w, y, x + w, y + h, x, y + h])
    }

    /** A mark that keeps its size, such as an eye, whatever the pose does to its place. */
    dot(color: Color, x: number, y: number, w = 1, h = 1): this {
        const [px = 0, py = 0] = this.points([x, y])
        this.paint.fillStyle = PALETTE[this.pose.all ?? color]
        this.paint.fillRect(Math.round(px - w / 2), Math.round(py - h / 2), w, h)
        return this
    }
}

/** A disc of light in steps, for the holes in the dark. Made once for each radius. */
const discs = new Map<number, HTMLCanvasElement>()

export function lightDisc(radius: number): HTMLCanvasElement {
    const r = Math.max(4, Math.round(radius / 4) * 4)
    const known = discs.get(r)
    if (known !== undefined) {
        return known
    }
    const canvas = document.createElement('canvas')
    canvas.width = r * 2
    canvas.height = r * 2
    const paint = canvas.getContext('2d')
    if (paint !== null) {
        for (const [size, alpha] of [
            [1, 0.28],
            [0.82, 0.3],
            [0.62, 0.4],
            [0.42, 0.7],
        ] as const) {
            paint.fillStyle = `rgb(0 0 0 / ${alpha})`
            const points: number[] = []
            for (let i = 0; i < 48; i++) {
                const turn = (i / 48) * Math.PI * 2
                points.push(r + Math.cos(turn) * r * size, r + Math.sin(turn) * r * size)
            }
            fillPoints(paint, points)
        }
    }
    discs.set(r, canvas)
    return canvas
}

let warm: HTMLCanvasElement | null = null

/** The same steps, filled with the color of the flame and faint: what a light does to a wall behind it. */
export function warmDisc(): HTMLCanvasElement {
    if (warm === null) {
        const shape = lightDisc(56)
        warm = document.createElement('canvas')
        warm.width = shape.width
        warm.height = shape.height
        const paint = warm.getContext('2d')
        if (paint !== null) {
            paint.globalAlpha = 0.24
            paint.drawImage(shape, 0, 0)
            paint.globalAlpha = 1
            paint.globalCompositeOperation = 'source-in'
            paint.fillStyle = PALETTE.light3
            paint.fillRect(0, 0, warm.width, warm.height)
        }
    }
    return warm
}
