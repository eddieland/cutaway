/** Paints the floor, the guards and the line. Knows nothing of rules or fingers. */
import { lookM } from './floor.ts'
import { guardAt } from './heist.ts'
import type { GuardPose, Plan, RoutePoint } from './heist.ts'
import {
    ALARM_S,
    BOARD_H,
    BOARD_W,
    DOOR,
    FRONT_Y,
    GUARDS,
    LOCK_S,
    SAFES,
    SIGHT_HALF_RAD,
    SIGHT_M,
    VAN,
    WALLS,
} from './level.ts'

export const INK = {
    street: '#10151f',
    floor: '#1c2534',
    wall: '#8493ab',
    gold: '#ffc857',
    red: '#ff5a52',
    blue: '#8fc1ff',
    text: '#edf1f7',
    quiet: '#a4b0c2',
    guard: '#ffe9b0',
} as const

/** Both directions of the line keep to their own right, so that going in and coming out lie side by side. */
const LANE_M = 0.13
const RAYS = 26

export interface View {
    readonly ctx: CanvasRenderingContext2D
    widthPx: number
    heightPx: number
    dpr: number
    /** CSS pixels per meter, and where the board's corner is. */
    scale: number
    left: number
    top: number
    /** The parts that never change, drawn once per size. */
    still: HTMLCanvasElement
}

export function createView(canvas: HTMLCanvasElement): View {
    const ctx = canvas.getContext('2d')
    if (ctx === null) {
        throw new Error('This browser has no 2D canvas.')
    }
    return {
        ctx,
        widthPx: 0,
        heightPx: 0,
        dpr: 1,
        scale: 1,
        left: 0,
        top: 0,
        still: document.createElement('canvas'),
    }
}

/** Fits the board to the canvas. True when anything changed. */
export function fit(view: View): boolean {
    const { canvas } = view.ctx
    const w = canvas.clientWidth
    const h = canvas.clientHeight
    const dpr = Math.min(2, globalThis.devicePixelRatio || 1)
    if (w === view.widthPx && h === view.heightPx && dpr === view.dpr) {
        return false
    }
    view.widthPx = w
    view.heightPx = h
    view.dpr = dpr
    canvas.width = Math.round(w * dpr)
    canvas.height = Math.round(h * dpr)
    view.scale = Math.min((w - 10) / (BOARD_W + 0.2), (h - 4) / (BOARD_H + 0.1))
    view.left = (w - BOARD_W * view.scale) / 2
    view.top = (h - BOARD_H * view.scale) / 2
    canvas.dataset['fit'] = `${view.left},${view.top},${view.scale}`
    view.still.width = canvas.width
    view.still.height = canvas.height
    const ctx = view.still.getContext('2d')
    if (ctx !== null) {
        toMeters(ctx, view)
        paintStill(ctx)
    }
    return true
}

export function toMeters(ctx: CanvasRenderingContext2D, view: View): void {
    const s = view.scale * view.dpr
    ctx.setTransform(s, 0, 0, s, view.left * view.dpr, view.top * view.dpr)
}

function say(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, sizeM: number, ink: string): void {
    ctx.fillStyle = ink
    ctx.font = `600 ${sizeM}px system-ui, sans-serif`
    ctx.fillText(text, x, y)
}

function paintStill(ctx: CanvasRenderingContext2D): void {
    ctx.clearRect(-50, -50, 100, 100)
    ctx.fillStyle = INK.floor
    ctx.fillRect(0, 0, BOARD_W, FRONT_Y)
    ctx.strokeStyle = 'rgb(255 255 255 / 3.5%)'
    ctx.lineWidth = 0.03
    ctx.beginPath()
    for (let x = 1; x < BOARD_W; x++) {
        ctx.moveTo(x, 0)
        ctx.lineTo(x, FRONT_Y)
    }
    for (let y = 1; y < FRONT_Y; y++) {
        ctx.moveTo(0, y)
        ctx.lineTo(BOARD_W, y)
    }
    ctx.stroke()
    ctx.strokeStyle = INK.wall
    ctx.lineWidth = 0.17
    ctx.lineCap = 'square'
    ctx.beginPath()
    for (const w of WALLS) {
        ctx.moveTo(w.ax, w.ay)
        ctx.lineTo(w.bx, w.by)
    }
    ctx.stroke()
    // The locked door.
    ctx.strokeStyle = INK.gold
    ctx.lineWidth = 0.13
    ctx.lineCap = 'butt'
    ctx.beginPath()
    ctx.moveTo(DOOR.ax, DOOR.ay)
    ctx.lineTo(DOOR.bx, DOOR.by)
    ctx.stroke()
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    say(ctx, `locked, ${LOCK_S} s`, 6.5, 9.72, 0.42, INK.gold)
    for (const safe of SAFES) {
        ctx.fillStyle = '#3b485e'
        ctx.strokeStyle = INK.gold
        ctx.lineWidth = 0.07
        ctx.beginPath()
        ctx.roundRect(safe.x - 0.42, safe.y - 0.42, 0.84, 0.84, 0.12)
        ctx.fill()
        ctx.stroke()
        ctx.beginPath()
        ctx.arc(safe.x, safe.y, 0.2, 0, Math.PI * 2)
        ctx.moveTo(safe.x, safe.y - 0.2)
        ctx.lineTo(safe.x, safe.y + 0.2)
        ctx.moveTo(safe.x - 0.2, safe.y)
        ctx.lineTo(safe.x + 0.2, safe.y)
        ctx.stroke()
        const side = safe.id === 'far' ? -0.55 : 0.55
        ctx.textAlign = safe.id === 'far' ? 'right' : 'left'
        say(ctx, `$${safe.take.toLocaleString('en-US')}`, safe.x + side, safe.y - 0.17, 0.41, INK.gold)
        say(ctx, `${safe.crackS} s`, safe.x + side, safe.y + 0.27, 0.36, INK.quiet)
    }
    // The van.
    ctx.fillStyle = '#d7dfec'
    ctx.beginPath()
    ctx.roundRect(VAN.x - 1.15, VAN.y - 0.5, 2.3, 1, 0.2)
    ctx.fill()
    ctx.fillStyle = '#3b485e'
    ctx.beginPath()
    ctx.roundRect(VAN.x + 0.62, VAN.y - 0.4, 0.3, 0.8, 0.08)
    ctx.fill()
}

const pose: GuardPose = { x: 0, y: 0, face: 0 }

export function paintGuards(ctx: CanvasRenderingContext2D, timeS: number, alert: readonly number[]): void {
    for (let g = 0; g < GUARDS.length; g++) {
        guardAt(g, timeS, pose)
        const hot = alert[g] ?? 0
        const glow = ctx.createRadialGradient(pose.x, pose.y, 0.2, pose.x, pose.y, SIGHT_M)
        glow.addColorStop(0, hot > 0 ? `rgb(255 90 82 / ${0.45 + hot * 0.3})` : 'rgb(255 226 150 / 46%)')
        glow.addColorStop(1, hot > 0 ? `rgb(255 90 82 / ${0.2 + hot * 0.2})` : 'rgb(255 226 150 / 14%)')
        ctx.fillStyle = glow
        ctx.beginPath()
        ctx.moveTo(pose.x, pose.y)
        for (let r = 0; r <= RAYS; r++) {
            const a = pose.face - SIGHT_HALF_RAD + (2 * SIGHT_HALF_RAD * r) / RAYS
            const dx = Math.cos(a)
            const dy = Math.sin(a)
            const m = lookM(pose.x, pose.y, dx, dy, SIGHT_M)
            ctx.lineTo(pose.x + dx * m, pose.y + dy * m)
        }
        ctx.closePath()
        ctx.fill()
        ctx.save()
        ctx.translate(pose.x, pose.y)
        ctx.rotate(pose.face)
        ctx.fillStyle = INK.guard
        ctx.strokeStyle = '#2a2208'
        ctx.lineWidth = 0.06
        ctx.beginPath()
        ctx.ellipse(0, 0, 0.21, 0.38, 0, 0, Math.PI * 2)
        ctx.fill()
        ctx.stroke()
        ctx.fillStyle = '#4a3c10'
        ctx.beginPath()
        ctx.arc(0.05, 0, 0.17, 0, Math.PI * 2)
        ctx.fill()
        ctx.restore()
    }
}

export interface Lane {
    x: number
    y: number
}

/** The line as it is seen, each point moved a little to the walker's right. */
export function lanesOf(points: readonly RoutePoint[]): Lane[] {
    return points.map((p, i) => {
        const a = points[Math.max(0, i - 2)] ?? p
        const b = points[Math.min(points.length - 1, i + 2)] ?? p
        const m = Math.hypot(b.x - a.x, b.y - a.y)
        return m < 1e-6
            ? { x: p.x, y: p.y }
            : { x: p.x - ((b.y - a.y) / m) * LANE_M, y: p.y + ((b.x - a.x) / m) * LANE_M }
    })
}

function trace(ctx: CanvasRenderingContext2D, lane: readonly Lane[], from: number, to: number): void {
    ctx.beginPath()
    for (let i = Math.max(0, from); i <= Math.min(to, lane.length - 1); i++) {
        const p = lane[i]
        if (p !== undefined) {
            ctx.lineTo(p.x, p.y)
        }
    }
    ctx.stroke()
}

/** Blue on the way in, gold once there is something in the bag, dots where the way home was filled in. */
export function paintLine(
    ctx: CanvasRenderingContext2D,
    plan: Plan,
    lane: readonly Lane[],
    drawn: number,
    alpha: number,
): void {
    const last = lane.length - 1
    const loot = plan.lootAt < 0 ? last : plan.lootAt
    ctx.globalAlpha = alpha
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.lineWidth = 0.13
    for (const [from, to, dotted] of [
        [0, Math.min(drawn - 1, last), false],
        [Math.max(0, drawn - 1), last, true],
    ] as const) {
        ctx.setLineDash(dotted ? [0.02, 0.27] : [])
        if (from < loot) {
            ctx.strokeStyle = INK.blue
            trace(ctx, lane, from, Math.min(to, loot))
        }
        if (to > loot) {
            ctx.strokeStyle = INK.gold
            trace(ctx, lane, Math.max(from, loot), to)
        }
    }
    ctx.setLineDash([])
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    for (const stop of plan.stops) {
        const p = lane[stop.at]
        if (stop.kind === 'wait' && p !== undefined) {
            ctx.fillStyle = stop.at > loot ? INK.gold : INK.blue
            ctx.beginPath()
            ctx.arc(p.x, p.y, 0.36, 0, Math.PI * 2)
            ctx.fill()
            say(ctx, String(stop.seconds), p.x, p.y + 0.02, 0.46, '#0e1420')
        }
    }
    ctx.globalAlpha = 1
}

export function ring(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, ink: string, width = 0.08): void {
    ctx.strokeStyle = ink
    ctx.lineWidth = width
    ctx.beginPath()
    ctx.arc(x, y, r, 0, Math.PI * 2)
    ctx.stroke()
}

/** Words on the board, with a dark edge, kept inside it. */
export function label(
    ctx: CanvasRenderingContext2D,
    text: string,
    x: number,
    y: number,
    ink: string,
    sizeM = 0.55,
): void {
    ctx.font = `700 ${sizeM}px system-ui, sans-serif`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    const half = ctx.measureText(text).width / 2 + 0.15
    const at = Math.max(half, Math.min(BOARD_W - half, x))
    ctx.lineWidth = 0.22
    ctx.lineJoin = 'round'
    ctx.strokeStyle = '#0c1019'
    ctx.strokeText(text, at, y)
    ctx.fillStyle = ink
    ctx.fillText(text, at, y)
}

export function clockText(timeS: number): string {
    const s = Math.floor(timeS + 1e-6)
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

/** The clock in the street, and the red floor once the alarm goes. */
export function paintClock(ctx: CanvasRenderingContext2D, timeS: number): void {
    const late = timeS >= ALARM_S
    if (late) {
        ctx.fillStyle = `rgb(255 60 50 / ${0.12 + 0.08 * Math.sin(timeS * 3)})`
        ctx.fillRect(0, 0, BOARD_W, FRONT_Y)
    }
    ctx.textAlign = 'left'
    ctx.textBaseline = 'middle'
    say(ctx, clockText(timeS), 0.2, 15.5, 1.05, late ? INK.red : timeS >= ALARM_S - 10 ? INK.gold : INK.text)
    say(ctx, late ? 'ALARM' : `alarm at ${clockText(ALARM_S)}`, 0.22, 16.4, 0.46, late ? INK.red : INK.quiet)
}
