/**
 * Drainage: where rain goes on a grid of heights, and how much of it passes through each cell. E6.11 Downhill is
 * the exhibit that teaches it, and E6.12 Switchbacks prices a road by the rivers it finds.
 *
 * Let it rain evenly: one unit of water on every cell of land. Each cell hands all the water it has to one
 * neighbor, the lowest of the eight round it. Count what arrives. A cell that a hundred others drain through is
 * a river, and nobody drew it.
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
 */
import { MinHeap } from './heap.ts'
import { fractalNoise2 } from './noise.ts'

/** Cells along one side of the grid, and the meters between them: E6.2's. */
export const ISLAND_SIDE = 129
export const ISLAND_CELLS = ISLAND_SIDE * ISLAND_SIDE
/** A receiver of -1: the cell hands its water to nobody. */
export const NO_RECEIVER = -1

const NEIGHBOR_X = [1, -1, 0, 0, 1, 1, -1, -1] as const
const NEIGHBOR_Z = [0, 0, 1, -1, 1, -1, 1, -1] as const
/** How far it is to each neighbor: the four beside, then the four diagonal. */
const NEIGHBOR_M = [1, 1, 1, 1, Math.SQRT2, Math.SQRT2, Math.SQRT2, Math.SQRT2] as const

/** E6.2's terrain at its defaults: six octaves, the first 64 m wide and 9 m tall, each next half of both. */
export function fillIslandHeights(seed: number, out: Float32Array): void {
    for (let z = 0; z < ISLAND_SIDE; z++) {
        for (let x = 0; x < ISLAND_SIDE; x++) {
            out[z * ISLAND_SIDE + x] = 9 * fractalNoise2(seed, x / 64, z / 64, 6, 0.5)
        }
    }
}

/** Everything the technique works out about one island. Made once and filled again for each. */
export interface Drainage {
    /** The ground after step 0: the same as the heights, but for hollows, which are level with their brim. */
    readonly filled: Float32Array
    /** Step 1: the cell each cell hands its water to, or NO_RECEIVER. */
    readonly receiver: Int32Array
    /** Step 2: how many cells of land drain through each cell, itself included. 0 for the sea. */
    readonly count: Int32Array
    /** 1 where a cell's water ends in the sea or at the grid's edge. */
    readonly reaches: Uint8Array
    /** The cells in the order step 2 visits them: every cell before its receiver. */
    readonly order: Int32Array
    land: number
    /** Land whose water reaches the sea: the headline. */
    draining: number
    /** Cells raised by the flood: the lakes. */
    raised: number
}

export function createDrainage(): Drainage {
    return {
        filled: new Float32Array(ISLAND_CELLS),
        receiver: new Int32Array(ISLAND_CELLS),
        count: new Int32Array(ISLAND_CELLS),
        reaches: new Uint8Array(ISLAND_CELLS),
        order: new Int32Array(ISLAND_CELLS),
        land: 0,
        draining: 0,
        raised: 0,
    }
}

const heap = new MinHeap(ISLAND_CELLS)
const reached = new Uint8Array(ISLAND_CELLS)
const cameFrom = new Int32Array(ISLAND_CELLS)

/** Where water leaves the map: the sea, and the grid's own edge, beyond which nothing is known. */
function isOutlet(heights: Float32Array, seaLevelM: number, cell: number): boolean {
    const x = cell % ISLAND_SIDE
    const z = Math.floor(cell / ISLAND_SIDE)
    return (heights[cell] ?? 0) < seaLevelM || x === 0 || z === 0 || x === ISLAND_SIDE - 1 || z === ISLAND_SIDE - 1
}

/**
 * Step 0, the priority flood. Start from every outlet. Take the lowest cell reached so far, and reach each of its
 * neighbors from it: a neighbor at least as high keeps its height, and a lower one is in a hollow and is raised
 * to this cell's level. Because the lowest cell always goes first, the first time a cell is reached is by the
 * lowest way in, which is the way its water gets out. `cameFrom` remembers it. Writes the cells into `order` as
 * they are taken out, lowest first, and returns how many were raised.
 */
function fillHollows(heights: Float32Array, seaLevelM: number, out: Drainage): number {
    heap.clear()
    reached.fill(0)
    for (let cell = 0; cell < ISLAND_CELLS; cell++) {
        out.filled[cell] = heights[cell] ?? 0
        cameFrom[cell] = NO_RECEIVER
        if (isOutlet(heights, seaLevelM, cell)) {
            reached[cell] = 1
            heap.push(cell, heights[cell] ?? 0)
        }
    }
    let raised = 0
    let taken = 0
    while (heap.size > 0) {
        const cell = heap.pop()
        out.order[taken++] = cell
        const level = out.filled[cell] ?? 0
        const x = cell % ISLAND_SIDE
        const z = Math.floor(cell / ISLAND_SIDE)
        for (let n = 0; n < 8; n++) {
            const nx = x + (NEIGHBOR_X[n] ?? 0)
            const nz = z + (NEIGHBOR_Z[n] ?? 0)
            const neighbor = nz * ISLAND_SIDE + nx
            if (nx < 0 || nz < 0 || nx >= ISLAND_SIDE || nz >= ISLAND_SIDE || reached[neighbor] === 1) {
                continue
            }
            reached[neighbor] = 1
            cameFrom[neighbor] = cell
            if ((heights[neighbor] ?? 0) < level) {
                out.filled[neighbor] = level
                raised += 1
            }
            heap.push(neighbor, out.filled[neighbor] ?? 0)
        }
    }
    return raised
}

/** The neighbor a cell's water runs to: the one down the steepest slope, or NO_RECEIVER if no neighbor is lower. */
function steepestDescent(ground: Float32Array, cell: number): number {
    const x = cell % ISLAND_SIDE
    const z = Math.floor(cell / ISLAND_SIDE)
    let best = NO_RECEIVER
    let bestSlope = 0
    for (let n = 0; n < 8; n++) {
        const nx = x + (NEIGHBOR_X[n] ?? 0)
        const nz = z + (NEIGHBOR_Z[n] ?? 0)
        if (nx < 0 || nz < 0 || nx >= ISLAND_SIDE || nz >= ISLAND_SIDE) {
            continue
        }
        const slope = ((ground[cell] ?? 0) - (ground[nz * ISLAND_SIDE + nx] ?? 0)) / (NEIGHBOR_M[n] ?? 1)
        if (slope > bestSlope) {
            bestSlope = slope
            best = nz * ISLAND_SIDE + nx
        }
    }
    return best
}

/**
 * The whole technique. `fill` is the break-it switch: off, step 0 is skipped, and every hollow keeps the water
 * that reaches it.
 */
export function drain(heights: Float32Array, seaLevelM: number, fill: boolean, out: Drainage): Drainage {
    // Step 0, or not.
    if (fill) {
        out.raised = fillHollows(heights, seaLevelM, out)
        // The flood took cells lowest first; step 2 wants them highest first.
        out.order.reverse()
    } else {
        out.filled.set(heights)
        out.raised = 0
        for (let cell = 0; cell < ISLAND_CELLS; cell++) {
            out.order[cell] = cell
        }
        out.order.sort((a, b) => (heights[b] ?? 0) - (heights[a] ?? 0))
    }

    // Step 1. Downhill where there is a downhill; across a filled hollow, the way the flood came in.
    for (let cell = 0; cell < ISLAND_CELLS; cell++) {
        if (isOutlet(heights, seaLevelM, cell)) {
            out.receiver[cell] = NO_RECEIVER
            continue
        }
        const down = steepestDescent(out.filled, cell)
        out.receiver[cell] = down === NO_RECEIVER && fill ? (cameFrom[cell] ?? NO_RECEIVER) : down
    }

    // Step 2. One unit of rain on every cell of land, passed down, highest cell first.
    out.land = 0
    for (let cell = 0; cell < ISLAND_CELLS; cell++) {
        out.count[cell] = (heights[cell] ?? 0) < seaLevelM ? 0 : 1
        out.land += out.count[cell] ?? 0
    }
    for (let n = 0; n < ISLAND_CELLS; n++) {
        const cell = out.order[n] ?? 0
        const to = out.receiver[cell] ?? NO_RECEIVER
        if (to !== NO_RECEIVER && (heights[to] ?? 0) >= seaLevelM) {
            out.count[to] = (out.count[to] ?? 0) + (out.count[cell] ?? 0)
        }
    }

    // Which water arrives: the same walk the other way, lowest first, each cell asking its receiver.
    out.draining = 0
    for (let n = ISLAND_CELLS - 1; n >= 0; n--) {
        const cell = out.order[n] ?? 0
        const to = out.receiver[cell] ?? NO_RECEIVER
        out.reaches[cell] = to === NO_RECEIVER ? (isOutlet(heights, seaLevelM, cell) ? 1 : 0) : (out.reaches[to] ?? 0)
        out.draining += (heights[cell] ?? 0) >= seaLevelM && out.reaches[cell] === 1 ? 1 : 0
    }
    return out
}

/** Cells that carry at least `riverAt` cells' rain: the rivers. */
export function countRiverCells(drainage: Drainage, riverAt: number): number {
    let rivers = 0
    for (let cell = 0; cell < ISLAND_CELLS; cell++) {
        rivers += (drainage.count[cell] ?? 0) >= riverAt ? 1 : 0
    }
    return rivers
}

/**
 * A drop's path from a cell to wherever its water ends, into `out`. Returns its length. A path cannot loop:
 * every step is to lower ground, or one step nearer the way a hollow drains.
 */
export function pathFrom(drainage: Drainage, cell: number, out: Int32Array): number {
    let length = 0
    for (let at = cell; at !== NO_RECEIVER && length < out.length; at = drainage.receiver[at] ?? NO_RECEIVER) {
        out[length++] = at
    }
    return length
}

/**
 * Everything upstream of a cell: its catchment, marked 1 in `out`. One walk through the cells lowest first, each
 * asking whether its receiver is in. Returns how many cells are.
 */
export function catchmentOf(drainage: Drainage, cell: number, out: Uint8Array): number {
    out.fill(0)
    out[cell] = 1
    let size = 0
    for (let n = ISLAND_CELLS - 1; n >= 0; n--) {
        const at = drainage.order[n] ?? 0
        const to = drainage.receiver[at] ?? NO_RECEIVER
        if (to !== NO_RECEIVER && out[to] === 1) {
            out[at] = 1
        }
        size += out[at] ?? 0
    }
    return size
}
