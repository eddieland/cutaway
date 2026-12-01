/**
 * E56 Tiles That Fit: wave function collapse.
 *
 * A town is not drawn here; its rules are. Each tile says what is on each of its four edges, and two tiles may stand
 * side by side only where their touching edges fit. The solver (packages/core/src/wfc.ts, the page to read next)
 * starts with every cell able to be anything and decides the town one cell at a time:
 *
 *   observe     the undecided cell with the fewest options left; choose one of them, weighted
 *   propagate   each neighbour keeps only the tiles that fit; what it loses, its neighbours check in turn
 *   contradict  a cell has no option left: undo back to the last decision and forbid what it chose
 *
 * The rules are a planner's, and they are what make the town look like one. Every house faces a road: a road's
 * side (its kerb) fits only a house's front or a riverbank. A house's back and sides fit other backs and sides, or
 * a park. Roads and rivers never end in a cell: whatever enters must leave. A park sits inside a block, never on a
 * street, and a river is lined by a street or a park.
 *
 * Those rules reach around corners, and that is what makes them fail. Two streets a cell apart need a house facing
 * both ways, and there is none. Propagation only looks one cell ahead, so it can let a choice through that dooms a
 * cell two or three steps away. Then the cell has no option: a contradiction.
 */
import { buildTileSet, rotateTile } from '@cutaway/core'
import type { TileSet, WfcTile } from '@cutaway/core'

/** What can be on a tile's edge. */
export const SOCKET = { road: 0, kerb: 1, front: 2, lot: 3, park: 4, water: 5, bank: 6 } as const

const { road, kerb, front, lot, park, water, bank } = SOCKET

/** Which edges fit which. Each pair works both ways; anything not listed does not fit. */
const FITS: readonly (readonly [number, number])[] = [
    [road, road],
    [water, water],
    // A street is lined with house fronts, or runs along a river.
    [kerb, front],
    [kerb, bank],
    // Inside a block: backs and sides of houses, and parks.
    [lot, lot],
    [lot, park],
    [park, park],
    // A river is lined by a street or a park, never by another river.
    [park, bank],
]

export function socketsFit(a: number, b: number): boolean {
    return FITS.some(([x, y]) => (x === a && y === b) || (x === b && y === a))
}

/** What a tile is, for drawing. Every turn of a tile has the same kind. */
export const KIND = { house: 0, corner: 1, park: 2, road: 3, river: 4, bridge: 5 } as const

/** Each base tile: its edges (north, east, south, west), how often it is wanted, its kind and its distinct turns. */
const BASE: readonly (readonly [WfcTile, kind: number, turns: number])[] = [
    [{ name: 'house', edges: [front, lot, lot, lot], weight: 4 }, KIND.house, 4],
    [{ name: 'corner house', edges: [front, front, lot, lot], weight: 1.5 }, KIND.corner, 4],
    [{ name: 'park', edges: [park, park, park, park], weight: 1 }, KIND.park, 1],
    [{ name: 'street', edges: [road, kerb, road, kerb], weight: 3 }, KIND.road, 2],
    [{ name: 'bend', edges: [road, road, kerb, kerb], weight: 1.2 }, KIND.road, 4],
    [{ name: 'junction', edges: [road, road, road, kerb], weight: 0.8 }, KIND.road, 4],
    [{ name: 'crossroads', edges: [road, road, road, road], weight: 0.4 }, KIND.road, 1],
    [{ name: 'river', edges: [water, bank, water, bank], weight: 0.6 }, KIND.river, 2],
    [{ name: 'river bend', edges: [water, water, bank, bank], weight: 0.3 }, KIND.river, 4],
    [{ name: 'bridge', edges: [road, water, road, water], weight: 0.5 }, KIND.bridge, 2],
]

export interface TownTiles {
    readonly set: TileSet
    /** Per tile: its kind, and how many quarter turns clockwise it is from its base. */
    readonly kind: Uint8Array
    readonly turns: Uint8Array
}

/** The town's tile set: every base tile in each of its distinct turns, 28 in all. */
export function townTiles(): TownTiles {
    const tiles: WfcTile[] = []
    const kinds: number[] = []
    const turnsOf: number[] = []
    for (const [tile, kind, turns] of BASE) {
        for (let turn = 0; turn < turns; turn++) {
            tiles.push(rotateTile(tile, turn))
            kinds.push(kind)
            turnsOf.push(turn)
        }
    }
    return { set: buildTileSet(tiles, socketsFit), kind: Uint8Array.from(kinds), turns: Uint8Array.from(turnsOf) }
}

/** The town is this many cells on a side, each this wide. */
export const TOWN_CELLS = 20
export const CELL_M = 4
/** Solve speed, in decisions a second, as slider steps. */
export const SPEED_STEPS = [2, 5, 10, 20, 40, 80, 160, 1000] as const
export const DEFAULT_SPEED = 20
