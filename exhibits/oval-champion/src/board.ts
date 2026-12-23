import { LAND_H_M, LAND_W_M } from '@cutaway/sim'

/** Where a small copy of the land lies on the board: its center in meters, and its size next to the real one. */
export interface Tile {
    readonly x: number
    readonly z: number
    readonly scale: number
}

/**
 * The board everything lies on, seen from above: the practice road, as large as life and centered on the origin, and
 * the exam's wall of small ones beside it or below it.
 */
export interface Board {
    /** One practice road alone. */
    readonly alone: Tile
    /** Four, in the same place. */
    readonly quarters: readonly Tile[]
    readonly exam: readonly Tile[]
    readonly centerX: number
    readonly centerZ: number
    readonly widthM: number
    readonly heightM: number
}

const GAP_M = 4
/** Between practice and exam, with room for a label. */
const AISLE_M = 15
const COLUMNS = [2, 3, 4, 6] as const

/** Rows of tiles from a corner, left to right and top to bottom. */
function rows(count: number, columns: number, scale: number, left: number, top: number): Tile[] {
    return Array.from({ length: count }, (_, i) => ({
        x: left + (i % columns) * (LAND_W_M * scale + GAP_M) + (LAND_W_M * scale) / 2,
        z: top + Math.floor(i / columns) * (LAND_H_M * scale + GAP_M) + (LAND_H_M * scale) / 2,
        scale,
    }))
}

/**
 * The arrangement that shows the most in a space this many times wider than it is high: it tries each number of
 * columns and each size, beside and below, and keeps the one where both the practice road and the small ones are large.
 * `cornerTaken`: something hangs into the top right corner, so the wall goes below and the practice road to the left.
 */
export function layOutBoard(aspect: number, examRoads: number, cornerTaken: boolean): Board {
    let best: Board | null = null
    let bestWorth = 0
    for (const columns of COLUMNS) {
        const lines = Math.ceil(examRoads / columns)
        for (let scale = 0.24; scale < 0.75; scale += 0.02) {
            const wallW = columns * (LAND_W_M * scale + GAP_M) - GAP_M
            const wallH = lines * (LAND_H_M * scale + GAP_M) - GAP_M
            for (const beside of cornerTaken ? [false] : [true, false]) {
                const widthM = beside ? LAND_W_M + AISLE_M + wallW : Math.max(LAND_W_M, wallW)
                const heightM = beside ? Math.max(LAND_H_M, wallH) : LAND_H_M + AISLE_M + wallH
                /** Screen for each meter of board, in heights of the space. */
                const perM = Math.min(aspect / widthM, 1 / heightM)
                const worth = perM * perM * scale
                if (worth > bestWorth) {
                    bestWorth = worth
                    const left = beside ? LAND_W_M / 2 + AISLE_M : cornerTaken ? -LAND_W_M / 2 : -wallW / 2
                    const top = beside ? -wallH / 2 : LAND_H_M / 2 + AISLE_M
                    const quarter = (LAND_W_M - GAP_M) / 2 / LAND_W_M
                    best = {
                        alone: { x: 0, z: 0, scale: 1 },
                        quarters: rows(4, 2, quarter, -LAND_W_M / 2, -LAND_H_M * quarter - GAP_M / 2),
                        exam: rows(examRoads, columns, scale, left, top),
                        centerX: beside ? (AISLE_M + wallW) / 2 : cornerTaken ? (widthM - LAND_W_M) / 2 : 0,
                        centerZ: beside ? 0 : (AISLE_M + wallH) / 2,
                        widthM,
                        heightM,
                    }
                }
            }
        }
    }
    if (best === null) {
        throw new Error('There is no space for a board')
    }
    return best
}
