/**
 * E6.5 Rooms: the technique.
 *
 * A dungeon generator has one hard promise to keep: every room can be reached. The way to
 * keep it is to decide how rooms connect before worrying about what they look like. A level
 * is a graph first (rooms are its points, corridors its lines) and geometry second.
 *
 * Four steps, in order:
 *
 *   1. split      cut a rectangle of tiles in two, then each half in two, to a chosen depth
 *   2. join       walking back up, every cut joins one region on each side of its line
 *   3. placeRooms a room inside each final region, covering the doorways it was promised
 *   4. connect    carve the corridors, and add a few loops
 *   5. flood      walk the carved tiles from the first room, to prove every room was reached
 *
 * Step 2 is where the promise is kept. Each cut made two halves; if each half is connected
 * inside itself, one corridor across the cut connects the whole. The smallest halves are
 * single rooms, which are connected by definition. So the tree of cuts is also a tree of
 * corridors that reaches everything: a spanning tree.
 *
 * Every choice is a hash of the seed and of what is being chosen, never a shared random
 * stream (E6.1), so the same seed gives the same dungeon and moving one slider does not
 * reshuffle the rest.
 *
 * Steps 1 to 4 began in this file and moved to `packages/core/src/dungeon.ts` when E6.6
 * Doorways needed a dungeon to walk through. Read them there, in order: `split`, `join`,
 * `placeRooms`, `loops`, and `generateDungeon`, which runs all four and carves the tiles.
 * What stays here is the fifth step, the proof.
 *
 * Tiles are counted from the top-left corner. A rectangle covers x0 up to, not including, x1.
 */
import { SOLID } from '@cutaway/core'
import type { Dungeon, Rect } from '@cutaway/core'

/**
 * Step 5. The proof: flood fill.
 *
 * Start on a floor tile of room 0 and spread to every floor tile next to one already
 * reached, until nothing new turns up. A room is reachable if the flood got into it. This
 * does not trust the graph; it walks the carved tiles, the way a player would.
 */
export function flood(tiles: Uint8Array, width: number, height: number, rooms: readonly Rect[]): Uint8Array {
    const reached = new Uint8Array(width * height)
    const queue = new Int32Array(width * height)
    let head = 0
    let tail = 0
    const start = rooms[0]
    if (start !== undefined) {
        queue[tail++] = start.z0 * width + start.x0
        reached[start.z0 * width + start.x0] = 1
    }
    while (head < tail) {
        const tile = queue[head++] ?? 0
        const x = tile % width
        const z = (tile - x) / width
        for (let side = 0; side < 4; side++) {
            const nx = x + (side === 0 ? 1 : side === 1 ? -1 : 0)
            const nz = z + (side === 2 ? 1 : side === 3 ? -1 : 0)
            const next = nz * width + nx
            if (nx < 0 || nz < 0 || nx >= width || nz >= height || reached[next] === 1 || tiles[next] === SOLID) {
                continue
            }
            reached[next] = 1
            queue[tail++] = next
        }
    }
    return Uint8Array.from(rooms, (room) => reached[room.z0 * width + room.x0] ?? 0)
}

/** A dungeon with the flood fill's verdict: which rooms can be reached from room 0, and how many. */
export interface Reachability {
    /** One per room: 1 when the flood fill reached it. */
    readonly reachable: Uint8Array
    readonly count: number
}

export function reachability(dungeon: Dungeon): Reachability {
    const reachable = flood(dungeon.tiles, dungeon.width, dungeon.height, dungeon.rooms)
    let count = 0
    for (const flag of reachable) {
        count += flag
    }
    return { reachable, count }
}

/** How many rooms have exactly one corridor: the dead ends a player has to walk back out of. */
export function deadEnds(dungeon: Dungeon): number {
    const doors = new Uint8Array(dungeon.rooms.length)
    for (const corridor of dungeon.corridors) {
        doors[corridor.a] = (doors[corridor.a] ?? 0) + 1
        doors[corridor.b] = (doors[corridor.b] ?? 0) + 1
    }
    let count = 0
    for (const n of doors) {
        count += n === 1 ? 1 : 0
    }
    return count
}
