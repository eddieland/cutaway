/** The hundred at once: every crew a small figure with a wake behind it, red where it was seen. */
import { INK, toMeters } from './board.ts'
import type { View } from './board.ts'
import type { Spot } from './floor.ts'
import { placeAt } from './heist.ts'
import type { Fate, Night, Plan } from './heist.ts'
import { VAN } from './level.ts'

/** Seconds of the night a caught crew's burst and a guard's red look last. */
const BURST_S = 3.2

interface Ghost {
    readonly fate: Fate
    at: number
    x: number
    y: number
    face: number
    done: boolean
}

export interface Crowd {
    readonly plan: Plan
    readonly night: Night
    readonly ghosts: readonly Ghost[]
    /** Fading wakes, and beneath them everything that was walked, which stays. */
    readonly wake: CanvasRenderingContext2D
    readonly flow: CanvasRenderingContext2D
    /** How red each guard's look is, 0 to 1. */
    readonly alert: number[]
    home: number
    caught: number
    /** 1 when someone just got home, then falling. */
    cheer: number
}

function layer(view: View): CanvasRenderingContext2D {
    const canvas = document.createElement('canvas')
    canvas.width = view.still.width
    canvas.height = view.still.height
    const ctx = canvas.getContext('2d')
    if (ctx === null) {
        throw new Error('This browser has no 2D canvas.')
    }
    toMeters(ctx, view)
    ctx.lineCap = 'round'
    return ctx
}

export function gather(view: View, plan: Plan, night: Night): Crowd {
    return {
        plan,
        night,
        ghosts: night.fates.map((fate) => ({
            fate,
            at: 0,
            x: VAN.x + fate.sideX,
            y: VAN.y + fate.sideY,
            face: -Math.PI / 2,
            done: false,
        })),
        wake: layer(view),
        flow: layer(view),
        alert: [0, 0],
        home: 0,
        caught: 0,
        cheer: 0,
    }
}

const spot: Spot = { x: 0, y: 0 }

function streak(ctx: CanvasRenderingContext2D, ghost: Ghost, x: number, y: number, width: number, ink: string): void {
    ctx.lineWidth = width
    ctx.strokeStyle = ink
    ctx.beginPath()
    ctx.moveTo(ghost.x, ghost.y)
    ctx.lineTo(x, y)
    ctx.stroke()
}

/** Moves everyone to `timeS`, `stepS` after the last time, and lays down their wakes. */
export function advance(crowd: Crowd, timeS: number, stepS: number): void {
    const { wake, flow, plan } = crowd
    wake.save()
    wake.setTransform(1, 0, 0, 1, 0, 0)
    wake.globalCompositeOperation = 'destination-out'
    wake.fillStyle = `rgb(0 0 0 / ${Math.min(1, 1 - Math.exp(-stepS * 0.8))})`
    wake.fillRect(0, 0, wake.canvas.width, wake.canvas.height)
    wake.restore()
    wake.globalCompositeOperation = 'lighter'
    flow.globalCompositeOperation = 'lighter'
    for (let g = 0; g < crowd.alert.length; g++) {
        crowd.alert[g] = Math.max(0, (crowd.alert[g] ?? 0) - stepS / 2)
    }
    crowd.cheer = Math.max(0, crowd.cheer - stepS / 2)
    for (const ghost of crowd.ghosts) {
        if (ghost.done) {
            continue
        }
        const { fate } = ghost
        const over = timeS >= fate.endS
        ghost.at = placeAt(plan, fate.clock, Math.min(timeS, fate.endS), ghost.at, spot)
        const x = over ? fate.x : spot.x + fate.sideX
        const y = over ? fate.y : spot.y + fate.sideY
        const moved = Math.hypot(x - ghost.x, y - ghost.y)
        if (moved > 0.004) {
            const rich = plan.lootAt >= 0 && ghost.at >= plan.lootAt
            streak(wake, ghost, x, y, 0.1, rich ? 'rgb(255 170 50 / 13%)' : 'rgb(80 140 255 / 13%)')
            streak(flow, ghost, x, y, 0.06, rich ? 'rgb(255 170 50 / 5%)' : 'rgb(80 140 255 / 5%)')
            if (moved < 2) {
                ghost.face = Math.atan2(y - ghost.y, x - ghost.x)
            }
        }
        ghost.x = x
        ghost.y = y
        if (over) {
            ghost.done = true
            if (fate.home) {
                crowd.home++
                crowd.cheer = 1
            } else {
                crowd.caught++
                if (fate.by >= 0) {
                    crowd.alert[fate.by] = 1
                }
            }
        }
    }
}

function body(ctx: CanvasRenderingContext2D, ghost: Ghost, ink: string, bag: boolean): void {
    const c = Math.cos(ghost.face)
    const s = Math.sin(ghost.face)
    ctx.fillStyle = ink
    ctx.beginPath()
    ctx.ellipse(ghost.x, ghost.y, 0.12, 0.2, ghost.face, 0, Math.PI * 2)
    ctx.fill()
    ctx.strokeStyle = 'rgb(12 20 36 / 65%)'
    ctx.lineWidth = 0.035
    ctx.stroke()
    if (bag) {
        ctx.fillStyle = INK.gold
        ctx.beginPath()
        ctx.arc(ghost.x - c * 0.13, ghost.y - s * 0.13, 0.12, 0, Math.PI * 2)
        ctx.fill()
    }
}

export function paintLayer(view: View, layerCtx: CanvasRenderingContext2D, alpha: number): void {
    const { ctx } = view
    ctx.save()
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.globalAlpha = alpha
    ctx.globalCompositeOperation = 'lighter'
    ctx.drawImage(layerCtx.canvas, 0, 0)
    ctx.restore()
}

export function paintCrowd(view: View, crowd: Crowd, timeS: number): void {
    const { ctx } = view
    paintLayer(view, crowd.flow, 0.8)
    paintLayer(view, crowd.wake, 1)
    // The caught first, so that whoever is still walking walks over them.
    for (const ghost of crowd.ghosts) {
        if (ghost.done && !ghost.fate.home) {
            body(ctx, ghost, INK.red, false)
            const age = (timeS - ghost.fate.endS) / BURST_S
            if (age < 1) {
                ctx.strokeStyle = `rgb(255 90 82 / ${1 - age})`
                ctx.lineWidth = 0.07
                ctx.beginPath()
                ctx.arc(ghost.x, ghost.y, 0.2 + 0.9 * Math.sqrt(Math.max(0, age)), 0, Math.PI * 2)
                ctx.stroke()
            }
        }
    }
    for (const ghost of crowd.ghosts) {
        if (!ghost.done) {
            body(ctx, ghost, 'rgb(222 236 255 / 88%)', crowd.plan.lootAt >= 0 && ghost.at >= crowd.plan.lootAt)
        }
    }
    if (crowd.cheer > 0) {
        ctx.strokeStyle = `rgb(255 200 87 / ${crowd.cheer})`
        ctx.lineWidth = 0.1
        ctx.beginPath()
        ctx.roundRect(VAN.x - 1.15, VAN.y - 0.5, 2.3, 1, 0.2)
        ctx.stroke()
    }
}
