import { PALETTE, lodRampHex } from '@cutaway/core'
import type { DebugDraw } from '@cutaway/gfx'

import type { TileSelector, TileTree } from './technique.ts'

/** "0.0 px" to "9.9 px" and one for anything more, made once so labelling a tile allocates nothing. */
const PX_TEXT = Array.from({ length: 100 }, (_, tenths) => `${(tenths / 10).toFixed(1)} px`)
const MANY_PX = '10+ px'
const RING_SEGMENTS = 96

function square(
    draw: DebugDraw,
    y: number,
    x0: number,
    z0: number,
    x1: number,
    z1: number,
    hex: number,
    dashed: boolean,
) {
    draw.line(x0, y, z0, x1, y, z0, hex, dashed)
    draw.line(x1, y, z0, x1, y, z1, hex, dashed)
    draw.line(x1, y, z1, x0, y, z1, hex, dashed)
    draw.line(x0, y, z1, x0, y, z0, hex, dashed)
}

/**
 * The tree, as the walk left it. Every tile that is drawn is outlined in the heat-ramp colour of its level and
 * labelled with its error in pixels from the camera; every tile that was split instead is a dashed yellow
 * outline. Each level floats `stackM` above the one below, so a split tile hovers over the four that replaced
 * it and the whole thing reads as a tree. Tiles nearer than `labelWithinM` are labelled, at most `maxLabels`.
 */
export function drawTileTree(
    draw: DebugDraw,
    tree: TileTree,
    selector: TileSelector,
    stackM: number,
    focusX: number,
    focusZ: number,
    labelWithinM: number,
    maxLabels: number,
): void {
    let labels = 0
    for (let i = 0; i < selector.count; i++) {
        const level = selector.level[i] ?? 0
        const size = tree.tileSizeM[level] ?? 0
        const x0 = (selector.tx[i] ?? 0) * size
        const z0 = (selector.tz[i] ?? 0) * size
        const y = 1 + level * stackM
        // A hair inside its own edge, so neighbours of different levels do not draw over each other.
        const inset = size * 0.012
        const hex = lodRampHex(level)
        square(draw, y, x0 + inset, z0 + inset, x0 + size - inset, z0 + size - inset, hex, false)
        const centreX = x0 + size / 2
        const centreZ = z0 + size / 2
        if (level > 0 && labels < maxLabels && Math.hypot(centreX - focusX, centreZ - focusZ) < labelWithinM) {
            const tenths = Math.round((selector.px[i] ?? 0) * 10)
            draw.label(PX_TEXT[tenths] ?? MANY_PX, centreX, y, centreZ, hex)
            labels += 1
        }
    }
    for (let i = 0; i < selector.splitCount; i++) {
        const level = selector.splitLevel[i] ?? 0
        const size = tree.tileSizeM[level] ?? 0
        const x0 = (selector.splitTx[i] ?? 0) * size
        const z0 = (selector.splitTz[i] ?? 0) * size
        square(draw, 1 + level * stackM, x0, z0, x0 + size, z0 + size, PALETTE.nodeSplit.hex, true)
    }
}

/** The traveller, the way it faces, and the circle beyond which nothing is drawn. */
export function drawTraveller(
    draw: DebugDraw,
    x: number,
    y: number,
    z: number,
    faceX: number,
    faceZ: number,
    viewDistanceM: number,
): void {
    const hex = PALETTE.frustum.hex
    const marker = Math.max(6, viewDistanceM * 0.012)
    draw.sphere(x, y, z, marker, hex)
    draw.line(x, 0, z, x, y, z, hex, true)
    draw.line(x, y, z, x + faceX * marker * 6, y, z + faceZ * marker * 6, hex)
    draw.label('you', x, y + marker * 1.6, z, hex)
    draw.circle(x, 1, z, viewDistanceM, 1, 0, 0, 0, 0, 1, hex, RING_SEGMENTS)
    draw.label('view distance', x, 1, z - viewDistanceM, hex)
}
