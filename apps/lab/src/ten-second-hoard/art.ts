/** What things look like. Loot is painted once per kind and size, then stamped. */
import { BLADE, SHIELD } from './rules.ts'

/** Each color has a mark of its own too: a bar across, a round hole, or nothing. */
export const PAINT = ['#ff5a3c', '#3aa8ff', '#ffd640'] as const
const DARK = ['#6e1509', '#0a3a75', '#7a5200'] as const
export const INK = '#120f1f'
export const BONE = '#f4ecdc'

type Pen = CanvasRenderingContext2D

function outline(pen: Pen, shape: number, r: number): void {
    pen.beginPath()
    if (shape === BLADE) {
        pen.moveTo(0, -r * 1.35)
        pen.lineTo(r * 0.44, -r * 0.8)
        pen.lineTo(r * 0.44, r * 0.32)
        pen.lineTo(r * 0.92, r * 0.32)
        pen.lineTo(r * 0.92, r * 0.68)
        pen.lineTo(r * 0.27, r * 0.68)
        pen.lineTo(r * 0.27, r * 1.22)
        pen.lineTo(-r * 0.27, r * 1.22)
        pen.lineTo(-r * 0.27, r * 0.68)
        pen.lineTo(-r * 0.92, r * 0.68)
        pen.lineTo(-r * 0.92, r * 0.32)
        pen.lineTo(-r * 0.44, r * 0.32)
        pen.lineTo(-r * 0.44, -r * 0.8)
    } else if (shape === SHIELD) {
        pen.moveTo(-r * 0.92, -r * 0.92)
        pen.lineTo(r * 0.92, -r * 0.92)
        pen.lineTo(r * 0.92, r * 0.1)
        pen.quadraticCurveTo(r * 0.8, r * 0.75, 0, r * 1.12)
        pen.quadraticCurveTo(-r * 0.8, r * 0.75, -r * 0.92, r * 0.1)
    } else {
        pen.arc(0, 0, r * 0.98, 0, 7)
    }
    pen.closePath()
}

/** A piece at the origin. `r` is in whatever units the pen is in. */
export function paintPiece(pen: Pen, color: number, shape: number, r: number): void {
    const paint = PAINT[color] ?? BONE
    const dark = DARK[color] ?? INK
    pen.lineJoin = 'round'
    outline(pen, shape, r)
    pen.lineWidth = r * 0.42
    pen.strokeStyle = INK
    pen.stroke()
    pen.fillStyle = paint
    pen.fill()
    pen.save()
    pen.clip()
    pen.fillStyle = 'rgba(255,255,255,0.35)'
    pen.fillRect(-r * 1.4, -r * 1.4, r * 1.4, r * 2.8)
    pen.fillStyle = dark
    if (color === 0) {
        pen.rotate(-0.6)
        pen.fillRect(-r * 2, -r * 0.2, r * 4, r * 0.4)
        pen.rotate(0.6)
    } else if (color === 1) {
        pen.beginPath()
        pen.arc(0, shape === BLADE ? -r * 0.2 : 0, r * (shape === BLADE ? 0.3 : 0.42), 0, 7)
        pen.fill()
    }
    pen.restore()
}

export interface Stamps {
    stamp: (color: number, shape: number, size: number) => HTMLCanvasElement
    glow: (color: number) => HTMLCanvasElement
    shadow: HTMLCanvasElement
}

function paper(width: number, height: number): { canvas: HTMLCanvasElement; pen: Pen } {
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.ceil(width))
    canvas.height = Math.max(1, Math.ceil(height))
    const pen = canvas.getContext('2d')
    if (pen === null) {
        throw new Error('This browser cannot draw on a canvas')
    }
    return { canvas, pen }
}

function blob(rgb: string, middle: number): HTMLCanvasElement {
    const { canvas, pen } = paper(128, 128)
    const fade = pen.createRadialGradient(64, 64, 0, 64, 64, 64)
    fade.addColorStop(0, `rgba(${rgb},${middle})`)
    fade.addColorStop(0.5, `rgba(${rgb},${middle * 0.45})`)
    fade.addColorStop(1, `rgba(${rgb},0)`)
    pen.fillStyle = fade
    pen.fillRect(0, 0, 128, 128)
    return canvas
}

/** Half the width of a stamp for a piece of this radius. */
export const half = (r: number) => r * 1.7

export function createStamps(radiusOf: (size: number) => number, pixelsPerUnit: number): Stamps {
    const all = new Map<number, HTMLCanvasElement>()
    for (const size of [1, 2, 4]) {
        for (let kind = 0; kind < 9; kind++) {
            const r = radiusOf(size)
            const { canvas, pen } = paper(half(r) * 2 * pixelsPerUnit, half(r) * 2 * pixelsPerUnit)
            pen.translate(canvas.width / 2, canvas.height / 2)
            pen.scale(pixelsPerUnit, pixelsPerUnit)
            paintPiece(pen, Math.floor(kind / 3), kind % 3, r)
            all.set(kind * 10 + size, canvas)
        }
    }
    const nothing = paper(1, 1).canvas
    const glows = [blob('255,110,70', 0.8), blob('80,175,255', 0.8), blob('255,220,90', 0.8)]
    return {
        stamp: (color, shape, size) => all.get((color * 3 + shape) * 10 + size) ?? nothing,
        glow: (color) => glows[color] ?? nothing,
        shadow: blob('0,0,0', 0.75),
    }
}

/** The floor: worn rings around the place where bosses stand. */
export function paintFloor(width: number, height: number, x: number, y: number, unit: number): HTMLCanvasElement {
    const { canvas, pen } = paper(width, height)
    const light = pen.createRadialGradient(x, y, 0, x, y, Math.hypot(width, height) * 0.6)
    light.addColorStop(0, '#352c52')
    light.addColorStop(0.5, '#211b36')
    light.addColorStop(1, '#120f1f')
    pen.fillStyle = light
    pen.fillRect(0, 0, width, height)
    pen.strokeStyle = 'rgba(255,255,255,0.045)'
    pen.lineWidth = 2 * unit
    for (let ring = 1; ring < 14; ring++) {
        const r = ring * 62 * unit
        pen.beginPath()
        pen.arc(x, y, r, 0, 7)
        pen.stroke()
        for (let i = 0; i < ring * 5; i++) {
            const at = (i / (ring * 5)) * Math.PI * 2 + ring * 0.7
            pen.beginPath()
            pen.moveTo(x + Math.cos(at) * r, y + Math.sin(at) * r)
            pen.lineTo(x + Math.cos(at) * (r + 62 * unit), y + Math.sin(at) * (r + 62 * unit))
            pen.stroke()
        }
    }
    return canvas
}

interface Look {
    skin: string
    r: number
    points: number
    /** How far the points stick out, as a share of the radius. */
    spike: number
    teeth: number
}

const LOOKS: readonly Look[] = [
    { skin: '#9a93ab', r: 44, points: 5, spike: 0.05, teeth: 0 },
    { skin: '#7f9a8f', r: 52, points: 7, spike: 0.12, teeth: 2 },
    { skin: '#b07cc0', r: 58, points: 24, spike: 0.03, teeth: 9 },
    { skin: '#79a860', r: 62, points: 14, spike: 0.34, teeth: 4 },
    { skin: '#7d4a57', r: 68, points: 10, spike: 0.16, teeth: 6 },
    { skin: '#ded6f0', r: 74, points: 18, spike: 0.24, teeth: 7 },
]

export const bossRadius = (index: number) => LOOKS[index]?.r ?? 50
export const bossSkin = (index: number) => LOOKS[index]?.skin ?? BONE

export type Mood = 'awake' | 'dazed' | 'dead'

/** A boss at the origin, `r` across its middle. `white` is 0 to 1: a hit, or the moment before it bursts. */
export function paintBoss(pen: Pen, index: number, r: number, timeS: number, mood: Mood, white: number): void {
    const look = LOOKS[index]
    if (look === undefined) {
        return
    }
    pen.lineJoin = 'round'
    pen.beginPath()
    const turns = look.points * 2
    for (let i = 0; i <= turns; i++) {
        const at = (i / turns) * Math.PI * 2 + timeS * (look.spike > 0.2 ? 0.25 : 0)
        const out =
            r * (i % 2 === 0 ? 1 + look.spike : 1 - look.spike * 0.4) * (1 + 0.02 * Math.sin(timeS * 5 + i * 2.4))
        pen.lineTo(Math.cos(at) * out, Math.sin(at) * out)
    }
    pen.closePath()
    pen.lineWidth = r * 0.1
    pen.strokeStyle = INK
    pen.stroke()
    pen.fillStyle = look.skin
    pen.fill()
    pen.fillStyle = 'rgba(255,255,255,0.16)'
    pen.beginPath()
    pen.ellipse(-r * 0.3, -r * 0.42, r * 0.42, r * 0.28, -0.6, 0, 7)
    pen.fill()
    pen.fillStyle = INK
    pen.strokeStyle = INK
    pen.lineWidth = r * 0.09
    for (const side of [-1, 1]) {
        const x = side * r * 0.34
        pen.beginPath()
        if (mood === 'awake') {
            pen.ellipse(x, -r * 0.12, r * 0.13, r * 0.18, 0, 0, 7)
            pen.fill()
            pen.beginPath()
            pen.moveTo(x + side * r * 0.2, -r * 0.46)
            pen.lineTo(x - side * r * 0.18, -r * 0.32)
        } else {
            pen.moveTo(x - r * 0.13, -r * 0.25)
            pen.lineTo(x + r * 0.13, r * 0.01)
            pen.moveTo(x + r * 0.13, -r * 0.25)
            pen.lineTo(x - r * 0.13, r * 0.01)
        }
        pen.stroke()
    }
    pen.beginPath()
    pen.ellipse(0, r * 0.38, r * (look.teeth > 7 ? 0.62 : 0.4), r * (mood === 'dazed' ? 0.2 : 0.13), 0, 0, 7)
    pen.fill()
    pen.fillStyle = BONE
    for (let i = 0; i < look.teeth; i++) {
        const x = ((i + 0.5) / look.teeth - 0.5) * r * (look.teeth > 7 ? 1.05 : 0.62)
        pen.beginPath()
        pen.moveTo(x - r * 0.05, r * 0.29)
        pen.lineTo(x + r * 0.05, r * 0.29)
        pen.lineTo(x, r * 0.42)
        pen.fill()
    }
    if (index === 4) {
        // Furnace: something burns inside.
        pen.strokeStyle = `rgba(255,150,60,${0.6 + 0.3 * Math.sin(timeS * 7)})`
        pen.lineWidth = r * 0.06
        pen.beginPath()
        pen.moveTo(-r * 0.75, r * 0.1)
        pen.lineTo(-r * 0.55, r * 0.35)
        pen.lineTo(-r * 0.62, r * 0.6)
        pen.moveTo(r * 0.15, -r * 0.85)
        pen.lineTo(r * 0.05, -r * 0.6)
        pen.lineTo(r * 0.25, -r * 0.5)
        pen.stroke()
    }
    if (index === 5) {
        pen.fillStyle = '#c9a227'
        pen.strokeStyle = INK
        pen.beginPath()
        pen.moveTo(-r * 0.5, -r * 0.62)
        for (let i = 0; i < 5; i++) {
            pen.lineTo(-r * 0.5 + i * r * 0.25, -r * (i % 2 === 0 ? 1.22 : 0.86))
        }
        pen.lineTo(r * 0.5, -r * 0.62)
        pen.closePath()
        pen.stroke()
        pen.fill()
    }
    if (white > 0.01) {
        pen.globalAlpha *= Math.min(1, white)
        pen.fillStyle = '#ffffff'
        pen.beginPath()
        pen.arc(0, 0, r * 1.06, 0, 7)
        pen.fill()
    }
}
