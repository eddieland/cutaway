/**
 * E6.12 Switchbacks: a road is the cheapest path, not the shortest.
 *
 * Stand on E6.11's island and ask for a road from one village to another. The shortest is a straight line, over
 * whatever is in the way. Nobody builds that. A road is built where it is cheap to build and to travel, so give
 * every step from one cell to the next a price, and look for the path whose prices add up to the least:
 *
 *   price of a step = its length x (1 + slope price x (grade / 10%) squared)
 *                     + a toll, if the step lands in a river or a lake
 *                     all of it times a discount, if the step runs along road that is already built
 *
 * The grade is the rise over the run: 10% climbs one meter in ten. Squared, so that twice as steep is four times
 * as dear, and a road would sooner go three times as far round than straight up. That one line is why roads wind
 * up valleys and zigzag on hillsides. The toll is why a road follows a river and crosses it once. The discount
 * is why roads join: once a road exists, going along it beats building beside it.
 *
 * The search is the one E4.2's break-it switch runs, with prices that vary. Keep a heap of cells reached so far,
 * each with the cost of the cheapest way found to it. Take the cheapest out; that cost is now final, because
 * every other way to it would have to pass through something dearer. Offer each neighbor the way through this
 * cell. Stop when the cell taken out is the goal. Drawn as it runs, the cost spreads from the start like a
 * ripple, fast along valleys and roads and slowly up hills: E4.2's ripple with hills in it.
 */
import { MinHeap } from '@cutaway/core'

/** The grade a step's price is measured against: 10%, a hill a loaded cart can climb. */
export const GRADE_UNIT = 0.1
/** A step steeper than this is a cliff, and pays `CLIFF_TOLL_M` on top: more than any road on the island costs. */
export const CLIFF_GRADE = 0.5
export const CLIFF_TOLL_M = 100_000

/** What stands on a cell. */
export const LAND = 0
/** A river or a lake: a road may cross, and pays the toll. */
export const WET = 1
/** No road goes here. */
export const SEA = 2

export interface RoadPrices {
    /** How much a 10% grade adds to a step, as a share of its length. 0 makes slope free: the break-it switch. */
    slope: number
    /** What it costs to step into a river or a lake, in meters of level road. */
    tollM: number
    /** What a step along built road costs, as a share of its full price. 1 is no discount. */
    roadShare: number
}

const NEIGHBOR_X = [1, -1, 0, 0, 1, 1, -1, -1] as const
const NEIGHBOR_Z = [0, 0, 1, -1, 1, -1, 1, -1] as const
const NEIGHBOR_M = [1, 1, 1, 1, Math.SQRT2, Math.SQRT2, Math.SQRT2, Math.SQRT2] as const

/** The rise over the run of one step. */
export function gradeOf(ground: Float32Array, from: number, to: number, runM: number): number {
    return Math.abs((ground[to] ?? 0) - (ground[from] ?? 0)) / runM
}

/** The price of one step, in meters of level road: the formula at the top of the file. */
export function stepPrice(
    ground: Float32Array,
    kinds: Uint8Array,
    roads: Uint8Array,
    prices: RoadPrices,
    from: number,
    to: number,
    runM: number,
): number {
    const grade = gradeOf(ground, from, to, runM)
    let price = runM * (1 + prices.slope * (grade / GRADE_UNIT) ** 2)
    if (prices.slope > 0 && grade > CLIFF_GRADE) {
        price += CLIFF_TOLL_M
    }
    if (kinds[to] === WET) {
        price += prices.tollM
    }
    // Road is road between two cells that both have it.
    return roads[from] === 1 && roads[to] === 1 ? price * prices.roadShare : price
}

/**
 * One search, from a start to a goal, that can be run a few cells at a time so that the ripple can be watched.
 * Made once for a grid `side` cells square; nothing is allocated by a search.
 */
export class RoadSearch {
    readonly side: number
    /** The cheapest cost found so far to each cell, or Infinity for a cell not reached. */
    readonly cost: Float32Array
    /** The cell each cell was reached from, on the cheapest way found so far. */
    readonly cameFrom: Int32Array
    /** Cells whose cost is final: taken out of the heap. The work done. */
    searched = 0
    /** True once the goal has been taken out. */
    found = false
    /** True while there is a search to run. */
    running = false

    readonly #final: Uint8Array
    readonly #heap: MinHeap
    #goal = -1

    constructor(side: number) {
        this.side = side
        this.cost = new Float32Array(side * side)
        this.cameFrom = new Int32Array(side * side)
        this.#final = new Uint8Array(side * side)
        // A cell goes into the heap once for each neighbor that offers it a cheaper way.
        this.#heap = new MinHeap(side * side * 8)
    }

    begin(start: number, goal: number): void {
        this.cost.fill(Infinity)
        this.cameFrom.fill(-1)
        this.#final.fill(0)
        this.#heap.clear()
        this.#goal = goal
        this.searched = 0
        this.found = false
        this.running = true
        this.cost[start] = 0
        this.#heap.push(start, 0)
    }

    /**
     * Take up to `budget` cells out of the heap, cheapest first. Returns true while the search is still running:
     * the goal not yet reached, and cells still waiting.
     */
    step(ground: Float32Array, kinds: Uint8Array, roads: Uint8Array, prices: RoadPrices, budget: number): boolean {
        const { side, cost, cameFrom } = this
        for (let taken = 0; taken < budget && this.running;) {
            if (this.#heap.size === 0) {
                // Everything that can be reached has been, and the goal was not among it.
                this.running = false
                break
            }
            const cell = this.#heap.pop()
            if (this.#final[cell] === 1) {
                // An older, dearer offer for a cell already settled.
                continue
            }
            this.#final[cell] = 1
            this.searched += 1
            taken += 1
            if (cell === this.#goal) {
                this.found = true
                this.running = false
                break
            }
            const x = cell % side
            const z = Math.floor(cell / side)
            const soFar = cost[cell] ?? 0
            for (let n = 0; n < 8; n++) {
                const nx = x + (NEIGHBOR_X[n] ?? 0)
                const nz = z + (NEIGHBOR_Z[n] ?? 0)
                const next = nz * side + nx
                if (nx < 0 || nz < 0 || nx >= side || nz >= side || kinds[next] === SEA || this.#final[next] === 1) {
                    continue
                }
                const offer = soFar + stepPrice(ground, kinds, roads, prices, cell, next, NEIGHBOR_M[n] ?? 1)
                if (offer < (cost[next] ?? Infinity)) {
                    cost[next] = offer
                    cameFrom[next] = cell
                    this.#heap.push(next, offer)
                }
            }
        }
        return this.running
    }

    /** The path found, from the start to the goal, into `out`. Returns its length in cells, or 0 if none was. */
    path(out: Int32Array): number {
        if (!this.found) {
            return 0
        }
        let length = 0
        for (let cell = this.#goal; cell !== -1; cell = this.cameFrom[cell] ?? -1) {
            out[length++] = cell
        }
        out.subarray(0, length).reverse()
        return length
    }
}

/**
 * Wear the ground smooth for road building: each cell becomes the mean of the cells within `reach` of it. A
 * road is graded: its builders cut through a bump a meter wide and fill a dip, and it is the hill they cannot
 * do that to which decides where the road goes.
 */
export function gradeGround(heights: Float32Array, side: number, reach: number, out: Float32Array): void {
    for (let z = 0; z < side; z++) {
        for (let x = 0; x < side; x++) {
            out[z * side + x] = meanAround(heights, side, reach, x, z)
        }
    }
}

function meanAround(heights: Float32Array, side: number, reach: number, x: number, z: number): number {
    let sum = 0
    let count = 0
    for (let nz = Math.max(0, z - reach); nz <= Math.min(side - 1, z + reach); nz++) {
        for (let nx = Math.max(0, x - reach); nx <= Math.min(side - 1, x + reach); nx++) {
            sum += heights[nz * side + nx] ?? 0
            count += 1
        }
    }
    return sum / count
}
