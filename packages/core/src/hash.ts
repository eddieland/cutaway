/**
 * Position hashing: the arithmetic under every generated world in the Worlds wing. A hash
 * turns (seed, x, z) into a number that looks random and is not: the same inputs always give
 * the same output, in any order, on any machine. E50 Seed is the exhibit that teaches it.
 */

/**
 * Scramble one 32-bit integer into another.
 *
 * This is the finishing step of MurmurHash3. Each line either folds the high bits down onto
 * the low ones (`h ^= h >>> n`) or multiplies by a large odd constant, which smears every
 * low bit upward. After the five lines, flipping any one bit of the input flips about half
 * the bits of the output: neighbouring inputs give unrelated outputs.
 *
 * `Math.imul` is a 32-bit multiply that wraps round, as a C integer does. The first `^` also
 * cuts the input down to 32 bits. `>>> 0` reads the result as an unsigned number, 0 to
 * 4,294,967,295.
 */
export function scramble(value: number): number {
    let h = value
    h ^= h >>> 16
    h = Math.imul(h, 0x85ebca6b)
    h ^= h >>> 13
    h = Math.imul(h, 0xc2b2ae35)
    h ^= h >>> 16
    return h >>> 0
}

/**
 * The hash of a cell: one number from (seed, x, z).
 *
 * The three inputs go in one at a time, with a scramble after each. Scrambling between them
 * is what stops patterns: a hash that only added x and z together would give every cell on
 * a diagonal the same value, and you would see stripes in the world. `hash.test.ts` looks
 * for exactly those stripes, in rows, columns and diagonals, and shows a weaker hash failing
 * the same checks.
 */
export function hashCell(seed: number, x: number, z: number): number {
    let h = scramble(seed ^ 0x9e3779b9)
    h = scramble(h ^ x)
    h = scramble(h ^ z)
    return h
}

/** A hash as a fraction: uniform in [0, 1). */
export function hashToFloat(hash: number): number {
    return hash / 4294967296
}

/**
 * A further, independent hash from one already made, for when one cell has several questions
 * to answer and they must not share an answer. The constant is only there so that a hash of
 * 0 does not stay 0.
 */
export function nextHash(hash: number): number {
    return scramble(hash + 0x9e3779b9)
}
