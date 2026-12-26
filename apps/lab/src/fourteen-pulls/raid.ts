import { createRng } from '../../../../packages/core/src/rng.ts'
import type { Rng } from '../../../../packages/core/src/rng.ts'

export const MOVES = ['pyre', 'crown', 'fault', 'pinch'] as const
export type Move = (typeof MOVES)[number]
export type Role = 'ward' | 'knife' | 'mender' | 'bolt'
export type Phase = 'ready' | 'raid' | 'council' | 'fallen'

export const WARNING_S: Record<Move, number> = { pyre: 1.62, crown: 1.94, fault: 1.06, pinch: 1.35 }
export const OPPOSITE: Record<Move, Move> = { pyre: 'crown', crown: 'pyre', fault: 'pinch', pinch: 'fault' }
export const SHAPE = { pyreRadius: 58, crownRadius: 48, faultHalfWidth: 41, pinchGap: 29 }
export const CASTS_S = [0.55, 7, 13.6, 20.2, 27]
export const BURN_S = 30
export const END_S = 35
export const MAX_PULLS = 14
export const ROSTER: readonly { name: string; role: Role; angle: number; radius: number }[] = [
    { name: 'Rook', role: 'ward', angle: 1.05, radius: 27 },
    { name: 'Flint', role: 'ward', angle: 2.08, radius: 25 },
    { name: 'Moss', role: 'ward', angle: 4.72, radius: 27 },
    { name: 'Vex', role: 'knife', angle: 0.18, radius: 36 },
    { name: 'Ibis', role: 'knife', angle: 3, radius: 39 },
    { name: 'Pike', role: 'knife', angle: 5.58, radius: 37 },
    { name: 'Wick', role: 'mender', angle: 1.32, radius: 54 },
    { name: 'Lune', role: 'mender', angle: 2.42, radius: 52 },
    { name: 'Fenn', role: 'mender', angle: 4.11, radius: 51 },
    { name: 'Sable', role: 'bolt', angle: 0.71, radius: 65 },
    { name: 'Yarrow', role: 'bolt', angle: 3.48, radius: 65 },
    { name: 'Moth', role: 'bolt', angle: 5.16, radius: 64 },
]

const STATS: Record<Role, { hp: number; speed: number; damage: number }> = {
    ward: { hp: 2.08, speed: 36, damage: 0.8 },
    knife: { hp: 1.28, speed: 49, damage: 1.3 },
    mender: { hp: 1.24, speed: 36, damage: 0.55 },
    bolt: { hp: 1.18, speed: 42, damage: 1.32 },
}

interface Point {
    x: number
    y: number
}

interface Memory {
    skill: number
    exposed: boolean
    hit: boolean
}

export interface Raider extends Point {
    name: string
    role: Role
    home: Point
    target: Point
    escape: Record<Move, Point>
    memory: Record<Move, Memory>
    nerve: number
    speed: number
    maxHp: number
    hp: number
    moveAtS: number
    read: Move | null
    hitAtS: number
    dodgedAtS: number
    threatened: boolean
    learned: Move | null
    pastDeath: Move | null
    death: Move | null
}

interface Habit {
    move: Move | null
    streak: number
    traps: number
}

export interface Cast {
    move: Move
    slot: number
    impactS: number
}

export interface Impact {
    move: Move
    atS: number
    hits: number
    dodges: number
    trapped: number
    kills: number
}

function freshMemory(): Memory {
    return { skill: 0, exposed: false, hit: false }
}

function safeSpots(home: Point, angle: number, radius: number, index: number): Record<Move, Point> {
    const side = home.x >= 0 ? 1 : -1
    return {
        pyre: { x: Math.cos(angle) * (78 + (index % 3) * 6), y: Math.sin(angle) * (78 + (index % 3) * 6) },
        crown: { x: Math.cos(angle) * radius * 0.45, y: Math.sin(angle) * radius * 0.45 },
        fault: { x: side * (54 + (index % 3) * 8), y: home.y * 0.83 },
        pinch: { x: home.x * 0.28, y: home.y * 1.18 },
    }
}

function recruit(rng: Rng, entry: (typeof ROSTER)[number], index: number): Raider {
    const angle = entry.angle + rng.range(-0.12, 0.12)
    const radius = entry.radius + rng.range(-4, 4)
    const home = { x: Math.cos(angle) * radius, y: Math.sin(angle) * radius }
    const hp = entry.name === 'Rook' ? 4.35 : STATS[entry.role].hp
    return {
        ...home,
        name: entry.name,
        role: entry.role,
        home,
        target: home,
        escape: safeSpots(home, angle, radius, index),
        memory: { pyre: freshMemory(), crown: freshMemory(), fault: freshMemory(), pinch: freshMemory() },
        nerve: rng.range(0.02, 0.62) + index * 0.015,
        speed: STATS[entry.role].speed * rng.range(0.88, 1.12),
        maxHp: hp,
        hp,
        moveAtS: 0,
        read: null,
        hitAtS: -10,
        dodgedAtS: -10,
        threatened: false,
        learned: null,
        pastDeath: null,
        death: null,
    }
}

export function danger(move: Move, x: number, y: number, margin = 0): boolean {
    switch (move) {
        case 'pyre': {
            return x * x + y * y < (SHAPE.pyreRadius + margin) ** 2
        }
        case 'crown': {
            return x * x + y * y > (SHAPE.crownRadius - margin) ** 2
        }
        case 'fault': {
            return Math.abs(x) < SHAPE.faultHalfWidth + margin
        }
        case 'pinch': {
            return Math.abs(x) > SHAPE.pinchGap - margin
        }
    }
}

function walk(raider: Raider, dtS: number, drilled: boolean) {
    const dx = raider.target.x - raider.x
    const dy = raider.target.y - raider.y
    const distance = Math.hypot(dx, dy)
    if (distance > 0) {
        const step = Math.min(1, ((drilled ? 93 : raider.speed) * dtS) / distance)
        raider.x += dx * step
        raider.y += dy * step
    }
}

export class Raid {
    readonly guild: Raider[]
    readonly habits: Habit[] = CASTS_S.map(() => ({ move: null, streak: 0, traps: 0 }))
    readonly plays: Move[] = []
    readonly journal: Impact[] = []
    readonly attempts: { hp: number; alive: number; trapped: number; opener: Impact | undefined }[] = []
    phase: Phase = 'ready'
    pull = 0
    timeS = 0
    hp = 100
    alive = ROSTER.length
    queued: Move = 'pyre'
    cast: Cast | null = null
    lastImpact: Impact | null = null
    traps = 0
    private prepared = -1

    constructor(seed: number) {
        const rng = createRng(seed)
        this.guild = ROSTER.map((entry, index) => recruit(rng, entry, index))
    }

    start(move: Move) {
        if (this.phase !== 'ready' && this.phase !== 'council') {
            return
        }
        this.phase = 'raid'
        this.pull += 1
        this.timeS = 0
        this.hp = 100
        this.alive = this.guild.length
        this.cast = null
        this.lastImpact = null
        this.prepared = -1
        this.queued = move
        this.plays.length = 0
        this.journal.length = 0
        for (const raider of this.guild) {
            raider.x = raider.home.x
            raider.y = raider.home.y
            raider.target = raider.home
            raider.hp = raider.maxHp
            raider.read = null
            raider.moveAtS = 0
            raider.hitAtS = -10
            raider.dodgedAtS = -10
            raider.death = null
        }
    }

    forecast(slot: number): Move | null {
        if (this.pull + Number(this.phase === 'council') >= MAX_PULLS) {
            return null
        }
        const habit = this.habits[slot]
        return habit && habit.streak >= 2 ? habit.move : null
    }

    private prepare(slot: number) {
        this.prepared = slot
        const read = this.forecast(slot)
        const habit = this.habits[slot]
        if (!read || !habit) {
            return
        }
        for (const raider of this.guild) {
            const belief = 0.35 + habit.streak * 0.24 - habit.traps * 0.09
            if (raider.hp > 0 && raider.nerve < belief) {
                raider.read = read
                raider.moveAtS = this.timeS
                raider.target = raider.escape[read]
            }
        }
    }

    private warn(move: Move, slot: number) {
        this.plays.push(move)
        this.cast = { move, slot, impactS: this.timeS + WARNING_S[move] }
        for (const raider of this.guild) {
            if (raider.hp <= 0) {
                continue
            }
            raider.threatened = danger(move, raider.x, raider.y)
            if (!danger(move, raider.x, raider.y, 5) && !danger(move, raider.target.x, raider.target.y, 5)) {
                continue
            }
            const skill = raider.memory[move].skill
            // A caller who sounded certain costs the squad time when they call the wrong refuge.
            const habit = this.habits[slot]
            const wrong = raider.read !== null && raider.read !== move
            const doubtS = wrong
                ? Math.max(0.03, 0.92 + (habit?.streak ?? 0) * 0.105 - this.pull * 0.018 - (habit?.traps ?? 0) * 0.16)
                : 0
            const reactionS = this.pull >= MAX_PULLS ? 0.09 : Math.max(0.045, 0.91 + raider.nerve * 0.77 - skill * 0.55)
            raider.moveAtS = this.timeS + reactionS + doubtS
            raider.target = raider.escape[move]
        }
    }

    private strike(cast: Cast) {
        const { move, slot } = cast
        const result = { move, atS: this.timeS, hits: 0, dodges: 0, trapped: 0, kills: 0 }
        for (const raider of this.guild) {
            if (raider.hp <= 0) {
                continue
            }
            const memory = raider.memory[move]
            memory.exposed ||= raider.threatened || danger(move, raider.home.x, raider.home.y)
            if (danger(move, raider.x, raider.y)) {
                const trap =
                    raider.read !== null &&
                    raider.read !== move &&
                    danger(move, raider.escape[raider.read].x, raider.escape[raider.read].y)
                memory.hit = true
                raider.hitAtS = this.timeS
                raider.hp = Math.max(0, raider.hp - (trap ? 1.63 : 1.32))
                result.hits += 1
                result.trapped += Number(trap)
                if (raider.hp === 0) {
                    raider.death = move
                    result.kills += 1
                }
            } else if (raider.threatened || raider.read === move) {
                raider.dodgedAtS = this.timeS
                result.dodges += 1
            }
            raider.read = null
            raider.target = raider.home
            raider.moveAtS = this.timeS + 0.51
        }
        const habit = this.habits[slot]
        if (habit && result.trapped > 0) {
            habit.traps += 1
        }
        this.alive -= result.kills
        this.traps += result.trapped
        this.lastImpact = result
        this.journal.push(result)
        this.cast = null
    }

    private finish(fallen: boolean) {
        this.phase = fallen ? 'fallen' : 'council'
        this.attempts.push({
            hp: this.hp,
            alive: this.alive,
            opener: this.journal[0],
            trapped: this.journal.reduce((n, hit) => n + hit.trapped, 0),
        })
        for (const [slot, habit] of this.habits.entries()) {
            const move = this.plays[slot]
            if (move === undefined) {
                continue
            }
            habit.streak = habit.move === move ? habit.streak + 1 : 1
            habit.move = move
        }
        for (const raider of this.guild) {
            raider.pastDeath = raider.death
            raider.learned = null
            for (const move of MOVES) {
                if (!this.plays.includes(move)) {
                    continue
                }
                const memory = raider.memory[move]
                const gain = memory.hit ? 0.51 : memory.exposed ? 0.3 : 0.105
                if (memory.skill < 1.35 && (memory.hit || (memory.exposed && raider.learned === null))) {
                    raider.learned = move
                }
                memory.skill = Math.min(1.65, memory.skill + gain)
                memory.hit = false
                memory.exposed = false
            }
            if (raider.death !== null) {
                raider.learned = raider.death
            }
        }
    }

    step(dtS: number): Phase {
        if (this.phase !== 'raid') {
            return this.phase
        }
        this.timeS += dtS
        const slot = this.plays.length
        const nextS = slot === 0 && this.forecast(slot) ? 1.6 : CASTS_S[slot]
        if (nextS !== undefined && this.prepared < slot && this.timeS >= nextS - 1.55) {
            this.prepare(slot)
        }
        if (nextS !== undefined && this.timeS >= nextS) {
            this.warn(this.queued, slot)
        }

        let damage = 0
        let menders = 0
        for (const raider of this.guild) {
            if (raider.hp <= 0) {
                continue
            }
            if (this.timeS >= raider.moveAtS) {
                walk(raider, dtS, this.pull >= MAX_PULLS)
            }
            damage += STATS[raider.role].damage
            if (raider.role === 'mender') {
                menders += 1
            }
        }
        if (this.cast === null && menders > 0) {
            for (const raider of this.guild) {
                if (raider.hp > 0) {
                    raider.hp = Math.min(raider.maxHp, raider.hp + menders * 0.025 * dtS)
                }
            }
        }
        if (this.cast && this.timeS >= this.cast.impactS) {
            this.strike(this.cast)
        }

        // The surviving line can crack the core only after the last spell.
        const burn = this.timeS >= BURN_S
        const focus = 0.56 + (this.pull - 1) * 0.115 + Math.max(0, this.pull - 10) * 0.09
        this.hp = Math.max(0, this.hp - damage * (burn ? 1.35 * focus : 0.14) * dtS)
        if (this.hp === 0) {
            this.finish(true)
        } else if (this.timeS >= END_S || (this.timeS >= BURN_S && this.alive === 0)) {
            this.finish(false)
        }
        return this.phase
    }
}
