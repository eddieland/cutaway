/**
 * A dungeon as portal culling wants it: cells, and the portals between them. This is set-up,
 * done once; the technique itself is in technique.ts.
 */
import { SOLID, WALL_HEIGHT_M, tileToWorldX, tileToWorldZ } from '@cutaway/core'
import type { Dungeon } from '@cutaway/core'

/** The dungeon as cells and portals, laid out flat. Cell c is room c, or corridor c - rooms. */
export interface PortalWorld {
    readonly cells: number
    readonly rooms: number
    /** Six numbers per cell: the box's lowest corner, then its highest. */
    readonly cellBox: Float32Array
    readonly portals: number
    /** Two per portal: the cells on its two sides. Portal 2k and 2k + 1 are the ends of corridor k. */
    readonly portalCells: Int32Array
    /** Twelve per portal: its four corners, in order round its edge. */
    readonly portalCorners: Float32Array
    /** The portals of cell c are `cellPortals[cellPortalStart[c] .. cellPortalStart[c + 1])`. */
    readonly cellPortalStart: Uint32Array
    readonly cellPortals: Uint32Array
    /** One per portal: 1 while its door stands open. Tap a door to change it. */
    readonly open: Uint8Array
}

/** Read the cells and portals off the dungeon's rooms and corridors. */
export function buildPortalWorld(dungeon: Dungeon): PortalWorld {
    const rooms = dungeon.rooms.length
    const corridors = dungeon.corridors.length
    const cells = rooms + corridors
    const cellBox = new Float32Array(cells * 6)
    const rects = [...dungeon.rooms, ...dungeon.corridors]
    rects.forEach((rect, c) => {
        cellBox.set(
            [
                tileToWorldX(dungeon, rect.x0),
                0,
                tileToWorldZ(dungeon, rect.z0),
                tileToWorldX(dungeon, rect.x1),
                WALL_HEIGHT_M,
                tileToWorldZ(dungeon, rect.z1),
            ],
            c * 6,
        )
    })

    const portals = corridors * 2
    const portalCells = new Int32Array(portals * 2)
    const portalCorners = new Float32Array(portals * 12)
    const perCell: number[][] = rects.map(() => [])
    dungeon.corridors.forEach((corridor, k) => {
        for (let end = 0; end < 2; end++) {
            const p = k * 2 + end
            const room = end === 0 ? corridor.a : corridor.b
            portalCells[p * 2] = rooms + k
            portalCells[p * 2 + 1] = room
            perCell[rooms + k]?.push(p)
            perCell[room]?.push(p)
            // The doorway is the corridor's cross-section where it meets the room: one tile wide, wall high.
            const x0 = tileToWorldX(dungeon, end === 0 || !corridor.alongX ? corridor.x0 : corridor.x1)
            const z0 = tileToWorldZ(dungeon, end === 0 || corridor.alongX ? corridor.z0 : corridor.z1)
            const x1 = corridor.alongX ? x0 : tileToWorldX(dungeon, corridor.x1)
            const z1 = corridor.alongX ? tileToWorldZ(dungeon, corridor.z1) : z0
            portalCorners.set([x0, 0, z0, x0, WALL_HEIGHT_M, z0, x1, WALL_HEIGHT_M, z1, x1, 0, z1], p * 12)
        }
    })
    const cellPortalStart = new Uint32Array(cells + 1)
    const cellPortals = new Uint32Array(portals * 2)
    perCell.forEach((list, c) => {
        const start = cellPortalStart[c] ?? 0
        cellPortals.set(list, start)
        cellPortalStart[c + 1] = start + list.length
    })
    return {
        cells,
        rooms,
        cellBox,
        portals,
        portalCells,
        portalCorners,
        cellPortalStart,
        cellPortals,
        open: new Uint8Array(portals).fill(1),
    }
}

/** Which cell a point on the floor is in, or -1 for solid rock. */
export function cellAtTile(dungeon: Dungeon, tileX: number, tileZ: number): number {
    if (tileX < 0 || tileZ < 0 || tileX >= dungeon.width || tileZ >= dungeon.height) {
        return -1
    }
    if (dungeon.tiles[tileZ * dungeon.width + tileX] === SOLID) {
        return -1
    }
    const inside = (rect: { x0: number; z0: number; x1: number; z1: number }): boolean =>
        tileX >= rect.x0 && tileX < rect.x1 && tileZ >= rect.z0 && tileZ < rect.z1
    const room = dungeon.rooms.findIndex(inside)
    return room === -1 ? dungeon.rooms.length + dungeon.corridors.findIndex(inside) : room
}
