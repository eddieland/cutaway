/** What a piece is worth, what a boss asks for, and the fight. No drawing here: the bots play by this same file. */
import type { Rng } from '@cutaway/core'

export const SLOTS = 6
export const GRAB_S = 10
export const COLORS = 3

/** What a shape is good for. */
export const BLADE = 0
export const SHIELD = 1
export const ORB = 2

export interface Piece {
    color: number
    shape: number
    /** 1, 2 or 4: also its worth. */
    size: number
}

/** A hero with empty hands has this much of each: high enough that shapes matter less than colors. */
const BARE = 14

/** Three of one color double each other. */
export function isDoubled(held: readonly (Piece | null)[], color: number): boolean {
    let count = 0
    for (const piece of held) {
        count += piece?.color === color ? 1 : 0
    }
    return count >= 3
}

/** The worth of the blades, shields or orbs in the hands. */
export function worth(held: readonly (Piece | null)[], shape: number): number {
    let sum = 0
    for (const piece of held) {
        if (piece?.shape === shape) {
            sum += piece.size * (isDoubled(held, piece.color) ? 2 : 1)
        }
    }
    return sum
}

/**
 * One number for the hands. Damage, life and speed multiply, so a bit of each beats a heap of one. A hoard with the
 * three shapes in balance scores the plain sum of its worth, and a lopsided one a little less.
 */
export function power(held: readonly (Piece | null)[]): number {
    const product = (BARE + worth(held, BLADE)) * (BARE + worth(held, SHIELD)) * (BARE + worth(held, ORB))
    return 3 * (Math.cbrt(product) - BARE)
}

/** Did these hands leave a big piece on the floor for the sake of a set? The question this prototype is about. */
export function leftABigOne(held: readonly (Piece | null)[], bigsOnFloor: number): boolean {
    return bigsOnFloor > 0 && held.some((piece) => piece !== null && piece.size < 4 && isDoubled(held, piece.color))
}

export interface Boss {
    name: string
    /** The power at which the fight is an even one. */
    need: number
    /** What this boss bursts into: how many pieces, how many of them of size 4, and the share of size 2. */
    loot: number
    bigs: number
    mids: number
}

/** The first one dies to a tap. The last one bursts too, for the joy of it. */
export const BOSSES: readonly Boss[] = [
    { name: 'The Lump', need: 0, loot: 170, bigs: 2, mids: 0.1 },
    { name: 'Crag', need: 13, loot: 185, bigs: 3, mids: 0.12 },
    { name: 'Grin', need: 20, loot: 200, bigs: 4, mids: 0.15 },
    { name: 'Thorn', need: 26, loot: 215, bigs: 5, mids: 0.18 },
    { name: 'Furnace', need: 31, loot: 230, bigs: 7, mids: 0.22 },
    { name: 'The Crowned', need: 36, loot: 240, bigs: 10, mids: 0.3 },
]

export interface Blow {
    atS: number
    byHero: boolean
    /** Share of the other's whole life this blow takes. */
    share: number
}

export interface Fight {
    won: boolean
    blows: Blow[]
    lengthS: number
}

const FIGHT_S = 7.6

/**
 * The whole fight, worked out before it is shown. Blades make each blow heavier, orbs make them come faster, shields
 * make a longer life. Every blow lands between weak and strong, so a close fight can go either way.
 */
export function fight(held: readonly (Piece | null)[], boss: Boss, rng: Rng): Fight {
    const even = BARE + boss.need / 3
    const life = BARE + worth(held, SHIELD)
    const bossLife = (even * even * even) / BARE
    const blow = ((BARE + worth(held, BLADE)) * even * even) / (12 * BARE)
    const heroGap = (even * even) / (12 * (BARE + worth(held, ORB)))
    const bossGap = even / 8
    const blows: Blow[] = []
    let hero = life
    let foe = bossLife
    let heroAt = heroGap * rng.range(0.4, 0.7)
    let bossAt = bossGap * rng.range(0.4, 0.7)
    while (hero > 0 && foe > 0) {
        const luck = rng.range(0.6, 1.4)
        if (heroAt <= bossAt) {
            foe -= blow * luck
            blows.push({ atS: heroAt, byHero: true, share: (blow * luck) / bossLife })
            heroAt += heroGap
        } else {
            hero -= bossGap * luck
            blows.push({ atS: bossAt, byHero: false, share: (bossGap * luck) / life })
            bossAt += bossGap
        }
    }
    // An even fight takes the full time, and a strong hoard makes it shorter.
    const last = blows.at(-1)?.atS ?? 1
    const lengthS = Math.min(FIGHT_S, Math.max(4.5, (FIGHT_S * last) / even))
    for (const each of blows) {
        each.atS *= lengthS / last
    }
    return { won: foe <= 0, blows, lengthS }
}
