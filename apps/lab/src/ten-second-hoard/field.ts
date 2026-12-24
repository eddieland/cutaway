/** The floor and the loot on it: flying, bouncing, coming to rest, and being picked up. Seen from above. */
import type { Rng } from '@cutaway/core'

import { COLORS, GRAB_S } from './rules.ts'
import type { Boss, Piece } from './rules.ts'

export const STEP_S = 1 / 120
/** How far up the screen a piece is drawn for each unit it is off the floor. */
export const LIFT = 0.45
const GRAVITY = 1500
/** Air slows a throw sideways, each second by this many e-folds: loot shoots out, then hangs and falls. */
const AIR = 2.8
const AREA = 253_500
/** The dead boss coughs up the rest in three more pops, so that something new keeps falling. */
export const POPS_S = [0, 2.3, 4.5, 6.6] as const

export type Where = 'inside' | 'field' | 'held' | 'gone'

export interface Loot extends Piece {
    where: Where
    bornS: number
    r: number
    x: number
    y: number
    z: number
    vx: number
    vy: number
    vz: number
    angle: number
    spin: number
    asleep: boolean
    /** Counts up from 0 at each thud, for a squash. */
    sinceThudS: number
}

export const radiusOf = (size: number) => (size === 4 ? 20 : size === 2 ? 12.5 : 9)

export interface Field {
    /** In units. A phone held upright is about 390 wide, and every screen has the same area of floor. */
    width: number
    height: number
    originX: number
    originY: number
    nowS: number
    loot: Loot[]
    /** Thuds of the last step, loudest size. The page plays them. */
    thuds: number
}

/** Pixels per unit for a floor of this many pixels. */
export const scaleFor = (widthPx: number, heightPx: number) => Math.sqrt((widthPx * heightPx) / AREA)

export function burst(boss: Boss, width: number, height: number, rng: Rng): Field {
    const field: Field = { width, height, originX: width / 2, originY: height * 0.44, nowS: 0, loot: [], thuds: 0 }
    for (let i = 0; i < boss.loot; i++) {
        const isBig = i < boss.bigs
        const size = isBig ? 4 : rng.chance(boss.mids) ? 2 : 1
        const r = radiusOf(size)
        // The big ones are dealt over all four pops. Of the rest, most come at once.
        const pop = isBig ? i % 4 : rng.chance(0.64) ? 0 : 1 + rng.int(3)
        // Aim at a spot of the floor, so that the whole of it fills, then find the throw that gets there.
        const toX = rng.range(r, width - r)
        const toY = rng.range(r, height - r)
        const vz = isBig ? rng.range(900, 1050) : rng.range(330, 800)
        const reach = (1 - Math.exp((-AIR * 2 * vz) / GRAVITY)) / AIR
        field.loot.push({
            color: rng.int(COLORS),
            shape: rng.int(3),
            size,
            where: 'inside',
            bornS: (POPS_S[pop] ?? 0) + rng.range(0, pop === 0 ? 0.22 : 0.1),
            r,
            x: field.originX,
            y: field.originY,
            z: 10,
            vx: (toX - field.originX) / (reach * 1.12),
            vy: (toY - field.originY) / (reach * 1.12),
            vz,
            angle: rng.range(-3, 3),
            spin: rng.range(-14, 14),
            asleep: false,
            sinceThudS: 9,
        })
    }
    return field
}

/** Push apart two pieces that lie on each other, the lighter one more. */
function spread(field: Field, piece: Loot): boolean {
    let moved = false
    for (const other of field.loot) {
        if (other === piece || other.where !== 'field' || other.z > 4) {
            continue
        }
        const reach = (piece.r + other.r) * 0.86
        const dx = piece.x - other.x
        const dy = piece.y - other.y
        if (Math.abs(dx) > reach || Math.abs(dy) > reach) {
            continue
        }
        const square = dx * dx + dy * dy
        // Nearly apart is apart, or the pile would never come to rest.
        if (square < (reach - 0.8) * (reach - 0.8) && square > 1e-4) {
            const apart = Math.sqrt(square)
            const push = ((reach - apart) * 0.12) / apart
            const mine = other.r / (piece.r + other.r)
            piece.x += dx * push * mine
            piece.y += dy * push * mine
            other.x -= dx * push * (1 - mine)
            other.y -= dy * push * (1 - mine)
            moved = true
        }
    }
    return moved
}

function stepPiece(field: Field, piece: Loot, dt: number): void {
    piece.x += piece.vx * dt
    piece.y += piece.vy * dt
    piece.angle += piece.spin * dt
    piece.sinceThudS += dt
    const { r } = piece
    if (piece.x < r || piece.x > field.width - r) {
        piece.x = Math.min(field.width - r, Math.max(r, piece.x))
        piece.vx *= -0.6
    }
    if (piece.y < r || piece.y > field.height - r) {
        piece.y = Math.min(field.height - r, Math.max(r, piece.y))
        piece.vy *= -0.6
    }
    if (piece.z > 0) {
        const slower = Math.exp(-AIR * dt)
        piece.vx *= slower
        piece.vy *= slower
    }
    piece.vz -= GRAVITY * dt
    piece.z += piece.vz * dt
    if (piece.z > 0) {
        return
    }
    piece.z = 0
    if (piece.vz < -160) {
        piece.vz *= -0.42
        piece.vx *= 0.55
        piece.vy *= 0.55
        piece.spin *= 0.5
        piece.sinceThudS = 0
        field.thuds = Math.max(field.thuds, piece.size)
        return
    }
    // On the floor: slide to a stop, and make room.
    piece.vz = 0
    const drag = Math.exp(-9 * dt)
    piece.vx *= drag
    piece.vy *= drag
    piece.spin *= drag
    const isMoved = spread(field, piece)
    piece.asleep = !isMoved && Math.hypot(piece.vx, piece.vy) < 6
}

export function stepField(field: Field, dt: number): void {
    field.nowS += dt
    field.thuds = 0
    for (const piece of field.loot) {
        if (piece.where === 'inside' && field.nowS >= piece.bornS) {
            piece.where = 'field'
        }
        if (piece.where === 'field') {
            if (field.nowS >= GRAB_S) {
                piece.where = 'gone'
            } else if (piece.asleep) {
                piece.sinceThudS += dt
            } else {
                stepPiece(field, piece, dt)
            }
        }
    }
}

const heightOf = (piece: Loot) => piece.y - piece.z * LIFT

/** The piece a tap means: the nearest, where a big one is easier to hit than the small ones around it. */
export function pieceAt(field: Field, x: number, y: number, reach: number): Loot | null {
    let best: Loot | null = null
    let bestScore = 1
    for (const piece of field.loot) {
        if (piece.where === 'field') {
            const score = Math.hypot(piece.x - x, heightOf(piece) - y) / (piece.r + reach)
            if (score < bestScore) {
                best = piece
                bestScore = score
            }
        }
    }
    return best
}

/** The first piece that a finger moving from one point to another runs over, or null. */
export function pieceAcross(
    field: Field,
    fromX: number,
    fromY: number,
    toX: number,
    toY: number,
    reach: number,
): Loot | null {
    const dx = toX - fromX
    const dy = toY - fromY
    const long = Math.max(1e-6, dx * dx + dy * dy)
    let best: Loot | null = null
    let bestAlong = 2
    for (const piece of field.loot) {
        if (piece.where === 'field') {
            const px = piece.x - fromX
            const py = heightOf(piece) - fromY
            const along = Math.min(1, Math.max(0, (px * dx + py * dy) / long))
            if (along < bestAlong && Math.hypot(px - dx * along, py - dy * along) < piece.r + reach) {
                best = piece
                bestAlong = along
            }
        }
    }
    return best
}

/** Back onto the floor from a slot at the foot of the screen. It lands in the lower half and can be taken again. */
export function throwBack(field: Field, piece: Loot, fromX: number, rng: Rng): void {
    piece.where = 'field'
    piece.asleep = false
    piece.x = Math.min(field.width - piece.r, Math.max(piece.r, fromX))
    piece.y = field.height - piece.r
    piece.z = 20
    piece.vz = rng.range(420, 560)
    piece.vx = rng.range(-120, 120)
    piece.vy = -rng.range(0.5, 1) * field.height
    piece.spin = rng.range(-16, 16)
}

/** A finger with full hands stirs the pile and takes nothing. */
export function stir(field: Field, x: number, y: number, dx: number, dy: number): void {
    for (const piece of field.loot) {
        if (piece.where === 'field' && piece.z < 6 && Math.hypot(piece.x - x, piece.y - y) < piece.r + 10) {
            piece.asleep = false
            piece.vz = 170 / Math.sqrt(piece.size)
            piece.vx += (dx * 6) / piece.size
            piece.vy += (dy * 6) / piece.size
        }
    }
}
