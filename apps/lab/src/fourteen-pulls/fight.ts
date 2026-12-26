/** One decision per windup. The browser samples these same paths that the bots resolve at impact. */
import { createRng } from '@cutaway/core'

export const MOVES = ['Slam', 'Ring', 'Cross', 'Cleave'] as const
export type Move = (typeof MOVES)[number]
export type Role = 'guard' | 'bow' | 'medic'
export const BEATS = 12
export const BOSS_HP = 132
export const WARNING = { Slam: 1.24, Ring: 1.08, Cross: 1.35, Cleave: 1.16 }
export const REVERSE = { Slam: 'Ring', Ring: 'Slam', Cross: 'Cleave', Cleave: 'Cross' } as const
export const INSIDE = 0.77
export const OUTSIDE = 0.63
export const ARC = Math.PI / 6

export interface Spot {
    angle: number
    radius: number
}

const quarter = Math.PI / 2
const tilt = (move: Move) => (move === 'Cross' ? 0 : quarter / 2)
const spoke = (angle: number, move: Move) => Math.round((angle - tilt(move)) / quarter) * quarter + tilt(move)

export function danger(move: Move, spot: Spot): boolean {
    switch (move) {
        case 'Slam': {
            return spot.radius <= INSIDE
        }
        case 'Ring': {
            return spot.radius >= OUTSIDE
        }
        case 'Cross':
        case 'Cleave': {
            return Math.abs(spot.angle - spoke(spot.angle, move)) <= ARC
        }
    }
}

const names = ['Pip', 'Io', 'Kit', 'Nox', 'Bea', 'Moss', 'Rue', 'Ash', 'Bo', 'Fen', 'Lux', 'Wren']

const blank = () => ({ Slam: 0, Ring: 0, Cross: 0, Cleave: 0 })

export class Raider {
    readonly id: number
    readonly name: string
    readonly role: Role
    readonly maxHp: number
    readonly power: number
    readonly home: Spot
    readonly talent: number
    readonly trust: number
    readonly practice = blank()
    readonly seen = blank()
    readonly burns = blank()
    readonly start: Spot
    readonly goal: Spot
    readonly impact: Spot
    hp: number
    jitterS = 0
    delayS = 0
    travelS = 0
    fooled = false
    hit = false
    healed = false
    deaths = 0
    doubts = 0
    diedTo: Move | null = null
    escaped: Move | null = null

    constructor(id: number, talent: number, trust: number, offset: number) {
        this.id = id
        this.name = names[id] ?? ''
        this.talent = talent
        this.trust = trust
        this.role = id % 3 === 0 ? 'guard' : id % 3 === 1 ? 'bow' : 'medic'
        this.maxHp = this.role === 'guard' ? 6 : 3
        this.hp = this.maxHp
        this.power = this.role === 'guard' ? 0.9 : this.role === 'bow' ? 1.45 : 0.65
        this.home = {
            angle: (id * Math.PI) / 6 + offset,
            radius: this.role === 'guard' ? 0.56 : this.role === 'bow' ? 0.85 : 0.71,
        }
        this.start = { ...this.home }
        this.goal = { ...this.home }
        this.impact = { ...this.home }
    }
}

/** Stay on your side of the boss. Stagger ranks when three people share a gap. */
function refuge(r: Raider, move: Move, dest: Spot): void {
    const { angle, radius } = r.home
    dest.angle = angle
    dest.radius = radius
    if (move === 'Slam') {
        dest.radius = 0.9
    } else if (move === 'Ring') {
        dest.radius = 0.52
    } else {
        const gap = spoke(angle, REVERSE[move])
        dest.angle = gap + (angle - gap) * 0.29
        dest.radius = 0.54 + Math.abs(angle - gap) * 0.51
    }
}

export function dodge(r: Raider, elapsedS: number, out: Spot): void {
    const t = Math.min(1, Math.max(0, (elapsedS - r.delayS) / r.travelS))
    out.angle = r.start.angle + (r.goal.angle - r.start.angle) * t
    out.radius = r.start.radius + (r.goal.radius - r.start.radius) * t
}

interface Habit {
    move: Move | null
    count: number
}

const habit = (): Habit => ({ move: null, count: 0 })
function observe(h: Habit, move: Move): void {
    h.count = h.move === move ? h.count + 1 : 1
    h.move = move
}

export class Fight {
    readonly guild: Raider[]
    readonly history = Array.from({ length: BEATS }, habit)
    readonly recent = habit()
    readonly used = blank()
    readonly rng
    pull = 1
    beat = 0
    hp = BOSS_HP
    alive = names.length
    hits = 0
    traps = 0
    kills = 0
    dodged = 0
    guess: Move | null = null
    committed = 0
    move: Move | null = null

    constructor(seed: number) {
        this.rng = createRng(seed)
        this.guild = names.map(
            (_, i) => new Raider(i, this.rng.range(-0.22, 0.28), this.rng.range(0, 1), this.rng.range(0.085, 0.185)),
        )
    }

    get over(): boolean {
        return this.hp <= 0 || !this.alive || this.beat === BEATS
    }

    /** Before the player's decision. A familiar spot in the fight can outweigh a short run of identical tells. */
    prepare(): void {
        const old = this.history[this.beat]
        const clue = old && old.count > this.recent.count ? old : this.recent
        this.committed = 0
        this.guess = null
        this.move = null
        for (const r of this.guild) {
            // Roll once before the choice. A rehearsal of the opener in the huddle consumes no extra rolls.
            if (r.hp) {
                r.jitterS = this.rng.range(-0.11, 0.11)
            }
            r.hit = false
            r.healed = false
            r.fooled = false
            if (
                r.hp &&
                clue.move &&
                clue.count >= 3 + Math.floor(r.trust * 1.25) &&
                r.practice[clue.move] + r.seen[clue.move] * 0.4 >= 0.66 + r.trust * 0.81
            ) {
                refuge(r, clue.move, r.start)
                this.guess = clue.move
                this.committed++
            } else {
                Object.assign(r.start, r.home)
            }
        }
    }

    /** Lock the warning and plot a real run. A wrong read costs a turn and often a much longer run. */
    cast(move: Move): void {
        this.move = move
        for (const r of this.guild) {
            if (!r.hp) {
                continue
            }
            const threatened = danger(move, r.start)
            if (threatened) {
                refuge(r, move, r.goal)
            } else {
                Object.assign(r.goal, r.start)
            }
            const distance = Math.hypot(
                r.goal.radius - r.start.radius,
                ((r.goal.angle - r.start.angle) * (r.goal.radius + r.start.radius)) / 2,
            )
            r.fooled = threatened && (r.start.radius !== r.home.radius || r.start.angle !== r.home.angle)
            const hesitation = r.fooled ? Math.max(0, 1.11 + r.talent * 0.56 - r.doubts * 0.008) : 0
            const reaction = 1.27 + r.talent - r.practice[move] * 0.14 - r.seen[move] * 0.053
            r.delayS = Math.max(0.05, reaction + r.jitterS) + hesitation
            r.travelS = 0.08 + distance * 1.07
            dodge(r, WARNING[move], r.impact)
        }
    }

    strike(): void {
        const { move } = this
        if (!move) {
            throw new Error('Cast before striking')
        }
        this.hits = 0
        this.kills = 0
        this.traps = 0
        this.dodged = 0
        let medics = 0
        for (const r of this.guild) {
            if (!r.hp) {
                continue
            }
            r.seen[move]++
            r.hit = danger(move, r.impact)
            if (r.hit) {
                this.hits++
                if (r.fooled) {
                    this.traps++
                    r.doubts++
                }
                r.burns[move]++
                r.hp--
                if (!r.hp) {
                    this.alive--
                    this.kills++
                    r.deaths++
                    r.diedTo = move
                    continue
                }
            } else if (danger(move, r.start) || danger(move, r.home)) {
                this.dodged++
                if (r.diedTo === move) {
                    r.escaped = move
                }
            }
            if (r.role === 'medic' && !r.hit) {
                medics++
            }
            this.hp = Math.max(0, this.hp - r.power * (r.hit ? 0.4 : 1))
        }
        this.used[move]++
        observe(this.recent, move)
        const old = this.history[this.beat]
        if (old) {
            observe(old, move)
        }
        this.beat++
        if (this.beat % 4 === 0 && !this.over) {
            for (const r of this.guild) {
                if (medics && r.hp && r.hp < r.maxHp) {
                    medics--
                    r.healed = true
                    r.hp++
                }
            }
        }
    }

    regroup(): void {
        for (const r of this.guild) {
            for (const move of MOVES) {
                // Even the fallen hear the callouts. Running it yourself teaches more, especially a fatal mistake.
                r.practice[move] +=
                    (this.used[move] ? 0.09 : 0) +
                    (r.seen[move] ? 0.49 : 0) +
                    r.burns[move] * 0.12 +
                    (!r.hp && r.diedTo === move ? 1.38 : 0)
                r.burns[move] = 0
                r.seen[move] = 0
            }
            r.hp = r.maxHp
            r.escaped = null
            Object.assign(r.impact, r.home)
        }
        Object.assign(this.used, blank())
        this.recent.count = 0
        this.alive = names.length
        this.beat = 0
        this.pull++
        this.hp = BOSS_HP
    }
}
