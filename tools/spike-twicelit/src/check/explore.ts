/**
 * A search that plays. From where the hero can be, it holds every sensible set of keys for a few frames, steps the
 * real `stepBody`, and goes on from wherever that leads. Places that differ by less than a few pixels and a little
 * speed count as one, and the first to get there stands for it.
 *
 * So what it finds is a list of keys that works, frame by frame. What it does not find is not proof in the strict
 * sense: a trick that needs a finer hand than its grid could slip through. `prove.ts` runs a finer grid for that.
 */
import { BODY_H, HALF_W, Did, Key, Power, TILE, createBody, inHazard, ledgeUnder, stepBody } from '../play/motion.ts'
import type { Body, Grid } from '../play/motion.ts'
import {
    burstReaches,
    cellsWith,
    exitTaken,
    gridOf,
    plateGates,
    setGate,
    stepGate,
    strikeMeets,
    touches,
} from '../play/room.ts'
import type { PlateGate, Room } from '../play/room.ts'
import type { Rect } from '../play/rooms.ts'

const FIELDS = 15
/** Bits of a place's key. */
const RISING = 2
const CHARGE = 4

/** Something in a room that one can get to. `exit:left:s1`, `power`, `bead:x`, `lever:x`, `crack:x`, `sconce:0`. */
export type Goal = string

export interface Quest {
    readonly room: Room
    readonly powers: number
    /** Whether the gate or crack of this name is open for good. */
    readonly open: (id: string) => boolean
    readonly starts: readonly Body[]
    /** Stop when this is reached. Without a goal, look everywhere. */
    readonly goal?: Goal
    /** Keep to what the game would do now, cast and all: for keys that will really be pressed. */
    readonly exact?: boolean
    /** Pixels that count as one place. */
    readonly coarse?: number
    /** Give up after this many places. */
    readonly most?: number
    /** Stop at the first goal that this accepts. */
    readonly until?: (goal: Goal) => boolean
    /** Stop as well at a place that is good enough. */
    readonly enough?: (x: number, y: number, ground: boolean) => boolean
    /** Frames still to go at a tile, to look in the right direction first. */
    readonly guess?: (x: number, y: number) => number
}

export interface Found {
    /** The place from which each goal was met. */
    readonly goals: ReadonlyMap<Goal, number>
    readonly count: number
    /** The keys, frame by frame, that lead to a place. */
    readonly keysTo: (place: number) => number[]
    /** The places on the way to a place, from the start. */
    readonly wayTo: (place: number) => number[]
    readonly place: (index: number) => { x: number; y: number; ground: boolean }
    /** The place where it stopped, at a goal or good enough, or -1. */
    readonly stop: number
    readonly frames: (place: number) => number
}

interface Target {
    readonly goal: Goal
    readonly at: Rect
    readonly by: 'touch' | 'strike' | 'burst'
}

/** The tile of a thing that stands on row `y`. */
function box([x, y]: readonly [number, number]): Rect {
    return [x, y - 1, 1, 1]
}

function targetsOf(quest: Quest): Target[] {
    const { data } = quest.room
    const targets: Target[] = []
    for (const [i, at] of (data.sconces ?? []).entries()) {
        targets.push({ goal: `sconce:${i}`, at: box(at), by: 'touch' })
    }
    for (const bead of data.beads ?? []) {
        targets.push({ goal: `bead:${bead.id}`, at: box(bead.at), by: 'touch' })
    }
    if (data.power !== undefined) {
        targets.push({ goal: 'power', at: box(data.power.at), by: 'touch' })
    }
    if (data.lamp !== undefined) {
        targets.push({ goal: 'lamp', at: box(data.lamp), by: 'touch' })
    }
    for (const lever of data.levers ?? []) {
        if (!quest.open(lever.gate)) {
            targets.push({ goal: `lever:${lever.gate}`, at: box(lever.at), by: 'strike' })
        }
    }
    if ((quest.powers & Power.burst) !== 0) {
        for (const crack of data.cracked ?? []) {
            if (!quest.open(crack.id)) {
                targets.push({ goal: `crack:${crack.id}`, at: crack.at, by: 'burst' })
            }
        }
    }
    return targets
}

function save(body: Body, gate: PlateGate | undefined, to: Float64Array, at: number): void {
    to[at] = body.x
    to[at + 1] = body.y
    to[at + 2] = body.vx
    to[at + 3] = body.vy
    to[at + 4] = body.face
    to[at + 5] =
        (body.ground ? 1 : 0) |
        (body.rising ? 2 : 0) |
        (body.charge ? 4 : 0) |
        (body.castAir ? 8 : 0) |
        (gate?.open === true ? 16 : 0)
    to[at + 6] = body.coyote
    to[at + 7] = body.held
    to[at + 8] = body.dash
    to[at + 9] = body.rest
    to[at + 10] = body.cast
    to[at + 11] = body.castX
    to[at + 12] = body.castY
    to[at + 13] = body.drop * 100 + (gate?.wait ?? 0)
    to[at + 14] = body.early * 100 + body.dashEarly
}

function load(body: Body, gate: PlateGate | undefined, from: Float64Array, at: number): void {
    const read = (i: number): number => from[at + i] ?? 0
    const bits = read(5)
    body.x = read(0)
    body.y = read(1)
    body.vx = read(2)
    body.vy = read(3)
    body.face = read(4)
    body.ground = (bits & 1) !== 0
    body.rising = (bits & 2) !== 0
    body.charge = (bits & 4) !== 0
    body.castAir = (bits & 8) !== 0
    body.coyote = read(6)
    body.held = read(7)
    body.dash = read(8)
    body.rest = read(9)
    body.cast = read(10)
    body.castX = read(11)
    body.castY = read(12)
    body.drop = Math.floor(read(13) / 100)
    body.early = Math.floor(read(14) / 100)
    body.dashEarly = read(14) % 100
    body.back = 0
    if (gate !== undefined) {
        gate.open = (bits & 16) !== 0
        gate.wait = read(13) % 100
    }
}

/** Places in the order of the frames they take, plus the guess of what is left. */
class Queue {
    private readonly buckets: number[][] = []
    private low = 0
    size = 0

    push(place: number, cost: number): void {
        const at = Math.max(0, Math.round(cost))
        this.buckets[at] ??= []
        this.buckets[at].push(place)
        this.low = Math.min(this.low, at)
        this.size += 1
    }

    pop(): number {
        for (; this.low < this.buckets.length; this.low++) {
            const place = this.buckets[this.low]?.pop()
            if (place !== undefined) {
                this.size -= 1
                return place
            }
        }
        return -1
    }
}

const { left: L, right: R, jump: J, dash: D, down: V } = Key

/** What the hands try: the keys of the first frame, those of the rest, and how many frames. */
const RUNS: readonly (readonly [number, number])[] = [
    [R, R],
    [L, L],
    [R | J, R | J],
    [L | J, L | J],
    [J, J],
    [0, 0],
]

class Search {
    private readonly quest: Quest
    private readonly grid: Grid
    private readonly shutCells: Uint8Array
    private readonly openCells: Uint8Array
    private readonly gate: PlateGate | undefined
    private readonly body = createBody(0, 0)
    private readonly targets: Target[]
    private readonly coarse: number
    private readonly seen = new Set<number>()
    private readonly queue = new Queue()
    private states = new Float64Array(FIELDS * 4096)
    private readonly parents: number[] = []
    private readonly costs: number[] = []
    /** The keys of the step that led here, as text of character codes: short, and quick to keep. */
    private readonly steps: string[] = []
    readonly goals = new Map<Goal, number>()
    private stop = -1
    private pressed: number[] = []

    constructor(quest: Quest) {
        this.quest = quest
        this.coarse = quest.coarse ?? 4
        this.targets = targetsOf(quest)
        const { room, open } = quest
        this.gate = plateGates(room.data, open)[0]
        this.shutCells = cellsWith(room, open)
        this.openCells = Uint8Array.from(this.shutCells)
        if (this.gate !== undefined) {
            setGate(room, this.openCells, this.gate.gate, true)
        }
        this.grid = gridOf(room, this.shutCells)
    }

    run(): Found {
        for (const start of this.quest.starts) {
            Object.assign(this.body, start)
            if (this.gate !== undefined) {
                this.gate.open = false
                this.gate.wait = 0
            }
            this.pressed = []
            this.arrive(-1, 0)
        }
        const { most = 3_000_000 } = this.quest
        while (this.queue.size > 0 && this.parents.length < most && this.stop < 0) {
            this.expand(this.queue.pop())
        }
        return {
            goals: this.goals,
            count: this.parents.length,
            stop: this.stop,
            keysTo: (place) => this.keysTo(place),
            wayTo: (place) => this.wayTo(place),
            frames: (place) => this.costs[place] ?? 0,
            place: (index) => ({
                x: this.states[index * FIELDS] ?? 0,
                y: this.states[index * FIELDS + 1] ?? 0,
                ground: ((this.states[index * FIELDS + 5] ?? 0) & 1) !== 0,
            }),
        }
    }

    private wayTo(place: number): number[] {
        const way: number[] = []
        for (let at = place; at >= 0; at = this.parents[at] ?? -1) {
            way.push(at)
        }
        return way.toReversed()
    }

    private keysTo(place: number): number[] {
        const steps = this.wayTo(place).map((at) => this.steps[at] ?? '')
        return Array.from(steps.join(''), (sign) => sign.codePointAt(0) ?? 0)
    }

    private expand(place: number): void {
        const { powers } = this.quest
        const from = place * FIELDS
        load(this.body, this.gate, this.states, from)
        const { ground, dash, charge, rest, held } = this.body
        const canDash = charge && rest === 0 && dash === 0
        const onLedge = ground && ledgeUnder(this.grid, this.body.x, this.body.y, this.body.y + 1, HALF_W)
        for (const [first, then] of RUNS) {
            this.attempt(place, [first, then, then, then])
            if ((first & J) !== 0 && (held & J) !== 0 && ground) {
                // The key was still down: let go, then press.
                const up = first & ~J
                this.attempt(place, [up, first, then, then])
            }
        }
        if (canDash) {
            for (const side of [L, R]) {
                this.attempt(place, [side | D, side, side, side])
                if ((powers & Power.back) !== 0 && !ground) {
                    this.thereAndBack(place, side)
                }
            }
        }
        if (dash > 0) {
            this.attempt(place, [J, J, J, J])
        }
        if (onLedge) {
            this.attempt(place, [V, V, 0, 0])
        }
    }

    /** Hold these keys, one after the other, from a place already found. */
    private attempt(place: number, keys: readonly number[]): void {
        load(this.body, this.gate, this.states, place * FIELDS)
        this.pressed = []
        for (const now of keys) {
            if (!this.frame(place, now)) {
                return
            }
        }
        // A dash toward the cast is the leap back into it: a place half way there is none to stand on.
        while (this.body.back > 0) {
            if (!this.frame(place, keys.at(-1) ?? 0)) {
                return
            }
        }
        this.arrive(place, this.pressed.length)
    }

    /** Dash away and leap back into the cast, which then gives its small hop. */
    private thereAndBack(place: number, side: number): void {
        load(this.body, this.gate, this.states, place * FIELDS)
        this.pressed = []
        const home = side === L ? R : L
        for (let i = 0; i < 24; i++) {
            const over = i > 0 && this.body.dash === 0
            const again = over && this.body.back === 0 && (this.body.held & D) === 0
            const keys = i === 0 ? side | D : (over ? home : side) | (again ? D : 0)
            if (!this.frame(place, keys)) {
                return
            }
            if ((this.did & Did.arrive) !== 0) {
                this.arrive(place, i + 1)
                return
            }
        }
    }

    private did = 0

    /** One frame. False when it ended in the hazard or in another room. */
    private frame(place: number, keys: number): boolean {
        const { body, gate, grid, quest } = this
        this.pressed.push(keys)
        const cells = gate?.open === true ? this.openCells : this.shutCells
        this.did = stepBody(body, keys, { w: grid.w, h: grid.h, cells }, quest.powers)
        if (gate !== undefined) {
            stepGate(gate, quest.room.data, body, quest.powers)
        }
        for (const target of this.targets) {
            if (!this.goals.has(target.goal) && this.meets(target)) {
                this.reached(target.goal, place)
            }
        }
        const side = exitTaken(quest.room, body.x, body.y)
        if (side !== null) {
            const exit = quest.room.exits.find((it) => it.side === side && touches(body.x, body.y, 24, 48, it.at))
            if (exit !== undefined) {
                this.reached(`exit:${side}:${exit.to}`, place)
            }
            return false
        }
        return !inHazard(grid, body.x, body.y)
    }

    private meets({ at, by }: Target): boolean {
        const { body } = this
        if (by === 'touch') {
            return touches(body.x, body.y, HALF_W, BODY_H, at)
        }
        if (by === 'strike') {
            const centre: readonly [number, number, number, number] = [(at[0] + 0.5) * TILE, (at[1] + 1) * TILE, 6, 14]
            return strikeMeets([body.x, body.y, body.face], centre)
        }
        return body.charge && body.dash === 0 && burstReaches(body.x, body.y, at)
    }

    /** A goal was met on the way from `place`: the keys pressed since are kept as a place of their own. */
    private reached(goal: Goal, place: number): void {
        if (!this.goals.has(goal)) {
            const index = this.add(place, this.pressed.length)
            this.goals.set(goal, index)
            if (goal === this.quest.goal || this.quest.until?.(goal) === true) {
                this.stop = index
            }
        }
    }

    private arrive(place: number, frames: number): void {
        const { body, gate } = this
        const castHolds = gate !== undefined && body.cast > 0 && gate.wait === 16
        if (!castHolds && body.dash === 0 && this.quest.exact !== true) {
            // A hand can wait until the cast is gone, so it need not be told apart.
            body.cast = 0
        }
        const key = this.keyOf(castHolds, 0)
        // With a dash in hand, or a jump that can still be cut, one can do all that one can do without.
        if (this.seen.has(key) || this.seen.has(this.keyOf(castHolds, CHARGE | RISING))) {
            return
        }
        const index = this.add(place, frames)
        this.seen.add(key)
        if (this.quest.enough?.(body.x, body.y, body.ground) === true) {
            this.stop = index
            return
        }
        this.queue.push(index, (this.costs[index] ?? 0) + (this.quest.guess?.(body.x, body.y) ?? 0))
    }

    private add(place: number, frames: number): number {
        const index = this.parents.length
        if ((index + 1) * FIELDS > this.states.length) {
            const wider = new Float64Array(this.states.length * 2)
            wider.set(this.states)
            this.states = wider
        }
        save(this.body, this.gate, this.states, index * FIELDS)
        this.parents.push(place)
        this.costs.push((this.costs[place] ?? 0) + frames)
        this.steps.push(String.fromCodePoint(...this.pressed))
        return index
    }

    private keyOf(castHolds: boolean, and: number): number {
        const { body, gate, coarse } = this
        const vx = Math.round(body.vx / 1.3) + 5
        const { ground } = body
        const charge = body.charge || (and & CHARGE) !== 0
        const vy = ground ? 0 : Math.round(body.vy / (body.vy < 0 ? 0.8 : 1.4)) + 8
        // Only what makes a difference from here on.
        const bits =
            (ground ? 1 : 0) |
            (body.rising || (!ground && body.vy < 0 && (and & RISING) !== 0) ? RISING : 0) |
            (charge ? CHARGE : 0) |
            (ground && (body.held & Key.jump) !== 0 ? 8 : 0) |
            (charge && body.rest > 0 ? 16 : 0) |
            (!ground && body.coyote > 0 ? 32 : 0) |
            // It will jump by itself, on the ground too: not a place to stand.
            (body.early > 0 ? 64 : 0)
        const gateBits =
            gate === undefined ? 0 : castHolds ? 8 + (body.cast >> 4) : gate.open ? 1 + (gate.wait >> 3) : 0
        const x = Math.floor(body.x / coarse) + 8
        const y = Math.floor(body.y / coarse) + 8
        let key = x * 1024 + y
        key = key * 16 + vx
        key = key * 16 + vy
        key = key * 128 + bits
        key = key * 8 + (body.dash === 0 ? 0 : (body.dash >> 2) * 2 + (body.face > 0 ? 2 : 1))
        return key * 16 + gateBits
    }
}

export function explore(quest: Quest): Found {
    return new Search(quest).run()
}
