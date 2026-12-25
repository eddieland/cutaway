import type { Shot } from './foes.ts'
/**
 * The Douser: a snuffer as tall as a door that has put out every light in the tower. It goes for whatever burns, and
 * that is how to beat it: it cannot tell the hero from a cast with weight, and when it comes down on one it is stuck
 * in the wax for a while.
 */
import { TILE } from './motion.ts'

export type BossState =
    | 'asleep'
    | 'wake'
    | 'pace'
    | 'crouch'
    | 'leap'
    | 'hold'
    | 'fall'
    | 'stun'
    | 'draw'
    | 'rush'
    | 'lift'
    | 'rain'
    | 'dying'
    | 'gone'

export interface Boss {
    x: number
    y: number
    vx: number
    vy: number
    face: number
    hp: number
    state: BossState
    t: number
    /** Blows that still show. */
    flinch: number
    /** Attacks so far, which decide what comes next. */
    turn: number
    /** Frames left in the wax rather than merely tired. */
    waxed: boolean
    aimX: number
    /** From 0 to 1: how far the loft has gone dark, in the second half. */
    dark: number
}

export interface Wave {
    x: number
    readonly face: number
    life: number
}

/** A blow takes 1, and 2 while it lies stunned, so that striking without looking is no way to win. */
export const BOSS_HP = 72
export const BOSS_HALF_W = 17
export const BOSS_H = 40
export const FLOOR_Y = 12 * TILE
const LEFT = 2 * TILE + BOSS_HALF_W
const RIGHT = 26 * TILE - BOSS_HALF_W
export const WAVE_HALF_W = 6
export const WAVE_H = 13

export function createBoss([col, row]: readonly [number, number]): Boss {
    return {
        x: col * TILE,
        y: row * TILE,
        vx: 0,
        vy: 0,
        face: -1,
        hp: BOSS_HP,
        state: 'asleep',
        t: 0,
        flinch: 0,
        turn: 0,
        waxed: false,
        aimX: 0,
        dark: 0,
    }
}

function enter(boss: Boss, state: BossState): void {
    boss.state = state
    boss.t = 0
}

/** Touching it hurts, except while it is down. */
export function bossBites(boss: Boss): boolean {
    return !['asleep', 'wake', 'stun', 'dying', 'gone'].includes(boss.state)
}

function next(boss: Boss, toX: number): void {
    const angry = boss.hp <= BOSS_HP / 2
    const order: readonly BossState[] = angry
        ? ['crouch', 'draw', 'crouch', 'lift', 'draw']
        : ['crouch', 'draw', 'crouch', 'lift']
    boss.face = toX < boss.x ? -1 : 1
    enter(boss, order[boss.turn % order.length] ?? 'crouch')
    boss.turn += 1
}

export interface BossWorld {
    readonly aimX: number
    readonly aimY: number
    /** Where a cast with weight stands, if one does. */
    readonly castX: number | null
    readonly shots: Shot[]
    readonly waves: Wave[]
}

/** What the rest of the game should notice this frame. */
export type BossDid = 'slam' | 'waxed' | 'roar' | 'dead' | 'step' | null

function land(boss: Boss, world: BossWorld): BossDid {
    boss.y = FLOOR_Y
    boss.vy = 0
    boss.waxed = world.castX !== null && Math.abs(world.castX - boss.x) < BOSS_HALF_W + 9
    enter(boss, 'stun')
    if (boss.waxed) {
        return 'waxed'
    }
    world.waves.push({ x: boss.x - 14, face: -1, life: 95 }, { x: boss.x + 14, face: 1, life: 95 })
    return 'slam'
}

function goSideways(boss: Boss): boolean {
    boss.x += boss.vx
    const inside = Math.max(LEFT, Math.min(RIGHT, boss.x))
    const wall = inside !== boss.x
    boss.x = inside
    return wall
}

export function stepBoss(boss: Boss, world: BossWorld): BossDid {
    boss.t += 1
    boss.flinch = Math.max(0, boss.flinch - 1)
    const angry = boss.hp <= BOSS_HP / 2
    const goal = angry && boss.state !== 'dying' && boss.state !== 'gone' ? 1 : 0
    boss.dark += (goal - boss.dark) * 0.02
    const { t } = boss
    switch (boss.state) {
        case 'asleep':
        case 'gone': {
            return null
        }
        case 'wake': {
            if (t === 30) {
                return 'roar'
            }
            if (t > 80) {
                enter(boss, 'pace')
            }
            return null
        }
        case 'pace': {
            boss.face = world.aimX < boss.x ? -1 : 1
            boss.vx = boss.face * (angry ? 0.8 : 0.55)
            goSideways(boss)
            if (t > (angry ? 34 : 56)) {
                next(boss, world.aimX)
            }
            return t % 18 === 0 ? 'step' : null
        }
        case 'crouch': {
            if (t > (angry ? 24 : 32)) {
                boss.aimX = Math.max(LEFT, Math.min(RIGHT, world.aimX))
                boss.vx = (boss.aimX - boss.x) / 26
                boss.vy = -7
                enter(boss, 'leap')
            }
            return null
        }
        case 'leap': {
            goSideways(boss)
            boss.vy += 0.27
            boss.y += boss.vy
            if (t >= 26) {
                boss.vx = 0
                enter(boss, 'hold')
            }
            return null
        }
        case 'hold': {
            // A moment above its mark: long enough to be gone from under it.
            boss.x += Math.max(-1.2, Math.min(1.2, world.aimX - boss.x)) * (t < 8 ? 1 : 0)
            if (t > 18) {
                boss.vy = 5
                enter(boss, 'fall')
            }
            return null
        }
        case 'fall': {
            boss.vy = Math.min(9, boss.vy + 0.7)
            boss.y += boss.vy
            return boss.y >= FLOOR_Y ? land(boss, world) : null
        }
        case 'stun': {
            if (t > (boss.waxed ? 108 : angry ? 34 : 50)) {
                boss.waxed = false
                enter(boss, 'pace')
            }
            return null
        }
        case 'draw': {
            boss.vx = -boss.face * 0.35
            goSideways(boss)
            if (t > (angry ? 26 : 36)) {
                boss.vx = boss.face * (angry ? 4.6 : 4)
                enter(boss, 'rush')
            }
            return null
        }
        case 'rush': {
            const wall = goSideways(boss)
            const onCast = world.castX !== null && Math.abs(world.castX - boss.x) < 14
            if (wall || onCast || t > 90) {
                boss.vx = 0
                boss.waxed = onCast
                enter(boss, 'stun')
                return onCast ? 'waxed' : 'step'
            }
            return null
        }
        case 'lift': {
            boss.y += (FLOOR_Y - 84 - boss.y) * 0.08
            boss.x += (14 * TILE - boss.x) * 0.05
            if (t > 40) {
                enter(boss, 'rain')
            }
            return null
        }
        case 'rain': {
            const every = angry ? 11 : 15
            if (t % every === 0) {
                const i = t / every
                world.shots.push({ x: boss.x, y: boss.y - 8, vx: ((i * 5) % 7) * 0.72 - 2.16, vy: -2.6, life: 200 })
            }
            if (t > 92) {
                boss.vy = 3
                enter(boss, 'fall')
            }
            return null
        }
        case 'dying': {
            if (boss.y < FLOOR_Y) {
                boss.y = Math.min(FLOOR_Y, boss.y + 3)
            }
            if (t > 130) {
                enter(boss, 'gone')
                return 'dead'
            }
            return null
        }
    }
}

export function hurtBoss(boss: Boss, by: number): boolean {
    if (['asleep', 'wake', 'dying', 'gone'].includes(boss.state)) {
        return false
    }
    const open = boss.state === 'stun'
    boss.hp = Math.max(0, boss.hp - by * (open ? 2 : 1))
    // The whole bell lights up only when it hurts.
    boss.flinch = open ? 9 : 6
    if (boss.hp === 0) {
        boss.vx = 0
        enter(boss, 'dying')
    }
    return true
}
