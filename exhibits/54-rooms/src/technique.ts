/**
 * E54 Rooms: the technique.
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
 *   4. connect    carve the corridors, add a few loops, then flood-fill to prove it worked
 *
 * Step 2 is where the promise is kept. Each cut made two halves; if each half is connected
 * inside itself, one corridor across the cut connects the whole. The smallest halves are
 * single rooms, which are connected by definition. So the tree of cuts is also a tree of
 * corridors that reaches everything: a spanning tree.
 *
 * Every choice is a hash of the seed and of what is being chosen, never a shared random
 * stream (E50), so the same seed gives the same dungeon and moving one slider does not
 * reshuffle the rest.
 *
 * Tiles are counted from the top-left corner. A rectangle covers x0 up to, not including, x1.
 */
import { hashCell, hashToFloat } from '@cutaway/core'

export interface Rect {
    x0: number
    z0: number
    x1: number
    z1: number
}

/** One node of the tree of cuts. A node with no children is a leaf, and holds a room. */
export interface SplitNode extends Rect {
    depth: number
    /** Indices of the two halves, or -1 for a leaf. */
    a: number
    b: number
    /** For a leaf, which room it holds. */
    room: number
}

/** A leaf's room, and the rows and columns it has promised to cover so corridors can run straight. */
export interface Room extends Rect {
    readonly node: number
    /** Columns promised to corridors that leave upward or downward; empty when `needX0 > needX1`. */
    needX0: number
    needX1: number
    /** Rows promised to corridors that leave left or right. */
    needZ0: number
    needZ1: number
}

/** A corridor between two rooms: a straight run of tiles, one tile wide. */
export interface Corridor extends Rect {
    readonly a: number
    readonly b: number
    /** Part of the spanning tree, or an extra loop. */
    readonly tree: boolean
    /** True when the corridor runs along x, joining a room on the left to one on the right. */
    readonly alongX: boolean
}

export interface DungeonSettings {
    readonly seed: number
    /** Tiles across and down. */
    readonly width: number
    readonly height: number
    /** How many times space is cut in two. 4 gives up to 16 rooms. */
    readonly depth: number
    /** 0 makes rooms as small as their doorways allow; 1 fills each region. */
    readonly roomSize: number
    /** Chance, 0..1, that two facing rooms get a corridor the spanning tree did not need. */
    readonly loopChance: number
    /** The break-it switch: false skips the spanning tree and carves only the loops. */
    readonly connect: boolean
}

export const SOLID = 0
export const ROOM_FLOOR = 1
export const CORRIDOR_FLOOR = 2

export interface Dungeon {
    readonly width: number
    readonly height: number
    readonly nodes: readonly SplitNode[]
    readonly rooms: readonly Room[]
    readonly corridors: readonly Corridor[]
    /** One per tile: SOLID, ROOM_FLOOR or CORRIDOR_FLOOR. */
    readonly tiles: Uint8Array
    /** One per room: 1 when the flood fill reached it from room 0. */
    readonly reachable: Uint8Array
    readonly reachableCount: number
}

/** A region is never cut if a half would be narrower than this: room for a 3-tile room and its walls. */
export const MIN_LEAF = 7
const MIN_ROOM = 3

/** A different, repeatable fraction for each (thing, question) pair. */
function roll(seed: number, thing: number, question: number): number {
    return hashToFloat(hashCell(seed, thing, question))
}

/**
 * Step 1. Binary space partition.
 *
 * Take the whole floor. Cut it in two with a straight line, somewhere near the middle. Do
 * the same to each half, and again, `depth` times. A long region is cut across its length,
 * so regions stay roughly square. The result is a tree: the floor at the root, its halves
 * below it, and at the bottom the leaves, which tile the floor without gaps or overlaps.
 */
export function split(seed: number, width: number, height: number, depth: number): SplitNode[] {
    const nodes: SplitNode[] = [{ x0: 0, z0: 0, x1: width, z1: height, depth: 0, a: -1, b: -1, room: -1 }]
    for (let n = 0; n < nodes.length; n++) {
        const node = nodes[n]
        if (node === undefined || node.depth >= depth) {
            continue
        }
        const w = node.x1 - node.x0
        const h = node.z1 - node.z0
        const canCutX = w >= MIN_LEAF * 2
        const canCutZ = h >= MIN_LEAF * 2
        if (!canCutX && !canCutZ) {
            continue
        }
        // Cut the long way; when the region is nearly square, let the hash choose.
        let cutX = w > h * 1.25 || (h <= w * 1.25 && roll(seed, n, 0) < 0.5)
        if (cutX && !canCutX) {
            cutX = false
        } else if (!cutX && !canCutZ) {
            cutX = true
        }
        const size = cutX ? w : h
        const offset = Math.round(size * (0.4 + roll(seed, n, 1) * 0.2))
        const cut = Math.min(size - MIN_LEAF, Math.max(MIN_LEAF, offset))
        node.a = nodes.length
        node.b = nodes.length + 1
        // The two halves: the same rectangle, with one edge of each moved to the cut.
        const first: SplitNode = { ...node, depth: node.depth + 1, a: -1, b: -1 }
        const second: SplitNode = { ...first }
        if (cutX) {
            first.x1 = second.x0 = node.x0 + cut
        } else {
            first.z1 = second.z0 = node.z0 + cut
        }
        nodes.push(first, second)
    }
    return nodes
}

/** A corridor that is promised but not yet carved: which two rooms, and the row or column it will run along. */
interface Pledge {
    a: number
    b: number
    alongX: boolean
    at: number
}

/** The leaves under `node` that touch the line x = `line` (or z = `line`). */
function leavesOnLine(nodes: readonly SplitNode[], node: number, alongX: boolean, line: number, out: number[]): void {
    const n = nodes[node]
    if (n === undefined) {
        return
    }
    if (n.a === -1) {
        const touches = alongX ? n.x0 === line || n.x1 === line : n.z0 === line || n.z1 === line
        if (touches) {
            out.push(node)
        }
        return
    }
    leavesOnLine(nodes, n.a, alongX, line, out)
    leavesOnLine(nodes, n.b, alongX, line, out)
}

/**
 * The stretch of a shared border where a straight corridor between two leaves could cross:
 * inside both, and one tile clear of each one's corners, where its room cannot go.
 * Returns [first, last], with first > last when there is no such stretch.
 */
function crossing(a: SplitNode, b: SplitNode, alongX: boolean): [number, number] {
    return alongX
        ? [Math.max(a.z0, b.z0) + 1, Math.min(a.z1, b.z1) - 2]
        : [Math.max(a.x0, b.x0) + 1, Math.min(a.x1, b.x1) - 2]
}

/**
 * Step 2. Join the two halves of every cut.
 *
 * For each cut, pick one leaf touching the line on each side, and one tile along the line
 * where a straight corridor will cross. Both leaves' rooms promise to cover that row or
 * column. Nothing is carved yet: these are promises the rooms must keep in step 3.
 */
function join(seed: number, nodes: readonly SplitNode[], rooms: Room[]): Pledge[] {
    const pledges: Pledge[] = []
    const left: number[] = []
    const right: number[] = []
    nodes.forEach((node, n) => {
        const first = nodes[node.a]
        const second = nodes[node.b]
        if (first === undefined || second === undefined) {
            return
        }
        // The halves sit side by side when the cut was along x; the corridor then runs along x too.
        const alongX = first.x1 === second.x0 && first.z0 === second.z0
        const line = alongX ? first.x1 : first.z1
        left.length = 0
        right.length = 0
        leavesOnLine(nodes, node.a, alongX, line, left)
        leavesOnLine(nodes, node.b, alongX, line, right)
        // Every pair of leaves that face each other across the line with room for a corridor.
        const pairs: [number, number][] = []
        for (const l of left) {
            for (const r of right) {
                const leafL = nodes[l]
                const leafR = nodes[r]
                if (leafL !== undefined && leafR !== undefined) {
                    const [from, to] = crossing(leafL, leafR, alongX)
                    if (from <= to) {
                        pairs.push([l, r])
                    }
                }
            }
        }
        // There is always at least one: the first leaf on each side starts at the same corner.
        const pair = pairs[Math.floor(roll(seed, n, 2) * pairs.length)]
        const leafL = nodes[pair?.[0] ?? -1]
        const leafR = nodes[pair?.[1] ?? -1]
        const roomL = rooms[leafL?.room ?? -1]
        const roomR = rooms[leafR?.room ?? -1]
        if (leafL === undefined || leafR === undefined || roomL === undefined || roomR === undefined) {
            return
        }
        const [from, to] = crossing(leafL, leafR, alongX)
        const at = from + Math.floor(roll(seed, n, 3) * (to - from + 1))
        for (const room of [roomL, roomR]) {
            if (alongX) {
                room.needZ0 = Math.min(room.needZ0, at)
                room.needZ1 = Math.max(room.needZ1, at)
            } else {
                room.needX0 = Math.min(room.needX0, at)
                room.needX1 = Math.max(room.needX1, at)
            }
        }
        pledges.push({ a: leafL.room, b: leafR.room, alongX, at })
    })
    return pledges
}

/**
 * Step 3. A room in each leaf.
 *
 * A room keeps one tile clear of its leaf's edge, so two rooms never share a wall. Inside
 * that it is as big as the size setting says, placed by the hash, and then stretched just
 * far enough to cover every row and column it promised in step 2.
 */
function placeRooms(seed: number, nodes: readonly SplitNode[], rooms: Room[], roomSize: number): void {
    for (const room of rooms) {
        const leaf = nodes[room.node]
        if (leaf === undefined) {
            continue
        }
        const spanX = leaf.x1 - leaf.x0 - 2
        const spanZ = leaf.z1 - leaf.z0 - 2
        const w = Math.max(MIN_ROOM, Math.round(spanX * roomSize * (0.7 + roll(seed, room.node, 4) * 0.3)))
        const h = Math.max(MIN_ROOM, Math.round(spanZ * roomSize * (0.7 + roll(seed, room.node, 5) * 0.3)))
        room.x0 = leaf.x0 + 1 + Math.floor(roll(seed, room.node, 6) * (spanX - w + 1))
        room.z0 = leaf.z0 + 1 + Math.floor(roll(seed, room.node, 7) * (spanZ - h + 1))
        room.x1 = room.x0 + w
        room.z1 = room.z0 + h
        if (room.needX0 <= room.needX1) {
            room.x0 = Math.min(room.x0, room.needX0)
            room.x1 = Math.max(room.x1, room.needX1 + 1)
        }
        if (room.needZ0 <= room.needZ1) {
            room.z0 = Math.min(room.z0, room.needZ0)
            room.z1 = Math.max(room.z1, room.needZ1 + 1)
        }
    }
}

/** The straight run of tiles between two rooms along a row or column that both of them cover. */
function corridorBetween(
    a: Room,
    b: Room,
    alongX: boolean,
    at: number,
    ia: number,
    ib: number,
    tree: boolean,
): Corridor {
    return alongX
        ? { a: ia, b: ib, tree, alongX, x0: a.x1, x1: b.x0, z0: at, z1: at + 1 }
        : { a: ia, b: ib, tree, alongX, x0: at, x1: at + 1, z0: a.z1, z1: b.z0 }
}

/**
 * Step 4a. Loops.
 *
 * A spanning tree has exactly one route between any two rooms, which means dead ends and
 * backtracking. Any other two rooms that face each other across a shared border, with a
 * row or column in common, may get a corridor too. Whether a pair does is its own fixed
 * fraction compared with `loopChance`, so raising the chance only ever adds loops.
 */
function loops(
    seed: number,
    nodes: readonly SplitNode[],
    rooms: readonly Room[],
    joined: ReadonlySet<number>,
    loopChance: number,
    out: Corridor[],
): void {
    for (let ia = 0; ia < rooms.length; ia++) {
        for (let ib = 0; ib < rooms.length; ib++) {
            const a = rooms[ia]
            const b = rooms[ib]
            const leafA = nodes[a?.node ?? -1]
            const leafB = nodes[b?.node ?? -1]
            if (a === undefined || b === undefined || leafA === undefined || leafB === undefined) {
                continue
            }
            // `a` is always the left or upper room, so each pair is looked at once.
            const sideBySide = leafA.x1 === leafB.x0
            const stacked = leafA.z1 === leafB.z0
            if ((!sideBySide && !stacked) || joined.has(ia * rooms.length + ib)) {
                continue
            }
            const from = sideBySide ? Math.max(a.z0, b.z0) : Math.max(a.x0, b.x0)
            const to = sideBySide ? Math.min(a.z1, b.z1) - 1 : Math.min(a.x1, b.x1) - 1
            if (from > to || roll(seed, ia * rooms.length + ib, 8) >= loopChance) {
                continue
            }
            const at = from + Math.floor(roll(seed, ia * rooms.length + ib, 9) * (to - from + 1))
            out.push(corridorBetween(a, b, sideBySide, at, ia, ib, false))
        }
    }
}

/**
 * Step 4b. The proof: flood fill.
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

/** All four steps: a dungeon from its settings. */
export function generateDungeon(settings: DungeonSettings): Dungeon {
    const { seed, width, height } = settings
    const nodes = split(seed, width, height, settings.depth)
    const rooms: Room[] = []
    nodes.forEach((node, n) => {
        if (node.a === -1) {
            node.room = rooms.length
            // The room's rectangle is filled in by step 3; its promises start empty.
            rooms.push({
                node: n,
                x0: 0,
                z0: 0,
                x1: 0,
                z1: 0,
                needX0: Infinity,
                needX1: -Infinity,
                needZ0: Infinity,
                needZ1: -Infinity,
            })
        }
    })
    const promises = join(seed, nodes, rooms)
    placeRooms(seed, nodes, rooms, settings.roomSize)

    const corridors: Corridor[] = []
    const joined = new Set<number>()
    for (const { a, b, alongX, at } of promises) {
        const roomA = rooms[a]
        const roomB = rooms[b]
        joined.add(a * rooms.length + b)
        // The break-it switch: without the connection pass the promises are simply not kept.
        if (settings.connect && roomA !== undefined && roomB !== undefined) {
            corridors.push(corridorBetween(roomA, roomB, alongX, at, a, b, true))
        }
    }
    loops(seed, nodes, rooms, joined, settings.loopChance, corridors)

    const tiles = new Uint8Array(width * height)
    const carve = (rect: Rect, kind: number): void => {
        for (let z = rect.z0; z < rect.z1; z++) {
            tiles.fill(kind, z * width + rect.x0, z * width + rect.x1)
        }
    }
    for (const room of rooms) {
        carve(room, ROOM_FLOOR)
    }
    for (const corridor of corridors) {
        carve(corridor, CORRIDOR_FLOOR)
    }
    const reachable = flood(tiles, width, height, rooms)
    let reachableCount = 0
    for (const flag of reachable) {
        reachableCount += flag
    }
    return { width, height, nodes, rooms, corridors, tiles, reachable, reachableCount }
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
