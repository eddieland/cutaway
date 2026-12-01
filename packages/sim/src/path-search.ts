/**
 * The other way to find a path: search for it, for one agent, from where it stands. This is A*: spread out
 * from the start, nearest-looking cells first, until the goal turns up. It is a fine algorithm, and what a
 * flow field replaces when there are many agents and one goal, because every agent pays for its own search.
 *
 * Here it is the comparison: E21's break-it switch runs one of these per agent per tick and counts the cells.
 */
import type { SimGrid } from './grid.ts'

const STRAIGHT = 10
const DIAGONAL = 14
const NEIGHBOUR_X = [1, -1, 0, 0, 1, 1, -1, -1] as const
const NEIGHBOUR_Y = [0, 0, 1, -1, 1, -1, 1, -1] as const

export class PathSearch {
    /** Cells taken off the frontier by the last `firstStep`: the work it did. */
    visited = 0
    /** The first step of the last path found, as -1, 0 or 1 along each axis. */
    stepX = 0
    stepY = 0

    readonly #grid: SimGrid
    /** Cost from the start, and the search that wrote it: a stamp saves clearing the arrays between searches. */
    readonly #cost: Int32Array
    readonly #stamp: Uint32Array
    readonly #closed: Uint32Array
    /** For each cell, which first step out of the start led to it, as a neighbour number. */
    readonly #first: Int8Array
    /** A binary heap of cells, ordered by cost so far plus the estimate of what is left. */
    readonly #heap: Int32Array
    readonly #priority: Int32Array
    #heapSize = 0
    #search = 0

    constructor(grid: SimGrid) {
        const cells = grid.width * grid.height
        this.#grid = grid
        this.#cost = new Int32Array(cells)
        this.#stamp = new Uint32Array(cells)
        this.#closed = new Uint32Array(cells)
        this.#first = new Int8Array(cells)
        // A cell can be pushed once per neighbour that improves it.
        this.#heap = new Int32Array(cells * 8)
        this.#priority = new Int32Array(cells * 8)
    }

    #push(cell: number, priority: number): void {
        const heap = this.#heap
        const prio = this.#priority
        let at = this.#heapSize++
        while (at > 0) {
            const parent = (at - 1) >> 1
            if ((prio[parent] ?? 0) <= priority) {
                break
            }
            heap[at] = heap[parent] ?? 0
            prio[at] = prio[parent] ?? 0
            at = parent
        }
        heap[at] = cell
        prio[at] = priority
    }

    #pop(): number {
        const heap = this.#heap
        const prio = this.#priority
        const top = heap[0] ?? 0
        const size = --this.#heapSize
        const cell = heap[size] ?? 0
        const priority = prio[size] ?? 0
        let at = 0
        for (;;) {
            let child = at * 2 + 1
            if (child >= size) {
                break
            }
            if (child + 1 < size && (prio[child + 1] ?? 0) < (prio[child] ?? 0)) {
                child += 1
            }
            if ((prio[child] ?? 0) >= priority) {
                break
            }
            heap[at] = heap[child] ?? 0
            prio[at] = prio[child] ?? 0
            at = child
        }
        heap[at] = cell
        prio[at] = priority
        return top
    }

    /**
     * Search from (sx, sy) to (gx, gy) and leave the path's first step in `stepX`, `stepY`. Returns false,
     * with a zero step, when there is no way through.
     */
    firstStep(sx: number, sy: number, gx: number, gy: number): boolean {
        const { width, height, walls } = this.#grid
        const cost = this.#cost
        const stamp = this.#stamp
        const closed = this.#closed
        const first = this.#first
        const search = ++this.#search
        this.#heapSize = 0
        this.visited = 0
        this.stepX = 0
        this.stepY = 0
        const start = sy * width + sx
        const goal = gy * width + gx
        if (start === goal) {
            return true
        }
        cost[start] = 0
        stamp[start] = search
        first[start] = -1
        this.#push(start, 0)
        while (this.#heapSize > 0) {
            const cell = this.#pop()
            if (closed[cell] === search) {
                continue
            }
            closed[cell] = search
            this.visited += 1
            if (cell === goal) {
                const n = first[cell] ?? 0
                this.stepX = NEIGHBOUR_X[n] ?? 0
                this.stepY = NEIGHBOUR_Y[n] ?? 0
                return true
            }
            const cx = cell % width
            const cy = (cell - cx) / width
            const soFar = cost[cell] ?? 0
            for (let n = 0; n < 8; n++) {
                const nx = cx + (NEIGHBOUR_X[n] ?? 0)
                const ny = cy + (NEIGHBOUR_Y[n] ?? 0)
                if (nx < 0 || ny < 0 || nx >= width || ny >= height) {
                    continue
                }
                const next = ny * width + nx
                if (walls[next] === 1 || closed[next] === search) {
                    continue
                }
                // No cutting corners, as in the flow field.
                if (n >= 4 && (walls[cy * width + nx] === 1 || walls[ny * width + cx] === 1)) {
                    continue
                }
                const reached = soFar + (n < 4 ? STRAIGHT : DIAGONAL)
                if (stamp[next] === search && (cost[next] ?? 0) <= reached) {
                    continue
                }
                cost[next] = reached
                stamp[next] = search
                first[next] = cell === start ? n : (first[cell] ?? 0)
                // The estimate of what is left: straight-line steps as if there were no walls.
                const ex = Math.abs(gx - nx)
                const ey = Math.abs(gy - ny)
                const estimate = STRAIGHT * Math.max(ex, ey) + (DIAGONAL - STRAIGHT) * Math.min(ex, ey)
                this.#push(next, reached + estimate)
            }
        }
        return false
    }
}
