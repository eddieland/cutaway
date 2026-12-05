import { PALETTE, WALL_HEIGHT_M, tileToWorldX, tileToWorldZ } from '@cutaway/core'
import type { Dungeon } from '@cutaway/core'
import type { DebugDraw } from '@cutaway/gfx'

import { doorTile, roomTile } from './explorer.ts'
import { PAIR_HEX, tileX, tileZ } from './scene.ts'
import type { Level } from './technique.ts'

const GRAPH_Y = WALL_HEIGHT_M + 0.6

function roomX(dungeon: Dungeon, room: number): number {
    const rect = dungeon.rooms[room]
    return rect === undefined ? 0 : tileToWorldX(dungeon, (rect.x0 + rect.x1) / 2)
}

function roomZ(dungeon: Dungeon, room: number): number {
    const rect = dungeon.rooms[room]
    return rect === undefined ? 0 : tileToWorldZ(dungeon, (rect.z0 + rect.z1) / 2)
}

/**
 * The level as its graph, drawn above the walls. A room is a point: one ring for the entrance's band, and one
 * more for every locked door that stands before it, in the color of the last of those doors. A room nobody can
 * ever stand in gets a red cross. A corridor is a line, a locked one is cut by its door's mark, and a dashed line
 * runs from each key to its door.
 */
export function drawLevelGraph(
    draw: DebugDraw,
    dungeon: Dungeon,
    level: Level,
    bands: Int32Array,
    reachable: Uint8Array,
): void {
    for (const [index, corridor] of dungeon.corridors.entries()) {
        const lock = level.lockCorridor.indexOf(index)
        const hex = lock === -1 ? PALETTE.ink.hex : (PAIR_HEX[lock] ?? PALETTE.ink.hex)
        const ax = roomX(dungeon, corridor.a)
        const az = roomZ(dungeon, corridor.a)
        const bx = roomX(dungeon, corridor.b)
        const bz = roomZ(dungeon, corridor.b)
        draw.line(ax, GRAPH_Y, az, bx, GRAPH_Y, bz, hex)
        if (lock !== -1) {
            const tile = doorTile(dungeon, index)
            draw.box(
                tileX(dungeon, tile) - 0.9,
                GRAPH_Y - 0.9,
                tileZ(dungeon, tile) - 0.9,
                tileX(dungeon, tile) + 0.9,
                GRAPH_Y + 0.9,
                tileZ(dungeon, tile) + 0.9,
                hex,
            )
            draw.label(`lock ${lock + 1}`, tileX(dungeon, tile), GRAPH_Y + 1.6, tileZ(dungeon, tile), hex)
        }
    }
    for (let room = 0; room < dungeon.rooms.length; room++) {
        const x = roomX(dungeon, room)
        const z = roomZ(dungeon, room)
        if (reachable[room] === 0) {
            const hex = PALETTE.regionSealed.hex
            draw.line(x - 1.2, GRAPH_Y, z - 1.2, x + 1.2, GRAPH_Y, z + 1.2, hex)
            draw.line(x - 1.2, GRAPH_Y, z + 1.2, x + 1.2, GRAPH_Y, z - 1.2, hex)
            continue
        }
        const band = bands[room] ?? 0
        const hex = band === 0 ? PALETTE.ink.hex : (PAIR_HEX[band - 1] ?? PALETTE.ink.hex)
        for (let ring = 0; ring <= band; ring++) {
            draw.circle(x, GRAPH_Y, z, 0.8 + ring * 0.55, 1, 0, 0, 0, 0, 1, hex)
        }
    }
    for (let k = 0; k < level.lockCount; k++) {
        const key = roomTile(dungeon, level.keyRoom[k] ?? 0, k)
        const door = doorTile(dungeon, level.lockCorridor[k] ?? 0)
        const hex = PAIR_HEX[k] ?? PALETTE.ink.hex
        draw.line(
            tileX(dungeon, key),
            GRAPH_Y,
            tileZ(dungeon, key),
            tileX(dungeon, door),
            GRAPH_Y,
            tileZ(dungeon, door),
            hex,
            true,
        )
        draw.label(`key ${k + 1}`, tileX(dungeon, key), GRAPH_Y + 1.6, tileZ(dungeon, key), hex)
    }
}
