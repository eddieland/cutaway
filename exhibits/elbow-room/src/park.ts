import { createTile, fingerprint } from './technique.ts'
import type { Tile } from './technique.ts'

/** Makes tile (tx, tz) into `out`. `around` is the eight tiles beside it that exist now, or null: darts read it. */
export type MakeTile = (tx: number, tz: number, around: readonly (Tile | null)[], out: Tile) => void

interface LiveTile {
    readonly tile: Tile
    tx: number
    tz: number
    /** This tile had been made before, and is the same as it was then. */
    again: boolean
    match: boolean
}

const key = (tx: number, tz: number): number => (tx + 4096) * 8192 + (tz + 4096)

/**
 * The tiles that exist right now: a disk round the focus, and nothing else. A tile is made when the disk reaches
 * it and forgotten when the disk leaves, as E6.1's cells are, so a tile you return to has to be made again.
 *
 * One thing is remembered, and it is an instrument, not part of the park: a fingerprint of each tile as it was the
 * first time it was made. A returning tile is checked against it.
 */
export class LivePark {
    readonly radiusTiles: number
    /** Every (dx, dz) inside the disk, nearest first: the order tiles are made in. */
    readonly offsets: Int16Array
    readonly diskTiles: number
    readonly live = new Map<number, LiveTile>()
    objects = 0
    closestM = Infinity
    crowded = 0
    seenAgain = 0
    matching = 0
    /** How far out the disk is complete, in tiles. */
    frontierTiles = 0

    readonly #spare: LiveTile[] = []
    readonly #ledger = new Map<number, number>()
    readonly #around: (Tile | null)[] = [null, null, null, null, null, null, null, null]

    constructor(radiusTiles: number) {
        this.radiusTiles = radiusTiles
        const pairs: { dx: number; dz: number; d2: number }[] = []
        for (let dz = -radiusTiles; dz <= radiusTiles; dz++) {
            for (let dx = -radiusTiles; dx <= radiusTiles; dx++) {
                const d2 = dx * dx + dz * dz
                if (d2 <= radiusTiles * radiusTiles) {
                    pairs.push({ dx, dz, d2 })
                }
            }
        }
        pairs.sort((a, b) => a.d2 - b.d2 || a.dz - b.dz || a.dx - b.dx)
        this.diskTiles = pairs.length
        this.offsets = new Int16Array(pairs.length * 2)
        pairs.forEach((pair, n) => {
            this.offsets[n * 2] = pair.dx
            this.offsets[n * 2 + 1] = pair.dz
        })
    }

    /** Forget everything, the fingerprints too: a new seed, or another way of making tiles. */
    reset(): void {
        for (const entry of this.live.values()) {
            this.#spare.push(entry)
        }
        this.live.clear()
        this.#ledger.clear()
        this.#count()
    }

    /**
     * Move the disk to tile (focusX, focusZ): forget the tiles it left, and make up to `budget` of the ones it has
     * reached, nearest first. Returns true if any tile came or went.
     */
    visit(focusX: number, focusZ: number, budget: number, make: MakeTile): boolean {
        let changed = false
        const r2 = this.radiusTiles * this.radiusTiles
        for (const [k, entry] of this.live) {
            if ((entry.tx - focusX) ** 2 + (entry.tz - focusZ) ** 2 > r2) {
                this.live.delete(k)
                this.#spare.push(entry)
                changed = true
            }
        }
        let made = 0
        this.frontierTiles = this.radiusTiles
        for (let n = 0; n < this.diskTiles; n++) {
            const tx = focusX + (this.offsets[n * 2] ?? 0)
            const tz = focusZ + (this.offsets[n * 2 + 1] ?? 0)
            if (this.live.has(key(tx, tz))) {
                continue
            }
            if (made >= budget) {
                // Nearest first, so the first tile left unmade is how far out the disk is whole.
                this.frontierTiles = Math.hypot(tx - focusX, tz - focusZ)
                break
            }
            this.#make(tx, tz, make)
            made += 1
            changed = true
        }
        if (changed) {
            this.#count()
        }
        return changed
    }

    #make(tx: number, tz: number, make: MakeTile): void {
        const entry = this.#spare.pop() ?? { tile: createTile(), tx: 0, tz: 0, again: false, match: false }
        let at = 0
        for (let dz = -1; dz <= 1; dz++) {
            for (let dx = -1; dx <= 1; dx++) {
                if (dx !== 0 || dz !== 0) {
                    this.#around[at++] = this.live.get(key(tx + dx, tz + dz))?.tile ?? null
                }
            }
        }
        make(tx, tz, this.#around, entry.tile)
        entry.tx = tx
        entry.tz = tz
        const print = fingerprint(entry.tile)
        const first = this.#ledger.get(key(tx, tz))
        entry.again = first !== undefined
        entry.match = first === print
        if (first === undefined) {
            this.#ledger.set(key(tx, tz), print)
        }
        this.live.set(key(tx, tz), entry)
    }

    #count(): void {
        this.objects = 0
        this.crowded = 0
        this.closestM = Infinity
        this.seenAgain = 0
        this.matching = 0
        for (const entry of this.live.values()) {
            this.objects += entry.tile.count
            this.crowded += entry.tile.crowded
            this.closestM = Math.min(this.closestM, entry.tile.closestM)
            this.seenAgain += entry.again ? 1 : 0
            this.matching += entry.again && entry.match ? 1 : 0
        }
    }
}
