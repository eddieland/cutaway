/**
 * The three kinds of small foe, and what they throw. Each says what it is about to do before it does it: `state` is
 * what the picture shows, `t` counts the frames in it.
 *
 * With `Power.weight` a cast is as good as the hero to them: `Aim` is whichever of the two they go for.
 */
import { TILE, boxHits, cellAt, isSolid, ledgeUnder } from './motion.ts'
import type { Grid } from './motion.ts'
import type { FoeKind } from './rooms.ts'

export type FoeState = 'walk' | 'warn' | 'rush' | 'rest' | 'hang' | 'dive' | 'rise' | 'sit' | 'spit'

export interface Foe {
    readonly name: string
    readonly kind: FoeKind
    x: number
    /** Under its feet. */
    y: number
    vx: number
    vy: number
    face: number
    hp: number
    state: FoeState
    t: number
    /** Frames it still flinches from a blow. */
    flinch: number
    readonly homeX: number
    readonly homeY: number
    aimX: number
    aimY: number
}

export interface Aim {
    readonly x: number
    readonly y: number
}

export interface Shot {
    x: number
    y: number
    vx: number
    vy: number
    life: number
}

/**
 * Half width, height, and blows it takes. `struck` is the half width and height that a blow finds, which is all that
 * one sees of it. What touches the hero is smaller: a wing tip hurts nobody.
 */
export const FOES: Readonly<
    Record<FoeKind, { halfW: number; h: number; hp: number; struck: readonly [halfW: number, h: number] }>
> = {
    cobble: { halfW: 7, h: 13, hp: 2, struck: [11, 24] },
    flitch: { halfW: 6, h: 11, hp: 1, struck: [10, 16] },
    spoutling: { halfW: 7, h: 17, hp: 3, struck: [10, 28] },
}

const FALL = 0.3

export function createFoe(name: string, kind: FoeKind, col: number, row: number): Foe {
    const x = (col + 0.5) * TILE
    const y = row * TILE
    return {
        name,
        kind,
        x,
        y,
        vx: 0,
        vy: 0,
        face: -1,
        hp: FOES[kind].hp,
        state: kind === 'cobble' ? 'walk' : kind === 'flitch' ? 'hang' : 'sit',
        t: 0,
        flinch: 0,
        homeX: x,
        homeY: y,
        aimX: x,
        aimY: y,
    }
}

function enter(foe: Foe, state: FoeState): void {
    foe.state = state
    foe.t = 0
}

/** Whether there is ground a little ahead, and no wall. */
function canWalk(grid: Grid, foe: Foe, by: number): boolean {
    const { halfW, h } = FOES[foe.kind]
    const x = foe.x + by
    if (boxHits(grid, x, foe.y, halfW, h) || x < halfW || x > grid.w * TILE - halfW) {
        return false
    }
    const foot = Math.floor((x + Math.sign(by) * (halfW - 2)) / TILE)
    const under = cellAt(grid, foot, Math.floor(foe.y / TILE))
    return isSolid(under) || under === 2
}

function slide(foe: Foe, grid: Grid): void {
    if (foe.vx !== 0 && canWalk(grid, foe, foe.vx)) {
        foe.x += foe.vx
    }
    foe.vy = Math.min(4, foe.vy + FALL)
    const { halfW, h } = FOES[foe.kind]
    const to = foe.y + foe.vy
    if (boxHits(grid, foe.x, to, halfW, h) || ledgeUnder(grid, foe.x, foe.y, to, halfW)) {
        foe.y = (Math.ceil(to / TILE) - 1) * TILE
        foe.vy = 0
    } else {
        foe.y = to
    }
}

/** Rolls to and fro. When it sees you ahead on its own floor it draws itself in, and then it comes. */
function stepCobble(foe: Foe, aim: Aim, grid: Grid): void {
    const ahead = (aim.x - foe.x) * foe.face
    const level = Math.abs(aim.y - foe.y) < 20
    // A foe of one kind is never in a state of another kind's.
    // oxlint-disable-next-line typescript/switch-exhaustiveness-check -- so the last case is all the rest
    switch (foe.state) {
        case 'walk': {
            foe.vx = foe.face * 0.5
            if (!canWalk(grid, foe, foe.vx)) {
                foe.face = -foe.face
            } else if (level && ahead > 0 && ahead < 92 && foe.t > 24) {
                enter(foe, 'warn')
            }
            break
        }
        case 'warn': {
            foe.vx = 0
            if (foe.t > 26) {
                enter(foe, 'rush')
            }
            break
        }
        case 'rush': {
            foe.vx = foe.face * 2
            if (foe.t > 40 || !canWalk(grid, foe, foe.vx)) {
                enter(foe, 'rest')
            }
            break
        }
        default: {
            foe.vx = 0
            if (foe.t > 44) {
                foe.face = aim.x < foe.x ? -1 : 1
                enter(foe, 'walk')
            }
        }
    }
    slide(foe, grid)
}

/** Hangs in the air. It marks where you are, waits long enough for you not to be there, and drops on it. */
function stepFlitch(foe: Foe, aim: Aim): void {
    // oxlint-disable-next-line typescript/switch-exhaustiveness-check -- as above
    switch (foe.state) {
        case 'hang': {
            foe.x += (foe.homeX + Math.sin(foe.t / 50) * 18 - foe.x) * 0.05
            foe.y += (foe.homeY + Math.sin(foe.t / 21) * 5 - foe.y) * 0.05
            foe.face = aim.x < foe.x ? -1 : 1
            if (foe.t > 70 && Math.abs(aim.x - foe.x) < 104 && Math.abs(aim.y - foe.y) < 104) {
                enter(foe, 'warn')
            }
            break
        }
        case 'warn': {
            foe.y -= 0.35
            if (foe.t === 20) {
                foe.aimX = aim.x
                foe.aimY = aim.y - 6
            }
            if (foe.t > 30) {
                const far = Math.max(1, Math.hypot(foe.aimX - foe.x, foe.aimY - foe.y))
                foe.vx = ((foe.aimX - foe.x) / far) * 3
                foe.vy = ((foe.aimY - foe.y) / far) * 3
                foe.face = foe.vx < 0 ? -1 : 1
                enter(foe, 'dive')
            }
            break
        }
        case 'dive': {
            foe.x += foe.vx
            foe.y += foe.vy
            const there = (foe.aimX - foe.x) * foe.vx + (foe.aimY - foe.y) * foe.vy
            if (there < 0 || foe.t > 60) {
                enter(foe, 'rise')
            }
            break
        }
        default: {
            foe.vx *= 0.9
            foe.vy *= 0.8
            foe.x += foe.vx + Math.max(-1.1, Math.min(1.1, (foe.homeX - foe.x) * 0.03))
            foe.y += foe.vy + Math.max(-1.1, Math.min(1.1, (foe.homeY - foe.y) * 0.04))
            if (foe.t > 90) {
                enter(foe, 'hang')
            }
        }
    }
}

/** Rooted. It swells, and lobs a drop that comes down where you stand. */
function stepSpoutling(foe: Foe, aim: Aim, shots: Shot[], grid: Grid): void {
    foe.vx = 0
    const dx = aim.x - foe.x
    if (foe.state === 'sit') {
        foe.face = dx < 0 ? -1 : 1
        if (foe.t > 80 && Math.abs(dx) < 160 && Math.abs(aim.y - foe.y) < 130) {
            enter(foe, 'warn')
        }
    } else if (foe.state === 'warn') {
        if (foe.t > 28) {
            enter(foe, 'spit')
            const vy = -4.4
            const g = 0.16
            const fall = Math.max(24, (-vy + Math.sqrt(Math.max(0, vy * vy + 2 * g * (aim.y - foe.y + 10)))) / g)
            const vx = Math.max(-3, Math.min(3, dx / fall))
            shots.push({ x: foe.x, y: foe.y - 16, vx, vy, life: 200 })
        }
    } else if (foe.t > 20) {
        enter(foe, 'sit')
    }
    slide(foe, grid)
}

export function stepFoe(foe: Foe, aim: Aim, shots: Shot[], grid: Grid): void {
    foe.t += 1
    if (foe.flinch > 0) {
        foe.flinch -= 1
        if (foe.kind === 'flitch') {
            foe.x += foe.vx
        } else {
            slide(foe, grid)
        }
        foe.vx *= 0.86
        return
    }
    if (foe.kind === 'cobble') {
        stepCobble(foe, aim, grid)
    } else if (foe.kind === 'flitch') {
        stepFlitch(foe, aim)
    } else {
        stepSpoutling(foe, aim, shots, grid)
    }
}

/** False when it is spent. */
export function stepShot(shot: Shot, grid: Grid): boolean {
    shot.vy = Math.min(4.5, shot.vy + 0.16)
    shot.x += shot.vx
    shot.y += shot.vy
    shot.life -= 1
    return shot.life > 0 && !isSolid(cellAt(grid, Math.floor(shot.x / TILE), Math.floor(shot.y / TILE)))
}
