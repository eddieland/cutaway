/**
 * E83 Keys Before Locks: a level's order is designed on its graph.
 *
 * E54 made a dungeon as a graph first: rooms are its points and corridors its lines. A locked door is a line
 * that cannot be crossed without its key, and that is all a designer needs to give a level an order: first this
 * part, then the key, then the part behind the door. Two things can go wrong, and each has a rule.
 *
 *   A lock that can be walked round orders nothing. So a lock goes only on a corridor with no way round it:
 *   one whose closing cuts the exit off from the entrance. Graph people call that a bridge.
 *
 *   A key behind its own door ends the game. So keys are placed in the order the doors open: key 1 among the
 *   rooms that can be reached with no key at all, key 2 among the rooms that key 1 opened, and so on. Whatever
 *   the player holds, the next key is somewhere they can already walk to.
 *
 * Then prove it, as E54 proved every room could be reached. The solver below walks every (room, keys held) the
 * player could ever be in, and the level can be finished if one of them is the exit.
 *
 * Everything here reads the dungeon's graph and nothing else: `rooms.length`, and each corridor's two rooms.
 */
import { hashCell } from '@cutaway/core'
import type { Dungeon } from '@cutaway/core'

export const MAX_LOCKS = 3

/** The entrance is room 0. The exit is the room farthest from it, counted in corridors. */
export const ENTRANCE = 0

export interface LevelSettings {
    readonly seed: number
    /** How many locks are asked for. Fewer are placed when the dungeon has too few corridors that can hold one. */
    readonly locks: number
    /** Break-it switch one. On: each key among the rooms the key before it opened. Off: in any room, by hash. */
    readonly keysInOrder: boolean
    /** Break-it switch two. On: locks only on bridges. Off: on any corridors of the shortest route. */
    readonly locksOnBridges: boolean
}

export interface Level {
    readonly exit: number
    /** Locks placed, in the order the route meets them. */
    readonly lockCount: number
    /** Lock k is on this corridor, and its key is in this room. */
    readonly lockCorridor: Int32Array
    readonly keyRoom: Int32Array
    /** Corridors that could have held a lock: the bridges between the entrance and the exit. */
    readonly bridges: number
}

/**
 * Which rooms can be walked to from `start` with some corridors closed: the ones with a 1 in `closed`. Writes
 * each room's distance in corridors into `out`, or -1, and returns how many were reached. A breadth-first flood,
 * as E54's is, over the graph and not the tiles.
 */
export function walk(dungeon: Dungeon, start: number, closed: Uint8Array, out: Int32Array): number {
    out.fill(-1)
    out[start] = 0
    let reached = 1
    // Rooms are few: keep offering every corridor until a whole pass adds nothing.
    for (let grew = true; grew;) {
        grew = false
        for (const [index, corridor] of dungeon.corridors.entries()) {
            if (closed[index] === 1) {
                continue
            }
            const a = out[corridor.a] ?? -1
            const b = out[corridor.b] ?? -1
            if (a !== -1 && (b === -1 || b > a + 1)) {
                reached += b === -1 ? 1 : 0
                out[corridor.b] = a + 1
                grew = true
            } else if (b !== -1 && (a === -1 || a > b + 1)) {
                reached += a === -1 ? 1 : 0
                out[corridor.a] = b + 1
                grew = true
            }
        }
    }
    return reached
}

/** The room farthest from the entrance, in corridors. Of several as far, the one with the lowest number. */
export function exitOf(dungeon: Dungeon): number {
    const steps = new Int32Array(dungeon.rooms.length)
    walk(dungeon, ENTRANCE, new Uint8Array(dungeon.corridors.length), steps)
    let exit = ENTRANCE
    for (let room = 0; room < steps.length; room++) {
        exit = (steps[room] ?? -1) > (steps[exit] ?? -1) ? room : exit
    }
    return exit
}

/**
 * Rule one. The corridors whose closing cuts the exit off: close each in turn and see whether the exit can
 * still be walked to. Returned in the order the route meets them, nearest the entrance first.
 */
export function bridgesTo(dungeon: Dungeon, exit: number): number[] {
    const closed = new Uint8Array(dungeon.corridors.length)
    const steps = new Int32Array(dungeon.rooms.length)
    const open = new Int32Array(dungeon.rooms.length)
    walk(dungeon, ENTRANCE, closed, open)
    const bridges: number[] = []
    for (let index = 0; index < dungeon.corridors.length; index++) {
        closed[index] = 1
        walk(dungeon, ENTRANCE, closed, steps)
        if (steps[exit] === -1) {
            bridges.push(index)
        }
        closed[index] = 0
    }
    return bridges.toSorted((a, b) => nearEnd(dungeon, open, a) - nearEnd(dungeon, open, b))
}

/** How far from the entrance a corridor starts. */
function nearEnd(dungeon: Dungeon, steps: Int32Array, corridor: number): number {
    const { a = 0, b = 0 } = dungeon.corridors[corridor] ?? {}
    return Math.min(steps[a] ?? 0, steps[b] ?? 0)
}

/** The corridors of one shortest route from the entrance to the exit, nearest the entrance first. */
export function routeTo(dungeon: Dungeon, exit: number): number[] {
    const steps = new Int32Array(dungeon.rooms.length)
    walk(dungeon, ENTRANCE, new Uint8Array(dungeon.corridors.length), steps)
    const route: number[] = []
    // Walk home from the exit: at each room, the first corridor that leads one step nearer the entrance.
    for (let room = exit; room !== ENTRANCE;) {
        const here = steps[room] ?? 0
        const back = dungeon.corridors.findIndex(
            (c) => (c.a === room && steps[c.b] === here - 1) || (c.b === room && steps[c.a] === here - 1),
        )
        const corridor = dungeon.corridors[back]
        if (corridor === undefined) {
            break
        }
        route.unshift(back)
        room = corridor.a === room ? corridor.b : corridor.a
    }
    return route
}

/**
 * Design the level: where the locks go, then where the keys go.
 */
export function designLevel(dungeon: Dungeon, settings: LevelSettings): Level {
    const { seed } = settings
    const exit = exitOf(dungeon)
    const bridges = bridgesTo(dungeon, exit)

    // Locks. Of the corridors that may hold one, the ones with the lowest hash, kept in route order.
    const candidates = settings.locksOnBridges ? bridges : routeTo(dungeon, exit)
    const chosen = new Set(
        candidates
            .toSorted((a, b) => hashCell(seed + 8301, a, 0) - hashCell(seed + 8301, b, 0))
            .slice(0, settings.locks),
    )
    const lockCorridor = Int32Array.from(candidates.filter((corridor) => chosen.has(corridor)))
    const lockCount = lockCorridor.length

    // Keys. Rule two: key k goes among the rooms that can be reached while locks k and after are still shut,
    // and of those, among the ones lock k-1 was hiding. Those are the rooms key k-1 opened.
    const keyRoom = new Int32Array(lockCount)
    const closed = new Uint8Array(dungeon.corridors.length)
    const before = new Int32Array(dungeon.rooms.length).fill(-1)
    const now = new Int32Array(dungeon.rooms.length)
    for (const corridor of lockCorridor) {
        closed[corridor] = 1
    }
    for (let k = 0; k < lockCount; k++) {
        walk(dungeon, ENTRANCE, closed, now)
        if (settings.keysInOrder) {
            const reachable = roomsWhere(now, null)
            const opened = roomsWhere(now, before)
            const among = opened.length > 0 ? opened : reachable
            keyRoom[k] = among[hashCell(seed + 8302, k, 0) % among.length] ?? ENTRANCE
        } else {
            // The break: any room at all. Sooner or later, one behind its own door.
            keyRoom[k] = hashCell(seed + 8302, k, 0) % dungeon.rooms.length
        }
        before.set(now)
        // Key k is placed; its lock counts as open for the keys after it.
        closed[lockCorridor[k] ?? 0] = 0
    }
    return { exit, lockCount, lockCorridor, keyRoom, bridges: bridges.length }
}

/** The rooms `now` reaches, or with `before` given, only those of them it did not. */
function roomsWhere(now: Int32Array, before: Int32Array | null): number[] {
    const rooms: number[] = []
    for (let room = 0; room < now.length; room++) {
        if (now[room] !== -1 && (before === null || before[room] === -1)) {
            rooms.push(room)
        }
    }
    return rooms
}

/** What the solver found. */
export interface Solution {
    /** True if the exit can be reached. */
    readonly finishable: boolean
    /** One per room: 1 if the player can ever stand in it. */
    readonly reachable: Uint8Array
    /** How many (room, keys held) the player can be in: the size of what was searched. */
    readonly states: number
}

/**
 * The proof. A state is a room and the set of keys held, one bit a key. From a state the player can cross any
 * corridor that is not locked, or whose key they hold, and on arriving picks up whatever keys lie in the room.
 * Visit every state that can be reached from the entrance holding nothing.
 */
export function solve(dungeon: Dungeon, level: Level): Solution {
    const rooms = dungeon.rooms.length
    const sets = 1 << level.lockCount
    const seen = new Uint8Array(rooms * sets)
    const reachable = new Uint8Array(rooms)
    const queue: number[] = []
    const keysIn = (room: number): number => {
        let keys = 0
        for (let k = 0; k < level.lockCount; k++) {
            keys |= level.keyRoom[k] === room ? 1 << k : 0
        }
        return keys
    }
    const visit = (room: number, held: number): void => {
        const keys = held | keysIn(room)
        if (seen[room * sets + keys] === 0) {
            seen[room * sets + keys] = 1
            reachable[room] = 1
            queue.push(room * sets + keys)
        }
    }
    visit(ENTRANCE, 0)
    // The queue grows as it is read: each state visited is added to its end.
    for (const state of queue) {
        const room = Math.floor(state / sets)
        const keys = state % sets
        for (const [index, corridor] of dungeon.corridors.entries()) {
            const lock = level.lockCorridor.indexOf(index)
            const shut = lock !== -1 && (keys & (1 << lock)) === 0
            if (shut || (corridor.a !== room && corridor.b !== room)) {
                continue
            }
            visit(corridor.a === room ? corridor.b : corridor.a, keys)
        }
    }
    return { finishable: reachable[level.exit] === 1, reachable, states: queue.length }
}

/**
 * How many locked doors stand between the entrance and each room, at the least: the band the Lens colors the
 * room by. Room by room, the fewest over every way in. With locks on bridges the bands nest, each inside the
 * last, and that nesting is the order of play.
 */
export function locksBefore(dungeon: Dungeon, level: Level, out: Int32Array): void {
    out.fill(-1)
    out[ENTRANCE] = 0
    for (let grew = true; grew;) {
        grew = false
        for (const [index, corridor] of dungeon.corridors.entries()) {
            const toll = level.lockCorridor.includes(index) ? 1 : 0
            for (const [from, to] of [
                [corridor.a, corridor.b],
                [corridor.b, corridor.a],
            ] as const) {
                const here = out[from] ?? -1
                const there = out[to] ?? -1
                if (here !== -1 && (there === -1 || there > here + toll)) {
                    out[to] = here + toll
                    grew = true
                }
            }
        }
    }
}

/** Locks that order nothing: the exit can be reached with that door never opened and every other one open. */
export function locksWalkedRound(dungeon: Dungeon, level: Level): number {
    const closed = new Uint8Array(dungeon.corridors.length)
    const steps = new Int32Array(dungeon.rooms.length)
    let round = 0
    for (const corridor of level.lockCorridor) {
        closed[corridor] = 1
        walk(dungeon, ENTRANCE, closed, steps)
        round += steps[level.exit] === -1 ? 0 : 1
        closed[corridor] = 0
    }
    return round
}
