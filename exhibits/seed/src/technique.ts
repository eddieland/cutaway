/**
 * E6.1 Seed: the technique.
 *
 * A generated world is not stored anywhere. It is a function: give it a seed and a position
 * and it tells you what stands there. Ask again tomorrow, on another machine, after walking
 * a thousand cells away and back, and it gives the same answer, because the answer depends
 * on nothing else.
 *
 * The world here is a grid of cells. For each cell the function decides four things: is
 * there an object, which one, where inside the cell, and which way it faces. All four come
 * from one integer, the cell's hash.
 *
 * Everything in this file is integer arithmetic and one division. No graphics library, no
 * state, nothing remembered between calls.
 */
import { hashCell, hashToFloat, nextHash, scramble } from '@cutaway/core'

/**
 * Steps 1 to 3 are the hash itself. They began in this file and moved to
 * `packages/core/src/hash.ts` when E6.2 Octaves needed them too; read them there:
 *
 *   scramble(value)        one 32-bit integer into another, so that close inputs come out far apart
 *   hashCell(seed, x, z)   a cell's number: the three inputs go in one at a time, scrambled between
 *   hashToFloat(hash)      that number as a fraction in [0, 1)
 *   nextHash(hash)         a further number from the same cell, for its next question
 *
 * `packages/core/src/hash.test.ts` checks the hash for rows, columns, diagonals and neighbor
 * pairs you could see in the world, and shows a weaker hash failing the same checks.
 */

/** What stands in one cell. A scratch object the caller reuses, so filling allocates nothing. */
export interface Cell {
    /** The fraction that decided `filled`. The Lens prints it over the cell. */
    roll: number
    filled: boolean
    /** Which model, as a fraction in [0, 1). The scene turns it into a kit piece. */
    pick: number
    /** Where in the cell, each in [-0.5, 0.5) of a cell's width. */
    offsetX: number
    offsetZ: number
    yawRad: number
    /** Size, in [0.8, 1.2). */
    scale: number
}

export function emptyCell(): Cell {
    return { roll: 0, filled: false, pick: 0, offsetX: 0, offsetZ: 0, yawRad: 0, scale: 1 }
}

/**
 * Step 4. Fill a cell from its hash.
 *
 * One cell has several questions to answer, and they must not share an answer: if "is there
 * an object" and "which object" read the same fraction, dense places would always hold the
 * same model. So each further question takes `nextHash` of the last.
 *
 * `density` is a threshold: the cell holds an object when its fraction falls below it. At
 * 0.8, four cells in five are filled. Slide the density and the same cells answer the same
 * way as before, because their fractions have not moved; only the bar has.
 *
 * Nothing here reads or writes anything outside its arguments. That is the whole lesson:
 * the same (seed, x, z) can be asked in any order, any number of times.
 */
export function fillCell(seed: number, x: number, z: number, density: number, out: Cell): Cell {
    let h = hashCell(seed, x, z)
    out.roll = hashToFloat(h)
    out.filled = out.roll < density
    h = nextHash(h)
    out.pick = hashToFloat(h)
    h = nextHash(h)
    out.offsetX = hashToFloat(h) - 0.5
    h = nextHash(h)
    out.offsetZ = hashToFloat(h) - 0.5
    h = nextHash(h)
    out.yawRad = hashToFloat(h) * Math.PI * 2
    h = nextHash(h)
    out.scale = 0.8 + hashToFloat(h) * 0.4
    return out
}

/**
 * The break-it path: the same decisions, drawn from one shared stream of random numbers.
 *
 * `next` hands out the stream's numbers in order. It is seeded, so a whole run still
 * repeats exactly. But a cell's content is now "whatever the stream happened to reach when
 * this cell was filled", which depends on every cell filled before it. Fill the same cell
 * at a different moment and it gets different numbers. The position plays no part at all.
 */
export function fillCellFromStream(next: () => number, density: number, out: Cell): Cell {
    out.roll = next()
    out.filled = out.roll < density
    out.pick = next()
    out.offsetX = next() - 0.5
    out.offsetZ = next() - 0.5
    out.yawRad = next() * Math.PI * 2
    out.scale = 0.8 + next() * 0.4
    return out
}

/**
 * A cell's content squeezed into one number, so two fills of the same cell can be compared.
 * Never 0, which the visit ledger uses for "not seen yet".
 */
export function fingerprint(cell: Cell): number {
    let h = scramble(Math.floor(cell.roll * 4294967296))
    h = scramble(h ^ Math.floor(cell.pick * 4294967296))
    h = scramble(h ^ Math.floor((cell.offsetX + 0.5) * 4294967296))
    h = scramble(h ^ Math.floor((cell.offsetZ + 0.5) * 4294967296))
    return h === 0 ? 1 : h
}
