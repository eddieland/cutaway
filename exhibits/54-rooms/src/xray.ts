import { PALETTE, WALL_HEIGHT_M, tileToWorldX, tileToWorldZ } from '@cutaway/core'
import type { Dungeon, Rect } from '@cutaway/core'
import type { DebugDraw } from '@cutaway/gfx'

/** A rectangle of tiles as four lines at height `y`, shrunk by `inset` tiles on every side. */
function outline(
    draw: DebugDraw,
    d: Dungeon,
    rect: Rect,
    inset: number,
    y: number,
    hex: number,
    dashed: boolean,
): void {
    const x0 = tileToWorldX(d, rect.x0 + inset)
    const x1 = tileToWorldX(d, rect.x1 - inset)
    const z0 = tileToWorldZ(d, rect.z0 + inset)
    const z1 = tileToWorldZ(d, rect.z1 - inset)
    draw.line(x0, y, z0, x1, y, z0, hex, dashed)
    draw.line(x1, y, z0, x1, y, z1, hex, dashed)
    draw.line(x1, y, z1, x0, y, z1, hex, dashed)
    draw.line(x0, y, z1, x0, y, z0, hex, dashed)
}

/**
 * The tree of cuts as nested boxes: each node is drawn a little inside its parent, so the
 * nesting reads. Regions that were cut again are yellow and dashed, as every "split further"
 * node in the gallery is; the leaves are solid ink. `maxDepth` hides the deeper cuts while the
 * dungeon is still assembling.
 */
export function drawSplitTree(draw: DebugDraw, d: Dungeon, maxDepth: number): void {
    for (const node of d.nodes) {
        if (node.depth > maxDepth) {
            continue
        }
        const leaf = node.a === -1 || node.depth === Math.floor(maxDepth)
        const hex = leaf ? PALETTE.ink.hex : PALETTE.nodeSplit.hex
        outline(draw, d, node, 0.12 + node.depth * 0.14, 0.03, hex, !leaf)
    }
}

/**
 * The room graph, drawn above the walls: a ring on every room, a line along every corridor.
 * Spanning-tree corridors are solid; the extra loops are dashed.
 */
export function drawRoomGraph(draw: DebugDraw, d: Dungeon, reachable: Uint8Array): void {
    const y = WALL_HEIGHT_M + 0.35
    for (const corridor of d.corridors) {
        const a = d.rooms[corridor.a]
        const b = d.rooms[corridor.b]
        if (a === undefined || b === undefined) {
            continue
        }
        const ax = tileToWorldX(d, (a.x0 + a.x1) / 2)
        const az = tileToWorldZ(d, (a.z0 + a.z1) / 2)
        const bx = tileToWorldX(d, (b.x0 + b.x1) / 2)
        const bz = tileToWorldZ(d, (b.z0 + b.z1) / 2)
        // Through the corridor's two ends, so the line follows the route a player would walk.
        const along = corridor.alongX
        const cx0 = tileToWorldX(d, along ? corridor.x0 : corridor.x0 + 0.5)
        const cz0 = tileToWorldZ(d, along ? corridor.z0 + 0.5 : corridor.z0)
        const cx1 = tileToWorldX(d, along ? corridor.x1 : corridor.x0 + 0.5)
        const cz1 = tileToWorldZ(d, along ? corridor.z0 + 0.5 : corridor.z1)
        const hex = PALETTE.ink.hex
        const dashed = !corridor.tree
        draw.line(ax, y, az, cx0, y, cz0, hex, dashed)
        draw.line(cx0, y, cz0, cx1, y, cz1, hex, dashed)
        draw.line(cx1, y, cz1, bx, y, bz, hex, dashed)
    }
    d.rooms.forEach((room, r) => {
        const x = tileToWorldX(d, (room.x0 + room.x1) / 2)
        const z = tileToWorldZ(d, (room.z0 + room.z1) / 2)
        const reached = reachable[r] === 1
        draw.circle(
            x,
            y,
            z,
            0.45,
            1,
            0,
            0,
            0,
            0,
            1,
            reached ? PALETTE.regionReachable.hex : PALETTE.regionSealed.hex,
            12,
        )
    })
}

/** Green outline on every room the flood fill reached; red, dashed and labelled on every one it did not. */
export function drawReachability(draw: DebugDraw, d: Dungeon, reachable: Uint8Array, reachedToo: boolean): void {
    d.rooms.forEach((room, r) => {
        const reached = reachable[r] === 1
        if (reached && !reachedToo) {
            return
        }
        const hex = reached ? PALETTE.regionReachable.hex : PALETTE.regionSealed.hex
        outline(draw, d, room, -0.5, WALL_HEIGHT_M + 0.05, hex, !reached)
        if (!reached) {
            const x = tileToWorldX(d, (room.x0 + room.x1) / 2)
            const z = tileToWorldZ(d, (room.z0 + room.z1) / 2)
            draw.label('sealed', x, WALL_HEIGHT_M + 0.6, z, hex)
        }
    })
}
