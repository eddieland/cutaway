/**
 * Flow-field pathfinding.
 *
 * A path search answers "how does this agent get to the goal?". A flow field answers "how does anyone get
 * to the goal, from anywhere?", once, and every agent then reads its answer from the cell it stands in.
 * The cost of the first grows with the number of agents. The cost of the second does not know agents exist.
 *
 * It is two passes over the map.
 *
 *   1. The distance field. Start at the goal with distance 0 and spread outwards like water: every open
 *      neighbour of a cell at distance d is at distance d + 1, unless it was reached sooner. Each cell is
 *      visited once. (A breadth-first flood fill; the wavefront is the ripple the exhibit draws.)
 *   2. The directions. Each cell points at whichever of its eight neighbours is nearest the goal. A
 *      diagonal is allowed only when both cells beside it are open, so nobody cuts a corner through a wall.
 *
 * The flood can be done a slice at a time (`step`), spread over several ticks. Until it finishes, agents go
 * on reading the field from before: stale for a moment, never half-written.
 */
import type { SimGrid } from './grid.ts'

/** The distance of a cell the flood never reached: a wall, or a pocket sealed off from the goal. */
export const UNREACHED = 0xffff

/** The eight neighbours, the four straight ones first. */
const NEIGHBOUR_X = [1, -1, 0, 0, 1, 1, -1, -1] as const
const NEIGHBOUR_Y = [0, 0, 1, -1, 1, -1, 1, -1] as const

export interface FlowField {
    /** Steps to the goal from each cell, or `UNREACHED`. */
    readonly dist: Uint16Array
    /** The step to take from each cell, as -1, 0 or 1 along each axis. Both zero at a goal or where unreached. */
    readonly dirX: Int8Array
    readonly dirY: Int8Array
}

function createField(cells: number): FlowField {
    return { dist: new Uint16Array(cells).fill(UNREACHED), dirX: new Int8Array(cells), dirY: new Int8Array(cells) }
}

export class FlowSolver {
    readonly grid: SimGrid
    /** The finished field. Agents read this one. */
    field: FlowField
    /** The field being built. The X-ray reads its distances to draw the wavefront. */
    pending: FlowField
    /** True from `begin` until the flood has covered the map. */
    solving = false
    /** The distance the wavefront has reached in the solve in progress. */
    frontDist = 0
    /** Cells the last finished solve visited, and how many solves have finished. */
    cellsLastSolve = 0
    solves = 0

    readonly #queue: Int32Array
    #head = 0
    #tail = 0
    #visited = 0

    constructor(grid: SimGrid) {
        const cells = grid.width * grid.height
        this.grid = grid
        this.field = createField(cells)
        this.pending = createField(cells)
        // Each cell enters the queue at most once, so the queue never needs to wrap.
        this.#queue = new Int32Array(cells)
    }

    /** Start a solve towards these goal cells. A solve already in progress is abandoned. */
    begin(goals: Iterable<number>): void {
        const { dist } = this.pending
        dist.fill(UNREACHED)
        this.#head = 0
        this.#tail = 0
        this.#visited = 0
        this.frontDist = 0
        for (const cell of goals) {
            if (cell >= 0 && cell < dist.length && this.grid.walls[cell] === 0 && dist[cell] === UNREACHED) {
                dist[cell] = 0
                this.#queue[this.#tail++] = cell
            }
        }
        this.solving = true
    }

    /**
     * Pass 1, a slice of it: take up to `maxCells` cells off the wavefront and reach their neighbours. When
     * the wavefront runs dry the directions are worked out and the new field replaces the old. Returns the
     * number of cells visited.
     */
    step(maxCells: number): number {
        if (!this.solving) {
            return 0
        }
        const { width, height, walls } = this.grid
        const { dist } = this.pending
        const queue = this.#queue
        let visited = 0
        while (visited < maxCells && this.#head < this.#tail) {
            const cell = queue[this.#head++] ?? 0
            const d = dist[cell] ?? 0
            const cx = cell % width
            const cy = (cell - cx) / width
            this.frontDist = d
            visited += 1
            // The four straight neighbours: one step further from the goal than this cell.
            for (let n = 0; n < 4; n++) {
                const nx = cx + (NEIGHBOUR_X[n] ?? 0)
                const ny = cy + (NEIGHBOUR_Y[n] ?? 0)
                if (nx < 0 || ny < 0 || nx >= width || ny >= height) {
                    continue
                }
                const next = ny * width + nx
                if (walls[next] === 0 && dist[next] === UNREACHED) {
                    dist[next] = d + 1
                    queue[this.#tail++] = next
                }
            }
        }
        this.#visited += visited
        if (this.#head === this.#tail) {
            this.#finish()
        }
        return visited
    }

    /** A whole solve at once. */
    solve(goals: Iterable<number>): number {
        this.begin(goals)
        return this.step(Infinity)
    }

    /** Pass 2 for one cell: point it at whichever neighbour is nearest the goal. */
    #point(cx: number, cy: number): void {
        const { width, height } = this.grid
        const { dist, dirX, dirY } = this.pending
        const cell = cy * width + cx
        let best = dist[cell] ?? UNREACHED
        let bestX = 0
        let bestY = 0
        // A goal and an unreached cell point nowhere.
        const neighbours = best === UNREACHED || best === 0 ? 0 : 8
        for (let n = 0; n < neighbours; n++) {
            const dx = NEIGHBOUR_X[n] ?? 0
            const dy = NEIGHBOUR_Y[n] ?? 0
            const nx = cx + dx
            const ny = cy + dy
            if (nx < 0 || ny < 0 || nx >= width || ny >= height) {
                continue
            }
            const d = dist[ny * width + nx] ?? UNREACHED
            if (d >= best) {
                continue
            }
            // No cutting corners: a diagonal needs both of the cells it squeezes between.
            if (n >= 4 && (dist[cy * width + nx] === UNREACHED || dist[ny * width + cx] === UNREACHED)) {
                continue
            }
            best = d
            bestX = dx
            bestY = dy
        }
        dirX[cell] = bestX
        dirY[cell] = bestY
    }

    /** Pass 2, then swap: the field that was being built becomes the field agents read. */
    #finish(): void {
        const { width, height } = this.grid
        for (let cy = 0; cy < height; cy++) {
            for (let cx = 0; cx < width; cx++) {
                this.#point(cx, cy)
            }
        }
        const finished = this.pending
        this.pending = this.field
        this.field = finished
        this.solving = false
        this.cellsLastSolve = this.#visited
        this.solves += 1
    }
}

/**
 * Would a wall at this cell cut any open cell off from the goals? Tower defence asks this before it lets a
 * tower be built. It is a whole flood on a scratch solver, which is the honest price of the question.
 */
export function wouldSeal(scratch: FlowSolver, goals: Iterable<number>, cell: number): boolean {
    const { walls } = scratch.grid
    if (walls[cell] !== 0) {
        return false
    }
    let open = 0
    for (const wall of walls) {
        open += wall === 0 ? 1 : 0
    }
    walls[cell] = 1
    const reached = scratch.solve(goals)
    walls[cell] = 0
    return reached < open - 1
}
