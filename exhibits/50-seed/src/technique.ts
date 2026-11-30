/**
 * E50 Seed: the technique.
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

/**
 * Step 1. Scramble one 32-bit integer into another.
 *
 * This is the finishing step of MurmurHash3. Each line either folds the high bits down onto
 * the low ones (`h ^= h >>> n`) or multiplies by a large odd constant, which smears every
 * low bit upward. After the five lines, flipping any one bit of the input flips about half
 * the bits of the output: neighbouring inputs give unrelated outputs.
 *
 * `Math.imul` is a 32-bit multiply that wraps round, as a C integer does. `>>> 0` reads the
 * result as an unsigned number, 0 to 4,294,967,295.
 */
export function scramble(value: number): number {
    let h = value
    h ^= h >>> 16 // `^` also cuts the value down to 32 bits
    h = Math.imul(h, 0x85ebca6b)
    h ^= h >>> 13
    h = Math.imul(h, 0xc2b2ae35)
    h ^= h >>> 16
    return h >>> 0
}

/**
 * Step 2. The hash of a cell: one number from (seed, x, z).
 *
 * The three inputs go in one at a time, with a scramble after each. Scrambling between them
 * is what stops patterns: a hash that only added x and z together would give every cell on
 * a diagonal the same value, and you would see stripes in the world.
 *
 * `technique.test.ts` looks for exactly those stripes, in rows, columns and diagonals, and
 * shows a weaker hash failing the same checks.
 */
export function hashCell(seed: number, x: number, z: number): number {
    let h = scramble(seed ^ 0x9e3779b9)
    h = scramble(h ^ x)
    h = scramble(h ^ z)
    return h
}

/** Step 3. A hash as a fraction: uniform in [0, 1). */
export function hashToFloat(hash: number): number {
    return hash / 4294967296
}

/**
 * One cell has several questions to answer, and they must not share an answer: if "is there
 * an object" and "which object" read the same fraction, dense places would always hold the
 * same model. So each further question scrambles the hash once more. The constant is only
 * there so that a hash of 0 does not stay 0.
 */
export function nextHash(hash: number): number {
    return scramble(hash + 0x9e3779b9)
}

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
