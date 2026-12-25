/**
 * The whole game without its picture: give it the keys of a frame, and it steps everything by 1/60 s. The same keys
 * always give the same game. What happened is left in `news` for whoever draws it or makes it sound.
 */
import { BOSS_H, BOSS_HALF_W, FLOOR_Y, WAVE_H, WAVE_HALF_W, bossBites, createBoss, hurtBoss, stepBoss } from './boss.ts'
import type { Boss, Wave } from './boss.ts'
import { FOES, createFoe, stepFoe, stepShot } from './foes.ts'
import type { Aim, Foe, Shot } from './foes.ts'
import { BODY_H, Did, HALF_W, Key, Power, TILE, cellAt, createBody, inHazard, isSolid, stepBody } from './motion.ts'
import type { Body, Grid } from './motion.ts'
import {
    BURST_PX,
    POWER_BIT,
    burstReaches,
    cellsWith,
    comeIn,
    exitTaken,
    gridOf,
    insideExit,
    plateGates,
    roomOf,
    setGate,
    stepGate,
    strikeMeets,
    touches,
} from './room.ts'
import type { Exit, PlateGate, Room } from './room.ts'
import { START } from './rooms.ts'
import type { PowerName, Rect } from './rooms.ts'

export const HP_START = 4
/** Sparks from foes that make one bead of health. */
export const SPARKS = 4

export type NewsKind =
    | ('jump' | 'land' | 'dash' | 'leave' | 'hop' | 'swing' | 'step' | 'hit' | 'kill' | 'clank' | 'shot')
    | ('hurt' | 'swept' | 'die' | 'heal' | 'rest' | 'burst' | 'bead' | 'lever' | 'crack' | 'gate' | 'door')
    | ('slam' | 'waxed' | 'roar' | 'dead' | 'lamp' | 'power')

export interface News {
    readonly kind: NewsKind
    readonly x: number
    readonly y: number
    readonly face: number
}

export type Mode = 'play' | 'door' | 'swept' | 'dead' | 'power' | 'end'

/** What is kept between visits. */
export interface Saved {
    readonly room: string
    readonly sconce: number
    readonly powers: number
    readonly open: readonly string[]
    readonly beads: readonly string[]
    readonly seen: readonly string[]
    readonly frames: number
    readonly deaths: number
    /** How often the hero has left a cast behind. */
    readonly casts: number
    readonly won: boolean
    readonly done: boolean
}

export const NEW_GAME: Saved = {
    room: START.room,
    sconce: -1,
    powers: 0,
    open: [],
    beads: [],
    seen: [],
    frames: 0,
    deaths: 0,
    casts: 0,
    won: false,
    done: false,
}

const DOOR_FRAMES = 12
const SWEPT_FRAMES = 34
const DEAD_FRAMES = 80
const POWER_FRAMES = 40
export const SAFE_FRAMES = 72
const STUN_FRAMES = 13
const REST_AGAIN_PX = 40

/** The strike, in frames from the press: when it bites, and when the next one can begin. */
export const STRIKE = { from: 3, to: 8, over: 17 } as const
const STRIKE_EARLY = 9

export class Game {
    room: Room
    cells: Uint8Array
    grid: Grid
    body: Body
    powers: number
    readonly open: Set<string>
    readonly beads: Set<string>
    readonly seen: Set<string>
    readonly slain = new Set<string>()
    sconce: { room: string; index: number }
    foes: Foe[] = []
    shots: Shot[] = []
    waves: Wave[] = []
    boss: Boss | null = null
    gates: PlateGate[] = []
    hp: number
    sparks = 0
    /** Frames that nothing can hurt the hero. */
    safe = 0
    stun = 0
    /** Frames since the strike began, or 0. */
    strike = 0
    private strikeEarly = 0
    private readonly struck = new Set<object | string>()
    mode: Mode = 'play'
    modeT = 0
    /** Frames that everything holds still: a blow that lands has weight. */
    pause = 0
    frames: number
    deaths: number
    casts: number
    won: boolean
    done: boolean
    /** What has just been given, while `mode` is `power`. */
    gift: PowerName | null = null
    /** Set when there is something new worth keeping. */
    unsaved = false
    /** Why the last health was lost. */
    lastHurt = ''
    readonly news: News[] = []
    private safeX = 0
    private safeY = 0
    private rested = false
    private missed = 0
    private lastKeys = 0

    constructor(saved: Saved = NEW_GAME) {
        this.powers = saved.powers
        this.open = new Set(saved.open)
        this.beads = new Set(saved.beads)
        this.seen = new Set(saved.seen)
        this.frames = saved.frames
        this.deaths = saved.deaths
        this.casts = saved.casts
        this.won = saved.won
        this.done = saved.done
        this.sconce = { room: saved.room, index: saved.sconce }
        this.hp = this.hpMost
        this.room = roomOf(saved.room)
        this.cells = this.room.cells
        this.grid = gridOf(this.room, this.cells)
        this.body = createBody(0, 0)
        this.wakeAtSconce()
        this.news.length = 0
    }

    get hpMost(): number {
        return HP_START + this.beads.size
    }

    save(): Saved {
        this.unsaved = false
        return {
            room: this.sconce.room,
            sconce: this.sconce.index,
            powers: this.powers,
            open: [...this.open],
            beads: [...this.beads],
            seen: [...this.seen],
            frames: this.frames,
            deaths: this.deaths,
            casts: this.casts,
            won: this.won,
            done: this.done,
        }
    }

    /** Whom the foes go for: the cast, once it has weight, else the hero. */
    get aim(): Aim {
        const { body } = this
        return (this.powers & Power.weight) !== 0 && body.cast > 0 && body.back === 0
            ? { x: body.castX, y: body.castY }
            : body
    }

    step(keys: number): void {
        this.news.length = 0
        if (this.pause > 0) {
            this.pause -= 1
            // A key tapped while all is still counts when things move again.
            this.missed |= keys & ~this.lastKeys
            this.lastKeys = keys
            return
        }
        const fresh = this.missed & ~keys
        this.missed = 0
        const pressed = (keys & ~this.lastKeys) | fresh
        this.lastKeys = keys
        this.modeT += 1
        if (this.mode !== 'play') {
            this.wait(pressed)
            return
        }
        this.frames += 1
        this.stepHero(keys | fresh, pressed)
        this.stepGates()
        this.stepFoes()
        this.stepBossFight()
        this.leave(keys)
    }

    private say(kind: NewsKind, x = this.body.x, y = this.body.y): void {
        this.news.push({ kind, x, y, face: this.body.face })
    }

    private setMode(mode: Mode): void {
        this.mode = mode
        this.modeT = 0
    }

    private wait(pressed: number): void {
        if (this.mode === 'door' && this.modeT >= DOOR_FRAMES) {
            this.setMode('play')
        } else if (this.mode === 'swept' && this.modeT >= SWEPT_FRAMES) {
            this.body = createBody(this.safeX, this.safeY)
            this.body.ground = true
            this.safe = SAFE_FRAMES
            this.setMode('play')
        } else if (this.mode === 'dead' && this.modeT >= DEAD_FRAMES) {
            this.slain.clear()
            this.hp = this.hpMost
            this.wakeAtSconce()
            this.setMode('door')
        } else if (this.mode === 'power' && this.modeT >= POWER_FRAMES && pressed !== 0) {
            this.gift = null
            this.setMode('play')
        }
    }

    private wakeAtSconce(): void {
        const room = roomOf(this.sconce.room)
        const at = room.data.sconces?.[this.sconce.index] ?? START.at
        const body = createBody((at[0] + 0.5) * TILE, at[1] * TILE)
        body.ground = true
        this.enter(room, body)
        this.rested = true
        this.safe = 30
    }

    private enter(room: Room, body: Body): void {
        const { data } = room
        this.room = room
        this.cells = cellsWith(room, (id) => this.open.has(id))
        this.grid = gridOf(room, this.cells)
        this.body = body
        this.gates = plateGates(data, (id) => this.open.has(id))
        this.foes = (data.foes ?? [])
            .map(([kind, x, y], i) => createFoe(`${data.id}-${kind}-${i}`, kind, x, y))
            .filter((foe) => !this.slain.has(foe.name))
        this.shots = []
        this.waves = []
        this.boss = data.boss === undefined || this.won ? null : createBoss(data.boss)
        this.strike = 0
        this.stun = 0
        this.rested = false
        this.safeX = body.x
        this.safeY = body.y
        if (!this.seen.has(data.id)) {
            this.seen.add(data.id)
            this.unsaved = true
        }
    }

    private leave(keys: number): void {
        const { body, room } = this
        const side = exitTaken(room, body.x, body.y)
        if (side === null || this.mode !== 'play') {
            return
        }
        const exit = room.exits.find((it) => it.side === side && touches(body.x, body.y, 24, 48, it.at))
        if (exit === undefined) {
            // Beyond the wall by some accident: back to where the ground was good.
            this.body = createBody(this.safeX, this.safeY)
            return
        }
        const to = roomOf(exit.to)
        this.enter(to, comeIn(room, to, side, body, keys))
        const back: Record<Exit['side'], Exit['side']> = { left: 'right', right: 'left', up: 'down', down: 'up' }
        const door = to.exits.find((it) => it.to === room.data.id && it.side === back[side])
        if (door !== undefined) {
            const stand = insideExit(door, to)
            this.safeX = stand.x
            this.safeY = stand.y
        }
        this.setMode('door')
        this.say('door')
    }

    private stepHero(keys: number, pressed: number): void {
        const { body } = this
        this.safe = Math.max(0, this.safe - 1)
        this.stun = Math.max(0, this.stun - 1)
        const did = stepBody(body, this.stun > 0 ? 0 : keys, this.grid, this.powers)
        for (const [bit, kind] of [
            [Did.jump, 'jump'],
            [Did.land, 'land'],
            [Did.dash, 'dash'],
            [Did.leave, 'leave'],
            [Did.hop, 'hop'],
        ] as const) {
            if ((did & bit) !== 0) {
                this.say(kind)
            }
        }
        this.casts += (did & Did.dash) === 0 ? 0 : 1
        if ((did & Did.arrive) !== 0) {
            this.safe = Math.max(this.safe, 10)
            if ((this.powers & Power.burst) !== 0) {
                this.burst()
            }
        }
        this.swing(pressed)
        this.keepSafeSpot()
        // What one falls for, one gets.
        this.touchThings()
        if (inHazard(this.grid, body.x, body.y) && body.back === 0) {
            this.lose('hazard')
            if (this.mode === 'play') {
                this.say('swept')
                this.setMode('swept')
            }
        }
    }

    private keepSafeSpot(): void {
        const { body, grid } = this
        const row = Math.round(body.y / TILE)
        const sure = (x: number): boolean => {
            const cell = cellAt(grid, Math.floor(x / TILE), row)
            return cell === 1 && !isSolid(cellAt(grid, Math.floor(x / TILE), row - 1))
        }
        if (body.ground && body.dash === 0 && sure(body.x - 14) && sure(body.x) && sure(body.x + 14)) {
            this.safeX = body.x
            this.safeY = body.y
        }
    }

    private swing(pressed: number): void {
        const { body } = this
        this.strikeEarly = (pressed & Key.strike) === 0 ? Math.max(0, this.strikeEarly - 1) : STRIKE_EARLY
        if (this.strike > 0) {
            this.strike = this.strike >= STRIKE.over ? 0 : this.strike + 1
        }
        if (this.strike === 0 && this.strikeEarly > 0 && this.stun === 0 && body.back === 0) {
            this.strike = 1
            this.strikeEarly = 0
            this.struck.clear()
            this.say('swing')
        }
        if (this.strike < STRIKE.from || this.strike > STRIKE.to) {
            return
        }
        const from: readonly [number, number, number] = [body.x, body.y, body.face]
        for (const foe of this.foes) {
            const { halfW, h } = FOES[foe.kind]
            if (!this.struck.has(foe) && strikeMeets(from, [foe.x, foe.y, halfW, h])) {
                this.struck.add(foe)
                this.hitFoe(foe, 1, body.face)
                this.recoil()
            }
        }
        const { boss } = this
        if (boss !== null && !this.struck.has(boss) && strikeMeets(from, [boss.x, boss.y, BOSS_HALF_W, BOSS_H])) {
            this.struck.add(boss)
            if (hurtBoss(boss, 1)) {
                this.pause = 5
                this.recoil()
                this.say('hit', boss.x - body.face * BOSS_HALF_W, body.y - 12)
            }
        }
        this.shots = this.shots.filter((shot) => {
            const met = strikeMeets(from, [shot.x, shot.y + 4, 5, 9])
            if (met) {
                this.say('clank', shot.x, shot.y)
            }
            return !met
        })
        for (const { at, gate } of this.room.data.levers ?? []) {
            if (!this.open.has(gate) && strikeMeets(from, [(at[0] + 0.5) * TILE, at[1] * TILE, 6, 14])) {
                this.openForGood(gate)
                this.pause = 5
                this.say('lever', (at[0] + 0.5) * TILE, at[1] * TILE - 8)
            }
        }
    }

    /** A blow that lands pushes back a little, and holds one up in the air. */
    private recoil(): void {
        const { body } = this
        if (body.dash > 0) {
            return
        }
        if (body.ground) {
            body.vx = -body.face * 1.4
        } else {
            body.vy = Math.min(body.vy, -0.9)
            body.rising = false
        }
    }

    private openForGood(id: string): void {
        this.open.add(id)
        this.unsaved = true
        this.gates = this.gates.filter((it) => it.gate.id !== id)
        const fresh = cellsWith(this.room, (it) => this.open.has(it))
        this.cells.set(fresh)
    }

    private hitFoe(foe: Foe, by: number, face: number): void {
        foe.hp -= by
        foe.flinch = 14
        foe.vx = foe.kind === 'spoutling' ? 0 : face * 2.6
        if (foe.kind === 'cobble' && foe.state !== 'rest') {
            foe.state = 'rest'
            foe.t = 10
        } else if (foe.kind === 'flitch') {
            foe.state = 'rise'
            foe.t = 0
        }
        this.pause = Math.max(this.pause, foe.hp <= 0 ? 7 : 5)
        this.say(foe.hp <= 0 ? 'kill' : 'hit', foe.x, foe.y - 6)
        if (foe.hp > 0) {
            return
        }
        this.slain.add(foe.name)
        this.foes = this.foes.filter((it) => it !== foe)
        this.sparks += foe.kind === 'spoutling' ? 2 : 1
        if (this.sparks >= SPARKS) {
            if (this.hp < this.hpMost) {
                this.sparks -= SPARKS
                this.hp += 1
                this.say('heal')
            } else {
                this.sparks = SPARKS
            }
        }
    }

    private burst(): void {
        const { body } = this
        this.say('burst', body.x, body.y - BODY_H / 2)
        for (const crack of this.room.data.cracked ?? []) {
            if (!this.open.has(crack.id) && burstReaches(body.x, body.y, crack.at)) {
                this.openForGood(crack.id)
                const [x, y, wide, high] = crack.at
                this.say('crack', (x + wide / 2) * TILE, (y + high / 2) * TILE)
                this.pause = 6
            }
        }
        const near = (x: number, y: number, more: number): boolean =>
            Math.hypot(x - body.x, y - body.y + BODY_H / 2) < BURST_PX + more
        for (const foe of this.foes) {
            if (near(foe.x, foe.y - 7, 6)) {
                this.hitFoe(foe, 2, foe.x < body.x ? -1 : 1)
            }
        }
        this.shots = this.shots.filter((shot) => !near(shot.x, shot.y, 0))
        const { boss } = this
        if (boss !== null && near(boss.x, boss.y - BOSS_H / 2, BOSS_HALF_W) && hurtBoss(boss, 2)) {
            this.pause = 6
            this.say('hit', boss.x, boss.y - 20)
        }
    }

    private stepGates(): void {
        for (const it of this.gates) {
            if (stepGate(it, this.room.data, this.body, this.powers)) {
                setGate(this.room, this.cells, it.gate, it.open)
                const [x, y, wide, high] = it.gate.at
                this.say('gate', (x + wide / 2) * TILE, (y + high) * TILE)
            }
        }
    }

    private stepFoes(): void {
        const { aim, body } = this
        const shotsBefore = this.shots.length
        for (const foe of this.foes) {
            stepFoe(foe, aim, this.shots, this.grid)
            const { halfW, h } = FOES[foe.kind]
            if (foe.flinch === 0 && this.meetsHero(foe.x, foe.y, halfW - 2, h - 2)) {
                this.hurt(foe.kind, foe.x)
            }
        }
        if (this.shots.length > shotsBefore) {
            this.say('shot')
        }
        const wax = (this.powers & Power.weight) !== 0 && body.cast > 0
        this.shots = this.shots.filter((shot) => {
            if (!stepShot(shot, this.grid)) {
                this.say('clank', shot.x, shot.y)
                return false
            }
            const near = (x: number, y: number): boolean =>
                Math.abs(shot.x - x) < HALF_W + 3 && shot.y > y - BODY_H - 2 && shot.y < y + 2
            if (wax && near(body.castX, body.castY)) {
                this.say('clank', shot.x, shot.y)
                return false
            }
            if (near(body.x, body.y) && !this.untouchable) {
                this.hurt('drop', shot.x)
                return false
            }
            return true
        })
    }

    private stepBossFight(): void {
        const { boss, body, aim } = this
        if (boss === null) {
            return
        }
        if (boss.state === 'asleep' && body.x > 7 * TILE) {
            boss.state = 'wake'
            boss.t = 0
            this.shutArena(true)
        }
        const did = stepBoss(boss, {
            aimX: aim.x,
            aimY: aim.y,
            castX: aim === body ? null : aim.x,
            shots: this.shots,
            waves: this.waves,
        })
        if (did === 'dead') {
            this.boss = null
            this.won = true
            this.unsaved = true
            this.shutArena(false)
        } else if (did === 'waxed') {
            body.cast = 0
        }
        if (did !== null) {
            this.say(did, boss.x, boss.y)
        }
        if (bossBites(boss) && this.meetsHero(boss.x, boss.y, BOSS_HALF_W - 4, BOSS_H - 5)) {
            this.hurt('douser', boss.x)
        }
        this.waves = this.waves.filter((wave) => {
            wave.x += wave.face * 2.5
            wave.life -= 1
            if (this.meetsHero(wave.x, FLOOR_Y, WAVE_HALF_W - 2, WAVE_H - 3)) {
                this.hurt('wave', wave.x)
            }
            return wave.life > 0 && wave.x > TILE && wave.x < 27 * TILE
        })
        if (boss.state === 'dying') {
            this.shots = []
            this.waves = []
        }
    }

    private shutArena(shut: boolean): void {
        for (const at of this.room.data.arena ?? []) {
            setGate(this.room, this.cells, { id: 'arena', at }, !shut)
        }
        this.say('gate')
    }

    private get untouchable(): boolean {
        return this.safe > 0 || this.body.dash > 0 || this.body.back > 0
    }

    private meetsHero(x: number, y: number, halfW: number, h: number): boolean {
        const { body } = this
        return (
            !this.untouchable && Math.abs(x - body.x) < halfW + HALF_W - 1 && body.y > y - h && body.y - BODY_H + 2 < y
        )
    }

    private hurt(by: string, fromX: number): void {
        if (this.mode !== 'play') {
            return
        }
        const { body } = this
        const away = body.x < fromX ? -1 : 1
        body.vx = away * 2.3
        body.vy = -2.4
        body.ground = false
        body.rising = false
        body.coyote = 0
        this.stun = STUN_FRAMES
        this.safe = SAFE_FRAMES
        this.strike = 0
        this.pause = 8
        this.lose(by)
    }

    private lose(by: string): void {
        this.lastHurt = by
        this.hp -= 1
        this.say('hurt')
        if (this.hp <= 0) {
            this.deaths += 1
            this.unsaved = true
            this.say('die')
            this.setMode('dead')
        }
    }

    private touchThings(): void {
        const { data } = this.room
        const meets = ([x, y]: readonly [number, number]): boolean => {
            const box: Rect = [x, y - 1, 1, 1]
            return touches(this.body.x, this.body.y, HALF_W, BODY_H, box)
        }
        if (this.mode !== 'play') {
            return
        }
        for (const bead of data.beads ?? []) {
            if (!this.beads.has(bead.id) && meets(bead.at)) {
                this.beads.add(bead.id)
                this.hp = this.hpMost
                this.unsaved = true
                this.say('bead')
            }
        }
        for (const [index, at] of (data.sconces ?? []).entries()) {
            // Step away from it, and it helps again.
            if (Math.abs(this.body.x - (at[0] + 0.5) * TILE) > REST_AGAIN_PX) {
                this.rested = false
            }
            if (!this.rested && meets(at)) {
                this.rested = true
                this.sconce = { room: data.id, index }
                this.hp = this.hpMost
                this.slain.clear()
                this.unsaved = true
                this.say('rest', (at[0] + 0.5) * TILE, at[1] * TILE)
            }
        }
        const { power } = data
        if (power !== undefined && (this.powers & POWER_BIT[power.gives]) === 0 && meets(power.at)) {
            this.powers |= POWER_BIT[power.gives]
            this.gift = power.gives
            this.unsaved = true
            this.setMode('power')
            this.say('power')
        }
        if (data.lamp !== undefined && !this.done && meets(data.lamp)) {
            this.done = true
            this.unsaved = true
            this.setMode('end')
            this.say('lamp')
        }
    }

    /** After the end: the world is still there. */
    goOn(): void {
        if (this.mode === 'end') {
            this.setMode('play')
        }
    }
}
