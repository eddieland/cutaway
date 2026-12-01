import { createRng } from './rng.ts'
import type { Rng } from './rng.ts'

/**
 * Wave function collapse on a grid: every cell starts able to hold any tile, and the grid is solved by deciding one
 * cell at a time and spreading what each decision rules out.
 *
 *   1. Observe. Pick an undecided cell: the one with the fewest options left, because it is the one most likely to
 *      run out. Choose one of its tiles at random, weighted.
 *   2. Propagate. A neighbour may only keep tiles whose touching edge matches an edge some tile left here still has.
 *      Whatever a neighbour loses, its own neighbours check again, until nothing changes.
 *   3. Contradiction. If a cell is left with no option at all, the decisions so far cannot all stand. With
 *      backtracking: undo everything since the last decision, forbid the tile it chose, and propagate that. If that
 *      empties a cell too, go back one more decision. Without backtracking: the cell is left empty, a hole in the
 *      town, and the solve carries on around it.
 *
 * Tiles are described by their four edges (north, east, south, west), each a small integer "socket". Two tiles may
 * touch where the sockets on their touching edges are equal. A cell's options are a bit mask, so a tile set has at
 * most 32 tiles. Every change to a mask is written to a trail first, which is what makes undoing cheap.
 *
 * Deterministic: the same tiles, size, seed and settings give the same town, step for step.
 */

/** North, east, south, west: what `dx`, `dz` a step in each direction is. North is -z. */
export const WFC_DX = [0, 1, 0, -1] as const
export const WFC_DZ = [-1, 0, 1, 0] as const

export interface WfcTile {
    readonly name: string
    /** Sockets on the north, east, south and west edges. */
    readonly edges: readonly [number, number, number, number]
    readonly weight: number
}

export interface TileSet {
    readonly tiles: readonly WfcTile[]
    /** For direction d and tile t, at `d * count + t`: the tiles that may stand next to t on that side. */
    readonly allow: Uint32Array
}

/** The tile turned a quarter clockwise `turns` times: its north edge becomes its east edge, and so on. */
export function rotateTile(tile: WfcTile, turns: number): WfcTile {
    const [n, e, s, w] = tile.edges
    const edges = [n, e, s, w]
    const rotated: [number, number, number, number] = [0, 0, 0, 0]
    for (let d = 0; d < 4; d++) {
        rotated[(d + turns) % 4] = edges[d] ?? 0
    }
    return { name: `${tile.name}/${turns}`, edges: rotated, weight: tile.weight }
}

/**
 * The tile set with each tile's neighbours worked out. Two edges fit when `fits(a, b)` says so; by default, when
 * their sockets are equal. A different rule lets a socket fit a different one: a house's front faces a road's kerb.
 */
export function buildTileSet(
    tiles: readonly WfcTile[],
    fits: (a: number, b: number) => boolean = (a, b) => a === b,
): TileSet {
    const count = tiles.length
    if (count > 32) {
        throw new Error(`a tile set holds at most 32 tiles, not ${count}`)
    }
    const allow = new Uint32Array(4 * count)
    for (let d = 0; d < 4; d++) {
        const opposite = (d + 2) % 4
        for (let a = 0; a < count; a++) {
            let mask = 0
            for (let b = 0; b < count; b++) {
                if (fits(tiles[a]?.edges[d] ?? -1, tiles[b]?.edges[opposite] ?? -1)) {
                    mask |= 1 << b
                }
            }
            allow[d * count + a] = mask >>> 0
        }
    }
    return { tiles, allow }
}

/** Number of set bits: how many options a mask holds. */
export function popCount(mask: number): number {
    let m = mask >>> 0
    m -= (m >>> 1) & 0x55555555
    m = (m & 0x33333333) + ((m >>> 2) & 0x33333333)
    return (((m + (m >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24
}

export interface WfcOptions {
    readonly seed: number
    /** Break it: off, a contradiction leaves a hole instead of undoing decisions. */
    readonly backtracking: boolean
    /** Which undecided cell comes next: the one with the fewest options left, or any, at random. */
    readonly pick: 'fewest' | 'random'
    /**
     * Undoing one decision at a time can dig a long way back for a mistake made early. After this many undone
     * decisions in one attempt the town is started again from nothing, with the generator where it is.
     */
    readonly backtracksPerAttempt?: number
    /** Give up after this many fresh starts. */
    readonly maxRestarts?: number
}

/** What the last step did, for the X-ray. */
export const WFC_EVENT = { none: 0, decided: 1, contradiction: 2, finished: 3, failed: 4 } as const

export class WaveCollapse {
    readonly width: number
    readonly height: number
    readonly tiles: TileSet
    /** Per cell: a bit for every tile it may still hold. 0 is a contradiction. */
    readonly domain: Uint32Array
    /** Per cell: how many options are left. 1 is decided. */
    readonly options: Uint8Array
    /** Per cell: the step at which it last changed, for flashes. */
    readonly changedAt: Uint32Array
    readonly stats = {
        steps: 0,
        /** Cells decided by a choice, not by propagation. */
        decisions: 0,
        contradictions: 0,
        /** Decisions undone. */
        backtracks: 0,
        /** Fresh starts after too many undone decisions in one attempt. */
        restarts: 0,
        /** Cells propagation narrowed. */
        narrowed: 0,
    }
    /** What the last step did, and where. */
    lastEvent: number = WFC_EVENT.none
    lastCell = -1
    finished = false
    failed = false

    readonly #backtracking: boolean
    readonly #pick: 'fewest' | 'random'
    readonly #backtracksPerAttempt: number
    readonly #maxRestarts: number
    #attemptBacktracks = 0
    readonly #rng: Rng
    readonly #all: number
    readonly #count: number
    // The trail: (cell, old mask) for every change, newest last.
    readonly #trailCell: Int32Array
    readonly #trailMask: Uint32Array
    #trailLength = 0
    // The decisions: which cell, which tile, and where the trail stood before it.
    readonly #decisionCell: Int32Array
    readonly #decisionTile: Int8Array
    readonly #decisionMark: Int32Array
    #decisionCount = 0
    readonly #stack: Int32Array
    readonly #queued: Uint8Array
    readonly #weights: Float64Array

    constructor(tiles: TileSet, width: number, height: number, options: WfcOptions) {
        const cells = width * height
        this.width = width
        this.height = height
        this.tiles = tiles
        this.#count = tiles.tiles.length
        this.#all = this.#count === 32 ? 0xffffffff : (1 << this.#count) - 1
        this.domain = new Uint32Array(cells).fill(this.#all)
        this.options = new Uint8Array(cells).fill(this.#count)
        this.changedAt = new Uint32Array(cells)
        this.#backtracking = options.backtracking
        this.#pick = options.pick
        this.#backtracksPerAttempt = options.backtracksPerAttempt ?? 500
        this.#maxRestarts = options.maxRestarts ?? 20
        this.#rng = createRng(options.seed)
        // A cell is changed at most once per tile it loses, and once more when a backtrack restores it.
        const trail = cells * (this.#count + 1) * 2
        this.#trailCell = new Int32Array(trail)
        this.#trailMask = new Uint32Array(trail)
        this.#decisionCell = new Int32Array(cells)
        this.#decisionTile = new Int8Array(cells)
        this.#decisionMark = new Int32Array(cells)
        this.#stack = new Int32Array(cells)
        this.#queued = new Uint8Array(cells)
        this.#weights = Float64Array.from(tiles.tiles, (tile) => tile.weight)
    }

    /** One step: a decision and what it implies, or, after a contradiction, its undoing. False once finished. */
    step(): boolean {
        if (this.finished) {
            return false
        }
        this.stats.steps += 1
        const cell = this.#nextCell()
        if (cell === -1) {
            this.finished = true
            this.lastEvent = WFC_EVENT.finished
            return false
        }
        const tile = this.#chooseTile(this.domain[cell] ?? 0)
        this.#decisionCell[this.#decisionCount] = cell
        this.#decisionTile[this.#decisionCount] = tile
        this.#decisionMark[this.#decisionCount] = this.#trailLength
        this.#decisionCount += 1
        this.stats.decisions += 1
        this.#set(cell, (1 << tile) >>> 0)
        this.lastEvent = WFC_EVENT.decided
        this.lastCell = cell
        const empty = this.#propagate(cell)
        if (empty !== -1) {
            this.stats.contradictions += 1
            this.lastEvent = WFC_EVENT.contradiction
            this.lastCell = empty
            if (this.#backtracking) {
                this.#backtrack()
            }
        }
        return !this.finished
    }

    /** Run to the end. Returns the number of steps taken. */
    solve(): number {
        const before = this.stats.steps
        while (this.step()) {
            // Each step is one decision or one undoing.
        }
        return this.stats.steps - before
    }

    /** Cells left with no option: holes, which only happen without backtracking. */
    holes(): number {
        let n = 0
        for (const mask of this.domain) {
            n += mask === 0 ? 1 : 0
        }
        return n
    }

    /** Cells down to one option. */
    decided(): number {
        let n = 0
        for (const left of this.options) {
            n += left === 1 ? 1 : 0
        }
        return n
    }

    /** The tile a decided cell holds, or -1. */
    tileAt(cell: number): number {
        const mask = this.domain[cell] ?? 0
        return popCount(mask) === 1 ? 31 - Math.clz32(mask) : -1
    }

    #nextCell(): number {
        if (this.#pick === 'random') {
            return this.#randomCell()
        }
        let best = -1
        let fewest = Infinity
        // Ties go to a cell chosen at random, so the solve does not simply sweep in reading order.
        const offset = Math.floor(this.#rng.next() * this.options.length)
        for (let k = 0; k < this.options.length; k++) {
            const c = (k + offset) % this.options.length
            const n = this.options[c] ?? 0
            if (n < 2) {
                continue
            }
            if (n < fewest) {
                fewest = n
                best = c
            }
        }
        return best
    }

    /** Any undecided cell, all equally likely. */
    #randomCell(): number {
        let undecided = 0
        for (const left of this.options) {
            undecided += left >= 2 ? 1 : 0
        }
        let pick = Math.floor(this.#rng.next() * undecided)
        for (let c = 0; c < this.options.length; c++) {
            if ((this.options[c] ?? 0) >= 2 && pick-- === 0) {
                return c
            }
        }
        return -1
    }

    #chooseTile(mask: number): number {
        let total = 0
        for (let t = 0; t < this.#count; t++) {
            if ((mask >>> t) & 1) {
                total += this.#weights[t] ?? 0
            }
        }
        let pick = this.#rng.next() * total
        let last = 0
        for (let t = 0; t < this.#count; t++) {
            if (((mask >>> t) & 1) === 0) {
                continue
            }
            last = t
            pick -= this.#weights[t] ?? 0
            if (pick < 0) {
                return t
            }
        }
        return last
    }

    #set(cell: number, mask: number): void {
        this.#trailCell[this.#trailLength] = cell
        this.#trailMask[this.#trailLength] = this.domain[cell] ?? 0
        this.#trailLength += 1
        this.domain[cell] = mask
        this.options[cell] = popCount(mask)
        this.changedAt[cell] = this.stats.steps
    }

    /** Spread the consequences of a change at `start`. Returns the first cell left with no option, or -1. */
    #propagate(start: number): number {
        const { width, height } = this
        const { allow } = this.tiles
        const count = this.#count
        let top = 0
        this.#stack[top++] = start
        this.#queued[start] = 1
        let empty = -1
        while (top > 0) {
            const cell = this.#stack[--top] ?? 0
            this.#queued[cell] = 0
            const mask = this.domain[cell] ?? 0
            if (mask === 0) {
                // A hole constrains nothing: without backtracking the solve goes on around it.
                continue
            }
            const x = cell % width
            const z = (cell - x) / width
            for (let d = 0; d < 4; d++) {
                const nx = x + (WFC_DX[d] ?? 0)
                const nz = z + (WFC_DZ[d] ?? 0)
                if (nx < 0 || nz < 0 || nx >= width || nz >= height) {
                    continue
                }
                // Everything the tiles left here allow on that side.
                let allowed = 0
                for (let t = 0; t < count; t++) {
                    if ((mask >>> t) & 1) {
                        allowed |= allow[d * count + t] ?? 0
                    }
                }
                const neighbour = nz * width + nx
                const before = this.domain[neighbour] ?? 0
                const after = (before & allowed) >>> 0
                if (after === before) {
                    continue
                }
                this.#set(neighbour, after)
                this.stats.narrowed += 1
                if (after === 0) {
                    if (this.#backtracking) {
                        this.#clearQueue(top)
                        return neighbour
                    }
                    empty = empty === -1 ? neighbour : empty
                    continue
                }
                if (this.#queued[neighbour] === 0) {
                    this.#queued[neighbour] = 1
                    this.#stack[top++] = neighbour
                }
            }
        }
        return empty
    }

    #clearQueue(top: number): void {
        for (let i = 0; i < top; i++) {
            this.#queued[this.#stack[i] ?? 0] = 0
        }
    }

    /** Undo to the last decision, forbid what it chose, and propagate; further back while that fails too. */
    #backtrack(): void {
        while (this.#decisionCount > 0 && this.#attemptBacktracks < this.#backtracksPerAttempt) {
            this.#decisionCount -= 1
            this.stats.backtracks += 1
            this.#attemptBacktracks += 1
            const cell = this.#decisionCell[this.#decisionCount] ?? 0
            const tile = this.#decisionTile[this.#decisionCount] ?? 0
            this.#undoTo(this.#decisionMark[this.#decisionCount] ?? 0)
            // The choice failed given everything before it: that is now one more thing known before it.
            const remaining = ((this.domain[cell] ?? 0) & ~(1 << tile)) >>> 0
            this.#set(cell, remaining)
            if (remaining !== 0 && this.#propagate(cell) === -1) {
                return
            }
        }
        if (this.stats.restarts < this.#maxRestarts) {
            this.#restart()
            return
        }
        this.failed = true
        this.finished = true
        this.lastEvent = WFC_EVENT.failed
    }

    /** Back to every cell able to be anything. The generator is not reset, so the next attempt differs. */
    #restart(): void {
        this.stats.restarts += 1
        this.#attemptBacktracks = 0
        this.#decisionCount = 0
        this.#trailLength = 0
        this.domain.fill(this.#all)
        this.options.fill(this.#count)
        this.changedAt.fill(this.stats.steps)
    }

    #undoTo(mark: number): void {
        while (this.#trailLength > mark) {
            this.#trailLength -= 1
            const cell = this.#trailCell[this.#trailLength] ?? 0
            const mask = this.#trailMask[this.#trailLength] ?? 0
            this.domain[cell] = mask
            this.options[cell] = popCount(mask)
            this.changedAt[cell] = this.stats.steps
        }
    }
}
