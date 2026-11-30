import assert from 'node:assert/strict'
import { test } from 'node:test'

import { hashCell, hashToFloat, nextHash, scramble } from './hash.ts'

const DENSITY = 0.8
const SIDE = 256

type Hash = (seed: number, x: number, z: number) => number

/** A hash that looks plausible and is not: a weighted sum with no scrambling. The checks below must catch it. */
const weakHash: Hash = (seed, x, z) => (seed + Math.imul(x, 0x9e3779b1) + Math.imul(z, 0x85ebca77)) >>> 0

/**
 * Patterns you would see: a line of cells (a row, a column or a diagonal) that is fuller or
 * emptier than chance allows, or cells that tend to agree with a neighbour a fixed step away.
 * Returns the worst deviation found, in standard deviations.
 */
function worstPattern(hash: Hash, seed: number, density: number): { lines: number; pairs: number } {
    const filled = new Uint8Array(SIDE * SIDE)
    for (let z = 0; z < SIDE; z++) {
        for (let x = 0; x < SIDE; x++) {
            // Centred on the origin, so negative coordinates are covered too.
            filled[z * SIDE + x] = hashToFloat(hash(seed, x - SIDE / 2, z - SIDE / 2)) < density ? 1 : 0
        }
    }
    const at = (x: number, z: number): number => filled[(z & (SIDE - 1)) * SIDE + (x & (SIDE - 1))] ?? 0
    // Lines: every row, column, and both diagonals (wrapped, so each has SIDE cells).
    const sigmaLine = Math.sqrt(SIDE * density * (1 - density))
    let lines = 0
    for (let k = 0; k < SIDE; k++) {
        const sums: [number, number, number, number] = [0, 0, 0, 0]
        for (let i = 0; i < SIDE; i++) {
            sums[0] += at(i, k)
            sums[1] += at(k, i)
            sums[2] += at(i, i + k)
            sums[3] += at(i, k - i)
        }
        for (const sum of sums) {
            lines = Math.max(lines, Math.abs(sum - SIDE * density) / sigmaLine)
        }
    }
    // Pairs: how often a cell and the cell (dx, dz) away are both filled, against density squared.
    const both = density * density
    const sigmaPair = Math.sqrt(SIDE * SIDE * both * (1 - both))
    let pairs = 0
    for (let dz = -4; dz <= 4; dz++) {
        for (let dx = 0; dx <= 4; dx++) {
            if (dx === 0 && dz <= 0) {
                continue
            }
            let count = 0
            for (let z = 0; z < SIDE; z++) {
                for (let x = 0; x < SIDE; x++) {
                    count += at(x, z) & at(x + dx, z + dz)
                }
            }
            pairs = Math.max(pairs, Math.abs(count - SIDE * SIDE * both) / sigmaPair)
        }
    }
    return { lines, pairs }
}

test('scrambling: flipping one input bit flips about half the output bits', () => {
    let flipped = 0
    let trials = 0
    for (let value = 1; value < 4000; value += 7) {
        for (let bit = 0; bit < 32; bit++) {
            let diff = scramble(value) ^ scramble(value ^ (1 << bit))
            while (diff !== 0) {
                flipped += diff & 1
                diff >>>= 1
            }
            trials += 1
        }
    }
    const average = flipped / trials
    assert.ok(average > 15 && average < 17, `average ${average} of 32`)
})

test('the hash shows no rows, columns, diagonals or neighbour pairs at the default density', () => {
    for (const seed of [1, 2, 3, 77, 123_456]) {
        const { lines, pairs } = worstPattern(hashCell, seed, DENSITY)
        // 1,024 lines are checked, so the worst is expected near 3.3 standard deviations; 5 is a pattern.
        assert.ok(lines < 5, `seed ${seed}: a line is ${lines.toFixed(1)} sigma off`)
        assert.ok(pairs < 5, `seed ${seed}: a neighbour pair is ${pairs.toFixed(1)} sigma off`)
    }
})

test('the same checks catch a hash that does have patterns', () => {
    const { lines, pairs } = worstPattern(weakHash, 1, DENSITY)
    assert.ok(lines > 5 || pairs > 5, `the weak hash passed: lines ${lines}, pairs ${pairs}`)
})

test('the fractions are spread evenly, and each further question is independent of the last', () => {
    const buckets = new Uint32Array(16)
    let agree = 0
    const n = 65_536
    for (let i = 0; i < n; i++) {
        const h = hashCell(9, i % 256, Math.floor(i / 256))
        const bucket = Math.floor(hashToFloat(h) * 16)
        buckets[bucket] = (buckets[bucket] ?? 0) + 1
        if (hashToFloat(h) < 0.5 === hashToFloat(nextHash(h)) < 0.5) {
            agree += 1
        }
    }
    for (const count of buckets) {
        assert.ok(Math.abs(count - n / 16) < 5 * Math.sqrt(n / 16), `bucket holds ${count}`)
    }
    assert.ok(Math.abs(agree - n / 2) < 5 * Math.sqrt(n / 4), `${agree} of ${n} agree`)
})
