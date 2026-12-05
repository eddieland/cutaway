/**
 * E6.11 Downhill: a river is counted, not drawn.
 *
 * Take E6.2's terrain, a grid of heights, and let it rain evenly: one unit of water on every cell of land. Each
 * cell hands all the water it has to one neighbor, the lowest of the eight round it. Count what arrives. A cell
 * that a hundred others drain through is a river, and nobody drew it.
 *
 *   1. Give every cell a receiver: the neighbor its water goes to.
 *   2. Visit the cells once, highest first, each adding its count to its receiver's.
 *
 * Done on raw noise this fails in a way worth seeing. Noise is full of hollows, cells lower than everything
 * round them, and water that reaches one has nowhere to go: the river stops dead in a dip. Real hollows fill up
 * and spill. So before step 1 the hollows are filled to the brim:
 *
 *   0. Flood the land from the coast inward, always from the lowest ground reached so far. A cell reached from
 *      lower ground keeps its height. A cell reached from ground above itself is in a hollow: raise it to the
 *      level the water came from, which is the hollow's brim.
 *
 * That is called a priority flood, and it gives step 1 something for nothing: the cell a hollow's floor was
 * reached from is the way out, so even a flat lake knows which way it drains.
 *
 * Heights live in flat arrays, one number a cell, row by row, as E6.2's do.
 *
 * The code is in `core` (drainage.ts), since E6.12 Switchbacks builds its roads on the same island and prices them
 * by these rivers. Read it there: it is the three steps above, in that order.
 */
export {
    ISLAND_CELLS as CELLS,
    ISLAND_SIDE as SIDE,
    NO_RECEIVER as NONE,
    catchmentOf,
    countRiverCells,
    createDrainage,
    drain,
    fillIslandHeights as fillHeights,
    pathFrom,
} from '@cutaway/core'
export type { Drainage } from '@cutaway/core'

/** The slider's steps for how much rain makes a river, in cells upstream. */
export const RIVER_STEPS = [25, 50, 100, 200, 400] as const
export const DEFAULT_RIVER = 100
export const DEFAULT_SEA_M = -1
