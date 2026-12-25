/**
 * A player made of code. It asks the search (`explore.ts`) for the keys that lead where it wants to go, presses them
 * in the real game, and fights what gets in the way with slow eyes: it sees foes as they were some frames ago, and
 * misses a beat now and then.
 *
 *     node src/check/bot.ts                 one game from start to end, told room by room
 *     node src/check/bot.ts --write         the same, kept as the game that the title screen shows
 *     node src/check/people.ts              several players of each skill, and where they die
 */
import { writeFile } from 'node:fs/promises'
import { isMainThread } from 'node:worker_threads'

import type { Boss } from '../play/boss.ts'
import { FOES } from '../play/foes.ts'
import type { Foe } from '../play/foes.ts'
import { Game, NEW_GAME } from '../play/game.ts'
import type { Saved } from '../play/game.ts'
import { Cell, Key, Power, TILE, cellAt } from '../play/motion.ts'
import { ALL_ROOMS, POWER_BIT, roomOf } from '../play/room.ts'
import { pack } from '../play/tape.ts'
import { explore } from './explore.ts'
import type { Goal } from './explore.ts'

export interface Skill {
    /** Frames between a thing happening and the hands knowing. */
    readonly lag: number
    /** How often, out of 100, the right key is not pressed in a fight. */
    readonly slips: number
    /** Whether it goes out of its way for every bead. */
    readonly beads: boolean
    /** Whether it knows the rooms. A stranger goes to the nearest thing not tried yet, and finds out what is where. */
    readonly knows: boolean
}

export const SKILLS: Readonly<Record<string, Skill>> = {
    'knows the way': { lag: 8, slips: 2, beads: false, knows: true },
    'wants it all': { lag: 10, slips: 5, beads: true, knows: true },
    'clumsy hands': { lag: 17, slips: 25, beads: true, knows: true },
    stranger: { lag: 15, slips: 18, beads: true, knows: false },
}

export interface Told {
    readonly done: boolean
    readonly frames: number
    readonly deaths: readonly { room: string; by: string }[]
    readonly hurts: ReadonlyMap<string, number>
    /** Frames spent in each room. */
    readonly rooms: ReadonlyMap<string, number>
    readonly log: readonly string[]
    /** Every key of the game, frame by frame: it can be played again. */
    readonly keys: Uint8Array
    readonly game: Game
}

/** Frames still to go from each tile to the goal, through what is open: a direction to look in, nothing more. */
function guessTo(game: Game, goal: Goal): (x: number, y: number) => number {
    const { room, grid } = game
    const [kind = '', name = '', next = ''] = goal.split(':')
    const { data } = room
    let at: readonly [number, number] | undefined
    if (kind === 'exit') {
        const exit = room.exits.find((it) => it.side === name && it.to === next)
        at = exit === undefined ? undefined : [exit.at[0] + 1, exit.at[1] + 1]
    } else if (kind === 'lever') {
        const lever = data.levers?.find((it) => it.gate === name)
        at = lever === undefined ? undefined : [lever.at[0], lever.at[1] - 1]
    } else if (kind === 'crack') {
        const crack = data.cracked?.find((it) => it.id === name)
        at = crack === undefined ? undefined : [crack.at[0], crack.at[1]]
    } else {
        const stands =
            kind === 'bead'
                ? data.beads?.find((it) => it.id === name)?.at
                : kind === 'sconce'
                  ? data.sconces?.[Number(name)]
                  : kind === 'power'
                    ? data.power?.at
                    : data.lamp
        at = stands === undefined ? undefined : [stands[0], stands[1] - 1]
    }
    if (at === undefined) {
        return () => 0
    }
    const far = new Int32Array(grid.w * grid.h).fill(-1)
    const queue = [at[1] * grid.w + at[0]]
    far[queue[0] ?? 0] = 0
    for (const tile of queue) {
        const col = tile % grid.w
        const row = Math.floor(tile / grid.w)
        for (const [dx, dy] of [
            [1, 0],
            [-1, 0],
            [0, 1],
            [0, -1],
        ] as const) {
            const to = (row + dy) * grid.w + col + dx
            const inside = col + dx >= 0 && col + dx < grid.w && row + dy >= 0 && row + dy < grid.h
            const cell = cellAt(grid, col + dx, row + dy)
            // A shut gate may have a plate: it counts as open here, and the search finds out.
            if (inside && far[to] === -1 && cell !== Cell.solid && cell !== Cell.cracked) {
                far[to] = (far[tile] ?? 0) + 1
                queue.push(to)
            }
        }
    }
    return (x, y) => {
        const tile = Math.floor((y - 8) / TILE) * grid.w + Math.floor(x / TILE)
        const tiles = far[tile] ?? -1
        return tiles < 0 ? 200 : tiles * 7
    }
}

interface Seen {
    readonly foes: readonly Foe[]
    readonly boss: Boss | null
    readonly shots: readonly { x: number; y: number; vx: number }[]
    readonly waves: readonly { x: number; face: number }[]
}

const { left: L, right: R, jump: J, dash: D, strike: S } = Key

/** The door from one room to the next, as the search names it. */
function exitGoal(from: string, to: string): Goal {
    return `exit:${roomOf(from).exits.find((it) => it.to === to)?.side ?? ''}:${to}`
}

export class Bot {
    private readonly game: Game
    private readonly skill: Skill
    private seed: number
    private plan: number[] = []
    private readonly memory: Seen[] = []
    /** What did not work, with these powers and these gates. */
    private readonly blocked = new Set<string>()
    private last = 0
    private here = ''
    private cameFrom = ''
    private waits = false

    constructor(game: Game, skill: Skill, person: number) {
        this.game = game
        this.skill = skill
        this.seed = person * 7919 + 17
    }

    /** The keys for the next frame. */
    think(): number {
        const { game } = this
        this.look()
        if (game.room.data.id !== this.here) {
            this.cameFrom = this.here
            this.here = game.room.data.id
        }
        if (game.mode !== 'play') {
            this.plan = []
            this.last = game.modeT % 8 < 4 ? S : 0
            return this.last
        }
        if (game.pause > 0) {
            return this.last
        }
        const fight = this.fight()
        if (fight !== null) {
            this.plan = []
            this.last = fight
            return fight
        }
        this.last = this.travel()
        return this.last
    }

    private chance(outOf100: number): boolean {
        this.seed = Math.imul(this.seed, 48271) % 0x7fffffff
        return Math.abs(this.seed) % 100 < outOf100
    }

    private look(): void {
        const { foes, boss, shots, waves } = this.game
        this.memory.push({
            foes: structuredClone(foes),
            boss: structuredClone(boss),
            shots: structuredClone(shots),
            waves: structuredClone(waves),
        })
        if (this.memory.length > this.skill.lag + 1) {
            this.memory.shift()
        }
    }

    private edge(key: number): number {
        // A key works when it goes down, so it has to come up first.
        return (this.last & key) === 0 && !this.chance(this.skill.slips) ? key : 0
    }

    private fight(): number | null {
        const { game } = this
        const { body } = game
        const seen = this.memory[0]
        if (seen === undefined || body.dash > 0 || body.back > 0) {
            return null
        }
        if (seen.boss !== null && game.boss !== null && seen.boss.state !== 'asleep') {
            return this.fightBoss(seen.boss, seen)
        }
        for (const shot of seen.shots) {
            const dx = shot.x + shot.vx * this.skill.lag - body.x
            if (Math.abs(dx) < 34 && Math.abs(shot.y - body.y + 6) < 40 && body.ground) {
                return this.edge(S) | (Math.abs(dx) > 8 ? 0 : dx > 0 ? L : R)
            }
        }
        for (const foe of seen.foes) {
            const { halfW, h } = FOES[foe.kind]
            const dx = foe.x - body.x
            const side = dx < 0 ? L : R
            const level = foe.y - h < body.y + 2 && foe.y > body.y - 24
            const near = Math.abs(dx) - halfW
            const closing = foe.state === 'rush' || foe.state === 'dive' ? 26 : 0
            if (level && near < 24 + closing) {
                const facing = Math.sign(dx) === body.face
                const next = body.ground ? undefined : this.plan.shift()
                if (next !== undefined) {
                    // On the way through the air: strike, but do not let go of where that was going.
                    this.plan.unshift(next | (facing ? this.edge(S) : 0))
                    return null
                }
                if (near < 8 && foe.flinch === 0 && foe.state !== 'rest' && body.ground && this.clear(-Math.sign(dx))) {
                    return (dx < 0 ? R : L) | this.edge(S)
                }
                return facing ? this.edge(S) : side
            }
            if (foe.kind !== 'flitch' && level && near < 70 && body.ground && this.clear(Math.sign(dx))) {
                // Wait for it a little, then go and get it.
                return foe.state === 'warn' || foe.state === 'rush' ? 0 : side
            }
        }
        return null
    }

    /** Whether the next steps that way are on solid ground. */
    private clear(side: number): boolean {
        const { grid, body } = this.game
        for (const ahead of [14, 30]) {
            const col = Math.floor((body.x + side * ahead) / TILE)
            const row = Math.round(body.y / TILE)
            const under = cellAt(grid, col, row)
            if ((under !== Cell.solid && under !== Cell.ledge) || cellAt(grid, col, row - 1) !== Cell.empty) {
                return false
            }
        }
        return true
    }

    private fightBoss(boss: Boss, seen: Seen): number {
        const { body } = this.game
        const dx = boss.x - body.x
        const side = dx < 0 ? L : R
        const away = dx < 0 ? R : L
        const far = Math.abs(dx)
        const facing = Math.sign(dx) === body.face
        for (const wave of seen.waves) {
            const to = (wave.x + wave.face * 2.5 * this.skill.lag - body.x) * wave.face
            if (to < 4 && to > -46 && body.ground) {
                return this.edge(J) | (body.vx === 0 ? 0 : side)
            }
        }
        if (!body.ground && body.vy < 0 && (this.last & J) !== 0) {
            return this.last
        }
        switch (boss.state) {
            case 'stun': {
                if (far > 38) {
                    return side
                }
                return facing ? this.edge(S) : side
            }
            case 'crouch':
            case 'leap': {
                // Not into a corner.
                return body.x < 90 ? R : body.x > 358 ? L : 0
            }
            case 'hold': {
                return boss.t > 8 && far < 40 ? this.edge(D) | (body.x < 224 ? R : L) : 0
            }
            case 'fall': {
                return far < 40 ? away : 0
            }
            case 'draw': {
                return far < 70 ? away : 0
            }
            case 'rush': {
                return far - 4 * this.skill.lag < 52 && (boss.face < 0 ? dx > 0 : dx < 0) ? side | this.edge(D) : 0
            }
            case 'lift':
            case 'rain': {
                for (const shot of seen.shots) {
                    const sx = shot.x + shot.vx * this.skill.lag - body.x
                    if (Math.abs(sx) < 16 && shot.y < body.y) {
                        return (sx > 0 ? L : R) | this.edge(S)
                    }
                }
                return far < 90 ? away : 0
            }
            case 'pace': {
                if (far > 44) {
                    return side
                }
                if (far < 32) {
                    return away
                }
                return facing ? this.edge(S) : side
            }
            case 'asleep':
            case 'wake':
            case 'dying':
            case 'gone': {
                return 0
            }
        }
    }

    /** What it wants now, and the way through the rooms to it. */
    private wants(): { room: string; goal: Goal } {
        const { game, skill } = this
        const { powers } = game
        if (!skill.knows) {
            return this.nearest()
        }
        const bead = (id: string): { room: string; goal: Goal } | null => {
            const room = ALL_ROOMS.find(({ data }) => data.beads?.some((it) => it.id === id) === true)
            const goal = `bead:${id}`
            return !skill.beads || room === undefined || game.beads.has(id) || this.blocked.has(this.mark(goal))
                ? null
                : { room: room.data.id, goal }
        }
        if ((powers & Power.back) === 0) {
            return { room: 'c3', goal: 'power' }
        }
        if ((powers & Power.weight) === 0) {
            return bead('bead-shelf') ?? bead('bead-dive') ?? { room: 'c5', goal: 'power' }
        }
        if ((powers & Power.burst) === 0) {
            return bead('bead-quiet') ?? bead('bead-flue') ?? { room: 'k4', goal: 'power' }
        }
        return bead('bead-niche') ?? { room: 't3', goal: 'lamp' }
    }

    /** What a stranger tries next: the first thing not had yet, room by room from here, through the rooms it knows. */
    private nearest(): { room: string; goal: Goal } {
        const { game } = this
        const known = new Set([game.room.data.id])
        for (const id of known) {
            const { data, exits } = roomOf(id)
            const things: Goal[] = [
                ...(data.lamp === undefined ? [] : ['lamp']),
                ...(data.power === undefined || (game.powers & POWER_BIT[data.power.gives]) !== 0 ? [] : ['power']),
                ...(data.beads ?? []).filter((it) => !game.beads.has(it.id)).map((it) => `bead:${it.id}`),
                ...(data.levers ?? []).filter((it) => !game.open.has(it.gate)).map((it) => `lever:${it.gate}`),
                ...exits.filter((it) => !game.seen.has(it.to)).map((it) => `exit:${it.side}:${it.to}`),
            ]
            const goal = things.find((it) => !this.blocked.has(this.mark(it, id)))
            if (goal !== undefined) {
                return { room: id, goal }
            }
            for (const { to, side } of exits) {
                if (game.seen.has(to) && !this.blocked.has(this.mark(`exit:${side}:${to}`, id))) {
                    known.add(to)
                }
            }
        }
        return { room: game.room.data.id, goal: '' }
    }

    private mark(goal: Goal, room = this.game.room.data.id): string {
        return `${room} ${goal} ${this.powersAndGates()}`
    }

    /** The goal in this room: the thing itself, or the door on the shortest way there that is not known to fail. */
    private localGoal(): Goal {
        const { game } = this
        const want = this.wants()
        const here = game.room.data.id
        const { sconces } = game.room.data
        if (sconces !== undefined && (game.sconce.room !== here || game.hp < game.hpMost - 1) && !game.done) {
            const goal = 'sconce:0'
            if (!this.blocked.has(this.mark(goal))) {
                return goal
            }
        }
        if (want.room === here) {
            const back = game.room.exits.find((it) => it.to === this.cameFrom)
            // The right room by the wrong door: out again.
            return this.blocked.has(this.mark(want.goal)) ? `exit:${back?.side ?? ''}:${this.cameFrom}` : want.goal
        }
        // What opens a way for good is worth a detour within the room.
        for (const crack of (game.powers & Power.burst) === 0 ? [] : (game.room.data.cracked ?? [])) {
            if (!game.open.has(crack.id) && !this.blocked.has(this.mark(`crack:${crack.id}`))) {
                return `crack:${crack.id}`
            }
        }
        for (const lever of game.room.data.levers ?? []) {
            if (!game.open.has(lever.gate) && !this.blocked.has(this.mark(`lever:${lever.gate}`))) {
                return `lever:${lever.gate}`
            }
        }
        const from = new Map<string, string>([[want.room, '']])
        const queue = [want.room]
        for (const room of queue) {
            for (const exit of roomOf(room).exits) {
                const goal = exitGoal(exit.to, room)
                const shut = this.blocked.has(`${exit.to} ${goal} ${this.powersAndGates()}`)
                if (!from.has(exit.to) && !shut && (this.skill.knows || game.seen.has(exit.to))) {
                    from.set(exit.to, goal)
                    queue.push(exit.to)
                }
            }
        }
        return from.get(here) ?? ''
    }

    private powersAndGates(): string {
        return `${this.game.powers} ${[...this.game.open].toSorted().join(' ')}`
    }

    private travel(): number {
        const { game } = this
        const next = this.plan.shift()
        if (next !== undefined) {
            return next
        }
        const { body } = game
        if (body.dash > 0 || body.back > 0 || game.stun > 0) {
            return 0
        }
        if ((body.ground && body.cast > 0) || (this.waits && !body.ground)) {
            return 0
        }
        this.waits = false
        const goal = this.localGoal()
        if (goal === '') {
            return 0
        }
        const found = explore({
            room: game.room,
            powers: game.powers,
            open: (id) => game.open.has(id),
            starts: [body],
            goal,
            exact: true,
            coarse: 5,
            guess: guessTo(game, goal),
        })
        if (found.stop < 0) {
            // From the air it may only look hopeless: land, then look again.
            this.waits = !body.ground
            if (body.ground) {
                this.blocked.add(this.mark(goal))
                const here = game.room.data.id
                if (goal === this.wants().goal && this.cameFrom !== '') {
                    this.blocked.add(`${this.cameFrom} ${exitGoal(this.cameFrom, here)} ${this.powersAndGates()}`)
                }
            }
            return 0
        }
        this.plan = found.keysTo(found.stop)
        if (goal.startsWith('lever')) {
            this.plan.push(0, S, S, 0, 0, 0, 0, 0, 0, 0, 0)
        } else if (goal.startsWith('crack')) {
            this.plan.push(...this.burstKeys())
        }
        return this.plan.shift() ?? 0
    }

    /** Away from the crack and back into the cast. */
    private burstKeys(): number[] {
        const { body } = this.game
        const side = body.x < (this.game.room.w * TILE) / 2 ? R : L
        const home = side === R ? L : R
        return [0, side | D, ...Array.from({ length: 11 }, () => side), home, home | D, 0, 0, 0, 0, 0, 0]
    }
}

/** A long text as lines of code no longer than the house allows. */
function inLines(text: string): string {
    const lines = text.match(/.{1,108}/gu) ?? []
    return lines.map((line) => `    '${line}'`).join(' +\n')
}

export function play(skill: Skill, person: number, from: Saved = NEW_GAME, mostFrames = 60 * 60 * 40): Told {
    const game = new Game(from)
    const bot = new Bot(game, skill, person)
    const deaths: { room: string; by: string }[] = []
    const hurts = new Map<string, number>()
    const rooms = new Map<string, number>()
    const log: string[] = []
    const keys: number[] = []
    let hp = game.hp
    const clock = (): string => {
        const s = Math.floor(keys.length / 60)
        return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
    }
    while (game.mode !== 'end' && keys.length < mostFrames) {
        const now = bot.think()
        keys.push(now)
        game.step(now)
        const { id, name } = game.room.data
        rooms.set(id, (rooms.get(id) ?? 0) + 1)
        for (const { kind } of game.news) {
            if (kind === 'die') {
                deaths.push({ room: id, by: game.lastHurt })
                log.push(`${clock()} dies in ${name}, by ${game.lastHurt}`)
            } else if (kind === 'power' || kind === 'bead' || kind === 'dead' || kind === 'rest' || kind === 'lamp') {
                log.push(`${clock()} ${name}: ${kind === 'power' ? (game.gift ?? '') : kind}`)
            } else if (kind === 'door') {
                log.push(`${clock()} ${name}, health ${game.hp}`)
            }
        }
        if (game.hp < hp) {
            const why = `${id} ${game.lastHurt}`
            hurts.set(why, (hurts.get(why) ?? 0) + hp - game.hp)
        }
        ;({ hp } = game)
    }
    return {
        done: game.mode === 'end',
        frames: keys.length,
        deaths,
        hurts,
        rooms,
        log,
        keys: Uint8Array.from(keys),
        game,
    }
}

if (isMainThread && import.meta.filename === process.argv[1]) {
    const told = play(SKILLS['wants it all'] ?? { lag: 10, slips: 5, beads: true, knows: true }, 1)
    console.log(told.log.join('\n'))
    console.log(told.done ? 'Reached the end' : 'Did not reach the end', `after ${Math.round(told.frames / 60)} s.`)
    console.log([...told.hurts].map(([why, count]) => `${why}: ${count}`).join(', '))
    if (process.argv.includes('--write') && told.done) {
        const file = new URL('../play/run.ts', import.meta.url)
        await writeFile(
            file,
            '/** A whole game, as the bot played it. Written by `node src/check/bot.ts --write`. */\n' +
                `export const RUN =\n    // oxfmt-ignore\n${inLines(pack(told.keys))}\n`,
        )
    }
}
