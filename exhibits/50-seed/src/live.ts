import { emptyCell, fingerprint } from './technique.ts'
import type { Cell } from './technique.ts'

/** Fills `out` for the cell at (x, z). The hash path and the shared-stream path both fit this. */
export type FillCell = (x: number, z: number, out: Cell) => void

const SEEN_AGAIN = 1
const CHANGED = 2

/**
 * The cells that exist right now: a disk around the focus, and nothing else.
 *
 * A cell is made when the disk reaches it and forgotten the moment the disk leaves. That is
 * what makes "bytes stored 0" literally true, and it is what gives the break-it switch
 * something to break: a cell you return to has to be made again.
 *
 * One thing is remembered, and it is an instrument, not part of the world: the ledger, a
 * fingerprint of each cell as it was the first time it was made. A returning cell is checked
 * against it. With a position hash the check cannot fail.
 */
export class LiveCells {
    readonly radiusCells: number
    /** Every (dx, dz) inside the disk, nearest first: the order cells are made in. */
    readonly offsets: Int16Array
    readonly diskCells: number

    /** Per window slot. `state` is 0 for an empty slot, else 1 plus the flags above shifted left once. */
    readonly state: Uint8Array
    readonly cellX: Int32Array
    readonly cellZ: Int32Array
    readonly roll: Float32Array
    readonly pick: Float32Array
    readonly offsetX: Float32Array
    readonly offsetZ: Float32Array
    readonly yawRad: Float32Array
    readonly scale: Float32Array

    liveCells = 0
    /** Live cells that had been made before, and how many of those match their first making. */
    seenAgain = 0
    matching = 0
    /** Cells made since the last reset. Only ever grows. */
    made = 0
    /** How far out the disk is complete, in cells. Less than the radius while the world is still growing. */
    frontierCells = 0

    readonly #window: number
    readonly #mask: number
    readonly #ledger: Uint32Array
    readonly #ledgerSide: number
    readonly #scratch: Cell = emptyCell()
    #focusX = 0
    #focusZ = 0
    #placed = false
    #complete = false

    /** `ledgerSide` is how wide a square of cells, centered on the origin, the audit covers. */
    constructor(radiusCells: number, ledgerSide: number) {
        this.radiusCells = radiusCells
        // The window is a square of slots that a cell lands in by its coordinates' low bits. It is wider than
        // the disk, so two live cells never want the same slot.
        this.#window = 2 ** Math.ceil(Math.log2(radiusCells * 2 + 2))
        this.#mask = this.#window - 1
        const slots = this.#window * this.#window
        this.state = new Uint8Array(slots)
        this.cellX = new Int32Array(slots)
        this.cellZ = new Int32Array(slots)
        this.roll = new Float32Array(slots)
        this.pick = new Float32Array(slots)
        this.offsetX = new Float32Array(slots)
        this.offsetZ = new Float32Array(slots)
        this.yawRad = new Float32Array(slots)
        this.scale = new Float32Array(slots)
        this.#ledgerSide = ledgerSide
        this.#ledger = new Uint32Array(ledgerSide * ledgerSide)

        const pairs: { dx: number; dz: number; d2: number }[] = []
        for (let dz = -radiusCells; dz <= radiusCells; dz++) {
            for (let dx = -radiusCells; dx <= radiusCells; dx++) {
                const d2 = dx * dx + dz * dz
                if (d2 <= radiusCells * radiusCells) {
                    pairs.push({ dx, dz, d2 })
                }
            }
        }
        // Ties are broken by position, so the order is the same on every engine.
        pairs.sort((a, b) => a.d2 - b.d2 || a.dz - b.dz || a.dx - b.dx)
        this.diskCells = pairs.length
        this.offsets = new Int16Array(pairs.length * 2)
        pairs.forEach((pair, i) => {
            this.offsets[i * 2] = pair.dx
            this.offsets[i * 2 + 1] = pair.dz
        })
    }

    /** Forget everything, the ledger included. For a new seed or a new way of filling. */
    reset(): void {
        this.state.fill(0)
        this.#ledger.fill(0)
        this.liveCells = this.seenAgain = this.matching = this.made = 0
        this.frontierCells = 0
        this.#placed = false
        this.#complete = false
    }

    /** The slot holding cell (x, z), or -1 when that cell is not live. */
    slotOf(x: number, z: number): number {
        const slot = (x & this.#mask) + (z & this.#mask) * this.#window
        return this.state[slot] !== 0 && this.cellX[slot] === x && this.cellZ[slot] === z ? slot : -1
    }

    /** True when the live cell in `slot` differs from the first time it was made. */
    changed(slot: number): boolean {
        return (((this.state[slot] ?? 0) - 1) & CHANGED) !== 0
    }

    /**
     * Move the disk to the focus cell: forget what fell outside, then make what is missing,
     * nearest first, at most `budget` cells. Returns true when the live set changed.
     */
    visit(focusX: number, focusZ: number, budget: number, fill: FillCell): boolean {
        const moved = !this.#placed || focusX !== this.#focusX || focusZ !== this.#focusZ
        if (!moved && this.#complete) {
            return false
        }
        this.#placed = true
        this.#focusX = focusX
        this.#focusZ = focusZ
        let dirty = false
        if (moved) {
            dirty = this.#forgetOutside()
        }
        const r = this.radiusCells
        let left = budget
        this.#complete = true
        this.frontierCells = r
        for (let i = 0; i < this.diskCells; i++) {
            const dx = this.offsets[i * 2] ?? 0
            const dz = this.offsets[i * 2 + 1] ?? 0
            const x = focusX + dx
            const z = focusZ + dz
            if (this.slotOf(x, z) !== -1) {
                continue
            }
            if (left <= 0) {
                this.#complete = false
                this.frontierCells = Math.hypot(dx, dz)
                break
            }
            left -= 1
            this.#make(x, z, fill)
            dirty = true
        }
        return dirty
    }

    #forgetOutside(): boolean {
        const r2 = this.radiusCells * this.radiusCells
        let forgot = false
        for (let slot = 0; slot < this.state.length; slot++) {
            const state = this.state[slot] ?? 0
            if (state === 0) {
                continue
            }
            const dx = (this.cellX[slot] ?? 0) - this.#focusX
            const dz = (this.cellZ[slot] ?? 0) - this.#focusZ
            if (dx * dx + dz * dz <= r2) {
                continue
            }
            const flags = state - 1
            this.liveCells -= 1
            if ((flags & SEEN_AGAIN) !== 0) {
                this.seenAgain -= 1
                this.matching -= (flags & CHANGED) === 0 ? 1 : 0
            }
            // The cell's numbers are left in place and simply never read again: nothing is kept.
            this.state[slot] = 0
            forgot = true
        }
        return forgot
    }

    #make(x: number, z: number, fill: FillCell): void {
        const cell = this.#scratch
        fill(x, z, cell)
        const slot = (x & this.#mask) + (z & this.#mask) * this.#window
        this.cellX[slot] = x
        this.cellZ[slot] = z
        this.roll[slot] = cell.roll
        this.pick[slot] = cell.pick
        this.offsetX[slot] = cell.offsetX
        this.offsetZ[slot] = cell.offsetZ
        this.yawRad[slot] = cell.yawRad
        this.scale[slot] = cell.scale
        this.liveCells += 1
        this.made += 1

        // The audit. Outside the ledger's square a cell is simply not checked.
        let flags = 0
        const half = this.#ledgerSide / 2
        if (x >= -half && x < half && z >= -half && z < half) {
            const at = (z + half) * this.#ledgerSide + x + half
            const now = fingerprint(cell)
            const first = this.#ledger[at] ?? 0
            if (first === 0) {
                this.#ledger[at] = now
            } else {
                flags = first === now ? SEEN_AGAIN : SEEN_AGAIN | CHANGED
                this.seenAgain += 1
                this.matching += first === now ? 1 : 0
            }
        }
        this.state[slot] = 1 + flags
    }
}
