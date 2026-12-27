// The reticle: one small canvas at the screen center that carries everything the eye reads without leaving the aim
// point (docs/FEEL.md 4.3 and 4.4). A crosshair per weapon, honest about the simulated spread; hit, crit and kill
// markers; the Lance's charge ring and speed pips; the grapple pip; the wall-run timer.
//
// It runs on real time (hit stop never freezes a marker) and redraws only when something it shows has changed:
// standing still with nothing happening costs a dozen comparisons a frame and no pixels.

import { v3len } from '../../sim/math.ts'
import { MOVE } from '../../sim/tuning.ts'
import {
    GRAPPLE_ATTACHED,
    GRAPPLE_FLYING,
    WEAPON_KICKSHOT,
    WEAPON_LANCE,
    WEAPON_STITCH,
    WEAPON_THUMPER,
} from '../../sim/types.ts'
import type { Actor, SimEvent } from '../../sim/types.ts'
import { KICKSHOT, LANCE, stitchConeDeg } from '../../sim/weapons.ts'
import type { Frame, Game } from '../api.ts'
import { BONE, GOLD, MAGENTA, VERMILION, el } from './style.ts'

export type Reticle = {
    onEvent(e: SimEvent): void
    /** `grappleTarget`: a surface or an enemy the hook would bite is under the crosshair, in range. */
    frame(f: Frame, actor: Actor, grappleTarget: boolean): void
    resize(width: number, height: number, scale: number): void
    reset(): void
}

const DEG = Math.PI / 180
const TAU = Math.PI * 2
const INK = 'rgb(16 19 26)'
// The ink edge under every stroke: opaque and this much wider, so a pale mark holds on a pale wall or a white flash.
const EDGE = 3
const WHITE = '#FFFFFF'
// Player light is the weapon accent mixed halfway to white (docs/ART.md): the Lance's, for a full charge.
const LANCE_PALE = '#A6BEFF'

// Markers (FEEL 4.3).
const HIT_S = 0.11
const CRIT_S = 0.14
const KILL_S = 0.26
const HIT_GAP = 5
const HIT_GAP_PER_DAMAGE = 1 / 20
const HIT_GAP_DAMAGE_MAX = 240 // a Lance crit at speed: past this the marker would leave the canvas
const HIT_LEN = 7
const CRIT_SCALE = 1.25
const KILL_SCALE = 1.6
const KILL_FLY = 8
const DIAG = Math.SQRT1_2

// Crosshairs (FEEL 4.4). Lengths are design pixels at 1080p; spread radii are real angles through the live lens.
const TICK_LEN = 6
const STITCH_GAP_MIN = 3
const KICK_PULSE = 10
const KICK_PULSE_S = 0.25
const THUMP_RADIUS = 9
const THUMP_PULSE = 8
const THUMP_PULSE_S = 0.3
const LANCE_OPEN = 28
const LANCE_CLOSED = 4
const LANCE_FLASH_S = 0.24
const LANCE_PIP_SPEEDS = [12, 16, 20]
const LANCE_PIP_Y = 44
const LANCE_PIP_DX = 11
const ANIM_TAIL_S = 0.32 // the longest pulse: redraw every frame this long after a shot

// Clear of the widest spread ring at any field of view, so the pip never reads as part of a crosshair. Lower left:
// the weapon sits lower right, and a magenta ring between the muzzle and the crosshair reads as part of the shot.
const GRAPPLE_X = -62
const GRAPPLE_Y = 62
const GRAPPLE_R = 6.5
const WALL_Y = 70
const WALL_HALF = 36

const SIG_COUNT = 16
const SEG_MAX = 16

export function createReticle(game: Game, parent: HTMLElement): Reticle {
    const canvas = el('canvas', 'fw-reticle')
    parent.appendChild(canvas)
    const ctx = canvas.getContext('2d')

    let viewHeight = 1080
    let scale = 1
    let pixelRatio = 1
    let force = true

    let hitBornS = -10
    let hitDamage = 0
    let hitCrit = false
    let hitTick = -1
    let killBornS = -10
    let fireBornS = -10
    let fullSinceS = -1
    let cooldownTop = 1
    let cooldownPrev = 0

    // What the last drawn frame showed, quantized to what a pixel can tell apart.
    const sig = new Float64Array(SIG_COUNT)
    let sigAt = 0
    let sigChanged = false

    function note(v: number): void {
        if (sig[sigAt] !== v) {
            sig[sigAt] = v
            sigChanged = true
        }
        sigAt++
    }

    // Straight strokes are collected and drawn twice: a dark pass EDGE / 2 larger all round, then the color.
    const segs = new Float32Array(SEG_MAX * 4)
    let segCount = 0

    function seg(x0: number, y0: number, x1: number, y1: number): void {
        if (segCount === SEG_MAX) return
        const i = segCount * 4
        segs[i] = x0
        segs[i + 1] = y0
        segs[i + 2] = x1
        segs[i + 3] = y1
        segCount++
    }

    function strokeSegs(c: CanvasRenderingContext2D, width: number, color: string, alpha: number): void {
        c.beginPath()
        for (let i = 0; i < segCount * 4; i += 4) {
            const dx = segs[i + 2] - segs[i]
            const dy = segs[i + 3] - segs[i + 1]
            const l = Math.sqrt(dx * dx + dy * dy)
            const ux = l > 0 ? dx / l : 0
            const uy = l > 0 ? dy / l : 0
            c.moveTo(segs[i] - ux * EDGE * 0.5, segs[i + 1] - uy * EDGE * 0.5)
            c.lineTo(segs[i + 2] + ux * EDGE * 0.5, segs[i + 3] + uy * EDGE * 0.5)
        }
        c.globalAlpha = alpha
        c.strokeStyle = INK
        c.lineWidth = width + EDGE
        c.stroke()
        c.beginPath()
        for (let i = 0; i < segCount * 4; i += 4) {
            c.moveTo(segs[i], segs[i + 1])
            c.lineTo(segs[i + 2], segs[i + 3])
        }
        c.globalAlpha = alpha
        c.strokeStyle = color
        c.lineWidth = width
        c.stroke()
        segCount = 0
    }

    /** Strokes the current path (arcs and rings) with the same dark edge. */
    function strokePath(c: CanvasRenderingContext2D, width: number, color: string, alpha: number): void {
        c.globalAlpha = alpha
        c.strokeStyle = INK
        c.lineWidth = width + EDGE
        c.stroke()
        c.strokeStyle = color
        c.lineWidth = width
        c.stroke()
    }

    function ring(c: CanvasRenderingContext2D, x: number, y: number, r: number, from: number, to: number): void {
        c.beginPath()
        c.arc(x, y, r, from, to)
    }

    function dot(c: CanvasRenderingContext2D, alpha: number): void {
        c.globalAlpha = alpha
        c.fillStyle = INK
        c.fillRect(-1 - EDGE * 0.5, -1 - EDGE * 0.5, 2 + EDGE, 2 + EDGE)
        c.fillStyle = BONE
        c.fillRect(-1, -1, 2, 2)
    }

    function cross(gap: number): void {
        seg(gap, 0, gap + TICK_LEN, 0)
        seg(-gap, 0, -gap - TICK_LEN, 0)
        seg(0, gap, 0, gap + TICK_LEN)
        seg(0, -gap, 0, -gap - TICK_LEN)
    }

    function diagonals(gap: number, len: number): void {
        const a = gap * DIAG
        const b = (gap + len) * DIAG
        seg(a, a, b, b)
        seg(-a, a, -b, b)
        seg(a, -a, b, -b)
        seg(-a, -a, -b, -b)
    }

    function drawGrapple(c: CanvasRenderingContext2D, a: Actor, target: boolean, cooling: number): void {
        const x = GRAPPLE_X
        const y = GRAPPLE_Y
        if (a.grapple === GRAPPLE_ATTACHED) {
            // The ring is the rope's clock: it drains toward the automatic release.
            const left = 1 - a.grappleTicks / MOVE.grappleMaxTicks
            ring(c, x, y, GRAPPLE_R, 0, TAU)
            strokePath(c, 1.5, MAGENTA, 0.3)
            ring(c, x, y, GRAPPLE_R, -Math.PI / 2, -Math.PI / 2 + TAU * (left < 0 ? 0 : left))
            strokePath(c, 2, MAGENTA, 1)
        } else if (a.grapple === GRAPPLE_FLYING) {
            ring(c, x, y, GRAPPLE_R, 0, TAU)
            strokePath(c, 2, MAGENTA, 1)
        } else if (cooling > 0) {
            ring(c, x, y, GRAPPLE_R, 0, TAU)
            strokePath(c, 1.5, MAGENTA, 0.25)
            ring(c, x, y, GRAPPLE_R, -Math.PI / 2, -Math.PI / 2 + TAU * (1 - cooling))
            strokePath(c, 1.5, MAGENTA, 0.8)
            return
        } else {
            ring(c, x, y, GRAPPLE_R, 0, TAU)
            strokePath(c, target ? 2 : 1.5, MAGENTA, target ? 1 : 0.5)
            if (!target) return
        }
        // Solid: the hook has, or would have, something to bite.
        c.globalAlpha = 1
        c.fillStyle = MAGENTA
        c.beginPath()
        c.arc(x, y, 2.6, 0, TAU)
        c.fill()
    }

    function drawLancePips(c: CanvasRenderingContext2D, lit: number, alpha: number): void {
        for (let i = 0; i < LANCE_PIP_SPEEDS.length; i++) {
            const x = (i - 1) * LANCE_PIP_DX
            c.beginPath()
            c.moveTo(x, LANCE_PIP_Y - 3.4)
            c.lineTo(x + 3.4, LANCE_PIP_Y)
            c.lineTo(x, LANCE_PIP_Y + 3.4)
            c.lineTo(x - 3.4, LANCE_PIP_Y)
            c.closePath()
            if (i < lit) {
                c.globalAlpha = alpha * 0.8
                c.strokeStyle = INK
                c.lineWidth = 2.5
                c.stroke()
                c.globalAlpha = alpha
                c.fillStyle = LANCE_PALE
                c.fill()
            } else {
                strokePath(c, 1, BONE, alpha * 0.4)
            }
        }
    }

    function frame(f: Frame, a: Actor, grappleTarget: boolean): void {
        const c = ctx
        if (c === null) return
        const t = f.time
        const weapon = a.weapon
        // Design pixels per unit of tan(angle), through the lens as it is this frame (the speed kick included), so a
        // spread ring always covers exactly the cone the simulation draws from.
        const lens = (viewHeight * 0.5) / Math.tan(game.camera.fov * DEG * 0.5) / scale
        const speed = v3len(a.vel)
        const charge = a.charge

        const cooldown = a.grappleCooldown
        if (cooldown > cooldownPrev) cooldownTop = cooldown
        cooldownPrev = cooldown
        const cooling = cooldown > 0 && cooldownTop > 0 ? cooldown / cooldownTop : 0

        if (weapon === WEAPON_LANCE && charge >= 1) {
            if (fullSinceS < 0) fullSinceS = t
        } else {
            fullSinceS = -1
        }
        const flashing = fullSinceS >= 0 && t - fullSinceS < LANCE_FLASH_S

        let spreadPx = 0
        if (weapon === WEAPON_STITCH) {
            spreadPx = Math.tan(stitchConeDeg(speed, a.bloom) * DEG) * lens
            if (spreadPx < STITCH_GAP_MIN) spreadPx = STITCH_GAP_MIN
        } else if (weapon === WEAPON_KICKSHOT) {
            spreadPx = Math.tan(KICKSHOT.outerDeg * DEG) * lens
        }
        let pips = 0
        if (weapon === WEAPON_LANCE) for (let i = 0; i < 3; i++) if (speed >= LANCE_PIP_SPEEDS[i]) pips++

        const hitLife = hitCrit ? CRIT_S : HIT_S
        const hitAge = t - hitBornS
        const killAge = t - killBornS
        const fireAge = t - fireBornS
        const animating = hitAge < hitLife || killAge < KILL_S || fireAge < ANIM_TAIL_S || flashing

        sigAt = 0
        sigChanged = force
        note(a.alive ? 1 : 0)
        note(weapon)
        note(Math.round(spreadPx * 4))
        note(Math.round(charge * 240))
        note(a.switchTicks > 0 ? 1 : 0)
        note(a.ammo[weapon] > 0 ? 1 : 0)
        note(a.grapple)
        note(Math.round(cooling * 60))
        note(grappleTarget ? 1 : 0)
        note(a.grapple === GRAPPLE_ATTACHED ? a.grappleTicks >> 2 : 0)
        note(a.wallRunning ? a.wallTicks >> 1 : -1)
        note(pips)
        note(fullSinceS >= 0 ? a.chargeHeldTicks >> 2 : -1)
        note(animating ? 1 : 0) // one more draw after the last animated frame clears it
        if (!sigChanged && !animating) return
        force = false

        c.setTransform(1, 0, 0, 1, 0, 0)
        c.clearRect(0, 0, canvas.width, canvas.height)
        if (!a.alive) return
        const m = pixelRatio * scale
        c.setTransform(m, 0, 0, m, canvas.width * 0.5, canvas.height * 0.5)
        c.lineCap = 'butt'

        // A weapon on its way up, or an empty one, cannot fire: the crosshair says so by stepping back.
        const ready = (a.switchTicks > 0 ? 0.45 : 1) * (a.ammo[weapon] > 0 ? 1 : 0.45)

        if (weapon === WEAPON_STITCH) {
            cross(spreadPx)
            strokeSegs(c, 2, BONE, ready)
        } else if (weapon === WEAPON_KICKSHOT) {
            const p = fireAge < KICK_PULSE_S ? 1 - fireAge / KICK_PULSE_S : 0
            const r = spreadPx + KICK_PULSE * p * p
            // Four arcs on the diagonals: the pattern's outer ring, open where the eye wants to see the target.
            for (let q = 0; q < 4; q++) {
                const mid = Math.PI / 4 + (q * Math.PI) / 2
                ring(c, 0, 0, r, mid - 0.44, mid + 0.44)
                strokePath(c, 2, BONE, ready)
            }
        } else if (weapon === WEAPON_THUMPER) {
            const p = fireAge < THUMP_PULSE_S ? 1 - fireAge / THUMP_PULSE_S : 0
            const r = THUMP_RADIUS + THUMP_PULSE * p * p
            ring(c, 0, 0, r, Math.PI * 0.15, Math.PI * 0.85)
            strokePath(c, 2, BONE, ready)
            ring(c, 0, 0, r, Math.PI * 1.15, Math.PI * 1.85)
            strokePath(c, 2, BONE, ready)
            // The shell drops: a ladder under the aim point, never above it.
            seg(-3, r + 7, 3, r + 7)
            seg(-2, r + 13, 2, r + 13)
            strokeSegs(c, 1.5, BONE, ready * 0.8)
        } else if (weapon === WEAPON_LANCE) {
            const r = LANCE_OPEN + (LANCE_CLOSED - LANCE_OPEN) * (charge > 1 ? 1 : charge)
            if (fullSinceS >= 0) {
                // Full: the ring flashes, then burns steady while the hold clock drains around it.
                const on = !flashing || Math.floor((t - fullSinceS) / 0.06) % 2 === 0
                ring(c, 0, 0, r, 0, TAU)
                strokePath(c, 2.5, on ? LANCE_PALE : WHITE, ready)
                const left = 1 - a.chargeHeldTicks / LANCE.holdTicks
                ring(c, 0, 0, r + 6, -Math.PI / 2, -Math.PI / 2 + TAU * (left < 0 ? 0 : left))
                strokePath(c, 1.5, LANCE_PALE, ready * 0.9)
            } else {
                ring(c, 0, 0, r, 0, TAU)
                strokePath(c, charge > 0 ? 2 : 1.5, BONE, ready * (charge > 0 ? 1 : 0.5))
            }
            drawLancePips(c, pips, ready)
        }
        dot(c, ready)

        drawGrapple(c, a, grappleTarget, cooling)

        if (a.wallRunning) {
            const left = 1 - a.wallTicks / MOVE.wallRunTicks
            seg(-WALL_HALF, WALL_Y - 3, -WALL_HALF, WALL_Y + 3)
            seg(WALL_HALF, WALL_Y - 3, WALL_HALF, WALL_Y + 3)
            strokeSegs(c, 1, BONE, 0.5)
            if (left > 0) {
                seg(-WALL_HALF * left, WALL_Y, WALL_HALF * left, WALL_Y)
                // Bone, not verdigris: the panel behind it is verdigris, and the ink edge does the rest.
                strokeSegs(c, 2, BONE, 1)
            }
        }

        if (hitAge < hitLife) {
            const p = hitAge / hitLife
            const size = hitCrit ? CRIT_SCALE : 1
            const damage = hitDamage > HIT_GAP_DAMAGE_MAX ? HIT_GAP_DAMAGE_MAX : hitDamage
            // It lands a touch wide and snaps in: the snap is what reads as contact.
            const gap = (HIT_GAP + damage * HIT_GAP_PER_DAMAGE) * size * (1 + 0.3 * (1 - p) * (1 - p))
            const alpha = 1 - p * p * p
            diagonals(gap, HIT_LEN * size)
            strokeSegs(c, 2, hitCrit ? GOLD : WHITE, alpha)
            if (hitCrit) {
                ring(c, 0, 0, gap + HIT_LEN * size + 3, 0, TAU)
                c.globalAlpha = alpha
                c.strokeStyle = GOLD
                c.lineWidth = 1
                c.stroke()
            }
        }
        if (killAge < KILL_S) {
            const p = killAge / KILL_S
            const out = 1 - (1 - p) * (1 - p)
            diagonals((HIT_GAP + 5) * KILL_SCALE + KILL_FLY * out, HIT_LEN * KILL_SCALE)
            strokeSegs(c, 2.5, VERMILION, 1 - p * p * p)
        }
        c.globalAlpha = 1
    }

    function onEvent(e: SimEvent): void {
        if (e.type === 'hit') {
            // Hurting yourself is not a hit, and neither is being hit.
            if (e.actor !== game.localActor || e.victim === game.localActor) return
            const tick = game.world.tick
            if (tick === hitTick) {
                // Pellets and a pierce land on one tick: one marker, their damage summed.
                hitDamage += e.damage
                hitCrit = hitCrit || e.crit
            } else {
                hitTick = tick
                hitDamage = e.damage
                hitCrit = e.crit
            }
            hitBornS = game.frame.time
            if (e.killed) killBornS = game.frame.time
        } else if (e.type === 'fire') {
            if (e.actor === game.localActor) fireBornS = game.frame.time
        }
    }

    function resize(_width: number, height: number, hudScale: number): void {
        viewHeight = height
        scale = hudScale
        const ratio = window.devicePixelRatio || 1
        pixelRatio = ratio > 3 ? 3 : ratio
        // Room for the widest honest ring (3.6 degrees at the narrowest field of view) plus the pulse and the pips.
        let side = Math.round(0.15 * height + 90 * scale)
        if (side < 300) side = 300
        side += side & 1
        canvas.width = Math.round(side * pixelRatio)
        canvas.height = Math.round(side * pixelRatio)
        canvas.style.width = `${side}px`
        canvas.style.height = `${side}px`
        // Whole pixels: a centered canvas on an odd viewport would sit on a half pixel and blur every line.
        canvas.style.left = `${Math.round((_width - side) * 0.5)}px`
        canvas.style.top = `${Math.round((height - side) * 0.5)}px`
        force = true
    }

    function reset(): void {
        hitBornS = -10
        killBornS = -10
        fireBornS = -10
        hitTick = -1
        fullSinceS = -1
        cooldownPrev = 0
        force = true
    }

    return { onEvent, frame, resize, reset }
}
