/** A room as the physics sees it: its cells, and what in it can open, be stood on or be touched. */
import { BODY_H, Cell, HALF_W, Power, TILE, THROUGH_FLOOR, boxHits, createBody } from './motion.ts'
import type { Body, Grid } from './motion.ts'
import { CELL_H, CELL_W, DOORS, ROOMS } from './rooms.ts'
import type { Door, Gate, PowerName, Rect, RoomData } from './rooms.ts'

export interface Exit {
    readonly to: string
    readonly side: 'left' | 'right' | 'up' | 'down'
    /** The opening, in this room's tiles. */
    readonly at: Rect
}

export interface Room {
    readonly data: RoomData
    readonly w: number
    readonly h: number
    /** World tiles of its top left. */
    readonly left: number
    readonly top: number
    readonly exits: readonly Exit[]
    /** With every gate shut and every crack whole. */
    readonly cells: Uint8Array
}

/** How long a gate waits after its plate is let go. */
export const GATE_WAIT = 16
/** How far the burst of a cast reaches, from the cast's middle to the nearest side of a cracked wall. */
export const BURST_PX = 34
/** The strike reaches this far ahead of the middle. */
export const REACH_PX = 30

export const POWER_BIT: Readonly<Record<PowerName, number>> = {
    back: Power.back,
    weight: Power.weight,
    burst: Power.burst,
}

function fill(cells: Uint8Array, w: number, h: number, [x, y, wide, high]: Rect, value: number): void {
    for (let row = Math.max(0, y); row < Math.min(h, y + high); row++) {
        cells.fill(value, row * w + Math.max(0, x), row * w + Math.min(w, x + wide))
    }
}

function roomAt(x: number, y: number): RoomData | undefined {
    return ROOMS.find(
        ({ on: [col, row, wide, high] }) =>
            x >= col * CELL_W && x < (col + wide) * CELL_W && y >= row * CELL_H && y < (row + high) * CELL_H,
    )
}

/** The two exits a door makes, each in its own room's tiles. */
function exitsOf(door: Door, data: RoomData): Exit | null {
    const side = door.way === 'side'
    const before = side ? roomAt(door.x - 1, door.y) : roomAt(door.x, door.y - 1)
    const after = roomAt(door.x, door.y)
    if (before === undefined || after === undefined) {
        throw new Error(`The door at ${door.x}, ${door.y} leads nowhere.`)
    }
    if (data !== before && data !== after) {
        return null
    }
    const left = data.on[0] * CELL_W
    const top = data.on[1] * CELL_H
    const to = data === before ? after.id : before.id
    if (side) {
        const at = data === before ? door.x - left - 2 : 0
        return { to, side: data === before ? 'right' : 'left', at: [at, door.y - top, 2, door.size] }
    }
    return data === before
        ? { to, side: 'down', at: [door.x - left, door.y - top - 4, door.size, 4] }
        : { to, side: 'up', at: [door.x - left, 0, door.size, 2] }
}

export function buildRoom(data: RoomData): Room {
    const [col, row, wide, high] = data.on
    const w = wide * CELL_W
    const h = high * CELL_H
    const cells = new Uint8Array(w * h)
    const put = (rects: readonly Rect[], value: number): void => {
        for (const rect of rects) {
            fill(cells, w, h, rect, value)
        }
    }
    put(
        [
            [0, 0, w, 1],
            [0, h - 1, w, 1],
            [0, 0, 1, h],
            [w - 1, 0, 1, h],
        ],
        Cell.solid,
    )
    put(data.solid, Cell.solid)
    put(data.holes ?? [], Cell.empty)
    const exits = DOORS.map((door) => exitsOf(door, data)).filter((exit) => exit !== null)
    put(
        exits.map((exit) => exit.at),
        Cell.empty,
    )
    put(
        (data.ledges ?? []).map(([x, y, size]) => [x, y, size, 1]),
        Cell.ledge,
    )
    put(
        (data.hazards ?? []).map(([x, y, size]) => [x, y, size, 1]),
        Cell.hazard,
    )
    put(
        (data.cracked ?? []).map((crack) => crack.at),
        Cell.cracked,
    )
    put(
        (data.gates ?? []).map((gate) => gate.at),
        Cell.shut,
    )
    return { data, w, h, left: col * CELL_W, top: row * CELL_H, exits, cells }
}

const BUILT = new Map(ROOMS.map((data) => [data.id, buildRoom(data)]))

export function roomOf(id: string): Room {
    const room = BUILT.get(id)
    if (room === undefined) {
        throw new Error(`There is no room ${id}.`)
    }
    return room
}

export const ALL_ROOMS: readonly Room[] = [...BUILT.values()]

/** Everything in a room that is shut until something opens it. */
export function barriers(data: RoomData): readonly Gate[] {
    return [...(data.gates ?? []), ...(data.cracked ?? [])]
}

/** The cells with the named barriers open. */
export function cellsWith(room: Room, open: (id: string) => boolean): Uint8Array {
    const cells = Uint8Array.from(room.cells)
    for (const barrier of barriers(room.data)) {
        if (open(barrier.id)) {
            fill(cells, room.w, room.h, barrier.at, Cell.empty)
        }
    }
    return cells
}

/** Whether a standing thing at `x`, `y`, `halfW` wide to each side, touches a rectangle of tiles. */
export function touches(x: number, y: number, halfW: number, h: number, [left, top, wide, high]: Rect): boolean {
    return x + halfW > left * TILE && x - halfW < (left + wide) * TILE && y > top * TILE && y - h < (top + high) * TILE
}

function pressesPlate(x: number, y: number, [left, row, size]: readonly [number, number, number]): boolean {
    return Math.abs(y - row * TILE) < 3 && x + HALF_W > left * TILE && x - HALF_W < (left + size) * TILE
}

/** Whether the hero, or a cast with weight, stands on a plate of this gate. */
export function plateDown(data: RoomData, gate: string, body: Body, powers: number): boolean {
    for (const plate of data.plates ?? []) {
        if (plate.gate !== gate) {
            continue
        }
        if (body.ground && pressesPlate(body.x, body.y, plate.at)) {
            return true
        }
        if ((powers & Power.weight) !== 0 && body.cast > 0 && pressesPlate(body.castX, body.castY, plate.at)) {
            return true
        }
    }
    return false
}

/** Nothing shuts on the hero, nor on a cast that is still wanted. */
export function inGate(body: Body, at: Rect): boolean {
    return (
        touches(body.x, body.y, HALF_W, BODY_H, at) ||
        (body.cast > 0 && touches(body.castX, body.castY, HALF_W, BODY_H, at))
    )
}

/** A gate with a plate, as it stands now. */
export interface PlateGate {
    readonly gate: Gate
    /** Frames until it may shut. */
    wait: number
    open: boolean
}

export function plateGates(data: RoomData, open: (id: string) => boolean): PlateGate[] {
    return (data.gates ?? [])
        .filter((gate) => !open(gate.id) && (data.plates ?? []).some((plate) => plate.gate === gate.id))
        .map((gate) => ({ gate, wait: 0, open: false }))
}

/** One frame of such a gate. True when it has just opened or shut. */
export function stepGate(it: PlateGate, data: RoomData, body: Body, powers: number): boolean {
    it.wait = plateDown(data, it.gate.id, body, powers) ? GATE_WAIT : Math.max(0, it.wait - 1)
    const open = it.wait > 0 || (it.open && inGate(body, it.gate.at))
    const turned = open !== it.open
    it.open = open
    return turned
}

export function setGate(room: Room, cells: Uint8Array, gate: Gate, open: boolean): void {
    fill(cells, room.w, room.h, gate.at, open ? Cell.empty : Cell.shut)
}

export function burstReaches(castX: number, castY: number, [left, top, wide, high]: Rect): boolean {
    const y = castY - BODY_H / 2
    const dx = Math.max(left * TILE - castX, 0, castX - (left + wide) * TILE)
    const dy = Math.max(top * TILE - y, 0, y - (top + high) * TILE)
    return Math.hypot(dx, dy) <= BURST_PX
}

/** Whether a strike from here meets a thing `halfW` to each side of `atX` that stands on `atY`. */
export function strikeMeets(
    [x, y, face]: readonly [number, number, number],
    [atX, atY, halfW, h]: readonly [number, number, number, number],
): boolean {
    const from = face > 0 ? x - 4 : x - REACH_PX
    return from < atX + halfW && from + REACH_PX + 4 > atX - halfW && y - BODY_H - 2 < atY && y + 2 > atY - h
}

/** The exit whose opening the body has gone out through, if it is out. */
export function exitTaken(room: Room, x: number, y: number): Exit['side'] | null {
    if (x < 0) {
        return 'left'
    }
    if (x >= room.w * TILE) {
        return 'right'
    }
    if (y - BODY_H / 2 < 0) {
        return 'up'
    }
    return y - BODY_H / 2 >= room.h * TILE ? 'down' : null
}

/** The same place in the next room, with the speed the way through needs. */
export function comeIn(from: Room, to: Room, side: Exit['side'], body: Body, keys: number): Body {
    const x = body.x + (from.left - to.left) * TILE
    const y = body.y + (from.top - to.top) * TILE
    const next = createBody(x, y)
    next.face = body.face
    next.held = keys
    next.vx = body.vx
    if (side === 'left' || side === 'right') {
        next.x = side === 'right' ? HALF_W + 1 : to.w * TILE - HALF_W - 1
        next.vy = body.vy
        next.ground = body.ground
        next.coyote = body.coyote
        next.rising = body.rising
        while (boxHits({ w: to.w, h: to.h, cells: to.cells }, next.x, next.y, HALF_W, BODY_H) && next.y > 0) {
            next.y -= 1
        }
        return next
    }
    next.vx = 0
    if (side === 'up') {
        next.y = to.h * TILE + BODY_H / 2 - 2
        next.vy = THROUGH_FLOOR
        return next
    }
    next.y = BODY_H / 2 + 2
    next.vy = Math.min(body.vy, 3)
    return next
}

export function gridOf(room: Room, cells: Uint8Array): Grid {
    return { w: room.w, h: room.h, cells }
}

/** A step short of a door, inside: where one stands after coming through it. */
export function insideExit(exit: Exit, room: Room): Body {
    const [x, y, wide, high] = exit.at
    if (exit.side === 'left' || exit.side === 'right') {
        const body = createBody(exit.side === 'left' ? HALF_W + 1 : room.w * TILE - HALF_W - 1, (y + high) * TILE)
        body.ground = true
        body.face = exit.side === 'left' ? 1 : -1
        return body
    }
    const body = createBody((x + wide / 2) * TILE, 0)
    if (exit.side === 'down') {
        body.y = room.h * TILE + BODY_H / 2 - 2
        body.vy = THROUGH_FLOOR
        return body
    }
    body.y = BODY_H / 2 + 2
    body.vy = 3
    return body
}
