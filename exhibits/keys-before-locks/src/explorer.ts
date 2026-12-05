/**
 * The explorer: somebody to walk the level, so that its order can be watched. It knows nothing the player would
 * not: what it holds, which doors it has opened, and what it can walk to from where it stands. Its rule is the
 * plainest there is, and because a key is never used up it is enough: whenever the level can be finished, this
 * finishes it.
 *
 *   If the exit can be walked to, go there.
 *   Else if a key lies somewhere it can walk to, fetch it.
 *   Else if it holds the key to a door it can walk to, open it.
 *   Else it is stuck: nothing left to fetch, and doors it cannot open.
 *
 * It walks the tiles by `sim`'s flow field (E4.2): one flood from wherever it is going, and it reads the way from
 * the tile it stands on. A shut door is a wall in that grid.
 */
import { SOLID } from '@cutaway/core'
import type { Dungeon } from '@cutaway/core'
import { FlowSolver, cellIndex, createGrid, setWall } from '@cutaway/sim'
import type { SimGrid } from '@cutaway/sim'

import { ENTRANCE, walk } from './technique.ts'
import type { Level } from './technique.ts'

export type ErrandKind = 'key' | 'door' | 'exit' | 'stuck' | 'done'

export interface Errand {
    kind: ErrandKind
    /** Which key or door, for those two kinds. */
    index: number
}

/**
 * The rule above. `room` is where the explorer stands, `held` and `opened` are sets with one bit a key or door.
 * `steps` and `closed` are scratch, one entry a room and a corridor.
 */
export function nextErrand(
    dungeon: Dungeon,
    level: Level,
    room: number,
    held: number,
    opened: number,
    steps: Int32Array,
    closed: Uint8Array,
    out: Errand,
): Errand {
    closed.fill(0)
    for (let k = 0; k < level.lockCount; k++) {
        closed[level.lockCorridor[k] ?? 0] = (opened & (1 << k)) === 0 ? 1 : 0
    }
    walk(dungeon, room, closed, steps)
    out.kind = 'stuck'
    out.index = -1
    if (steps[level.exit] !== -1) {
        out.kind = room === level.exit ? 'done' : 'exit'
        return out
    }
    for (let k = 0; k < level.lockCount; k++) {
        if ((held & (1 << k)) === 0 && steps[level.keyRoom[k] ?? 0] !== -1) {
            out.kind = 'key'
            out.index = k
            return out
        }
    }
    for (let k = 0; k < level.lockCount; k++) {
        const corridor = dungeon.corridors[level.lockCorridor[k] ?? 0]
        const shut = (opened & (1 << k)) === 0
        const has = (held & (1 << k)) !== 0
        if (corridor !== undefined && shut && has && (steps[corridor.a] !== -1 || steps[corridor.b] !== -1)) {
            out.kind = 'door'
            out.index = k
            return out
        }
    }
    return out
}

/** The tile at the middle of a room. Key k lies `k` tiles to its right, so that two keys in a room do not hide. */
export function roomTile(dungeon: Dungeon, room: number, shift: number): number {
    const rect = dungeon.rooms[room]
    if (rect === undefined) {
        return 0
    }
    const x = Math.min(rect.x1 - 1, Math.floor((rect.x0 + rect.x1 - 1) / 2) + shift)
    return Math.floor((rect.z0 + rect.z1 - 1) / 2) * dungeon.width + x
}

/** The tile a corridor's door stands on: its middle. */
export function doorTile(dungeon: Dungeon, corridor: number): number {
    const rect = dungeon.corridors[corridor]
    if (rect === undefined) {
        return 0
    }
    return Math.floor((rect.z0 + rect.z1 - 1) / 2) * dungeon.width + Math.floor((rect.x0 + rect.x1 - 1) / 2)
}

export class Explorer {
    /** Where it is, in tiles, and may be between two. */
    x = 0
    z = 0
    held = 0
    opened = 0
    readonly errand: Errand = { kind: 'done', index: -1 }
    /** Tiles walked since the level began. */
    walked = 0

    readonly #grid: SimGrid
    readonly #flow: FlowSolver
    #dungeon: Dungeon | null = null
    #level: Level | null = null
    #room = ENTRANCE
    #from = 0
    #to = 0
    #goal = 0
    /** 0..1 of the way from one tile to the next. */
    #part = 0
    #steps = new Int32Array(0)
    #closed = new Uint8Array(0)

    constructor(width: number, height: number) {
        this.#grid = createGrid(width, height, 1)
        this.#flow = new FlowSolver(this.#grid)
    }

    /** Stand at the entrance of a new level, holding nothing. */
    enter(dungeon: Dungeon, level: Level): void {
        this.#dungeon = dungeon
        this.#level = level
        this.#steps = new Int32Array(dungeon.rooms.length)
        this.#closed = new Uint8Array(dungeon.corridors.length)
        this.held = 0
        this.opened = 0
        this.walked = 0
        this.#room = ENTRANCE
        this.#from = roomTile(dungeon, ENTRANCE, 0)
        this.#to = this.#from
        this.#part = 0
        const { width, height } = dungeon
        for (let z = 0; z < height; z++) {
            for (let x = 0; x < width; x++) {
                setWall(this.#grid, x, z, dungeon.tiles[z * width + x] === SOLID)
            }
        }
        for (let k = 0; k < level.lockCount; k++) {
            this.#setDoor(k, true)
        }
        this.#place()
        this.#arrive()
    }

    #setDoor(k: number, shut: boolean): void {
        const dungeon = this.#dungeon
        const level = this.#level
        if (dungeon !== null && level !== null) {
            const tile = doorTile(dungeon, level.lockCorridor[k] ?? 0)
            setWall(this.#grid, tile % dungeon.width, Math.floor(tile / dungeon.width), shut)
        }
    }

    #place(): void {
        const width = this.#grid.width
        const fx = this.#from % width
        const fz = Math.floor(this.#from / width)
        this.x = fx + ((this.#to % width) - fx) * this.#part
        this.z = fz + (Math.floor(this.#to / width) - fz) * this.#part
    }

    /** At a tile with nothing to walk to: do what the errand was for, choose the next one, and flood towards it. */
    #arrive(): void {
        const dungeon = this.#dungeon
        const level = this.#level
        if (dungeon === null || level === null) {
            return
        }
        const { errand } = this
        if (errand.kind === 'key' && this.#from === this.#goal) {
            this.held |= 1 << errand.index
            this.#room = level.keyRoom[errand.index] ?? ENTRANCE
        } else if (errand.kind === 'door' && this.#from === this.#goal) {
            this.opened |= 1 << errand.index
            this.#room = dungeon.corridors[level.lockCorridor[errand.index] ?? 0]?.a ?? ENTRANCE
        } else if (errand.kind === 'exit' && this.#from === this.#goal) {
            this.#room = level.exit
        }
        nextErrand(dungeon, level, this.#room, this.held, this.opened, this.#steps, this.#closed, errand)
        if (errand.kind === 'key') {
            this.#goal = roomTile(dungeon, level.keyRoom[errand.index] ?? 0, errand.index)
        } else if (errand.kind === 'door') {
            // The key turns as the explorer sets off: the door is a wall no longer, and the flood can reach it.
            this.#setDoor(errand.index, false)
            this.#goal = doorTile(dungeon, level.lockCorridor[errand.index] ?? 0)
        } else if (errand.kind === 'exit') {
            this.#goal = roomTile(dungeon, level.exit, 0)
        } else {
            return
        }
        this.#flow.solve([cellIndex(this.#grid, this.#goal % dungeon.width, Math.floor(this.#goal / dungeon.width))])
    }

    /** True once there is nothing more it can do: at the exit, or stuck. */
    get resting(): boolean {
        return this.errand.kind === 'done' || this.errand.kind === 'stuck'
    }

    /** Walk on by `tiles`, which may be a fraction or several. */
    walk(tiles: number): void {
        const width = this.#grid.width
        for (let left = tiles; left > 0 && !this.resting;) {
            if (this.#from === this.#to) {
                if (this.#from === this.#goal) {
                    this.#arrive()
                    continue
                }
                const { dirX, dirY } = this.#flow.field
                const next = this.#from + (dirX[this.#from] ?? 0) + (dirY[this.#from] ?? 0) * width
                if (next === this.#from) {
                    // The flood never reached this tile. It cannot happen while the graph and the tiles agree.
                    this.errand.kind = 'stuck'
                    break
                }
                this.#to = next
                this.#part = 0
            }
            const step = Math.min(left, 1 - this.#part)
            this.#part += step
            this.walked += step
            left -= step
            if (this.#part >= 1) {
                this.#from = this.#to
                this.#part = 0
            }
        }
        this.#place()
    }
}
