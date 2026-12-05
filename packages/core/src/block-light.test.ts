import assert from 'node:assert/strict'
import { test } from 'node:test'

import { BlockLight, MAX_LIGHT, countWrongLevels } from './block-light.ts'
import { HILL_X, HILL_Y, HILL_Z, fillHillBlocks, fillHillDensity, hillIndex } from './hill.ts'
import { createRng } from './rng.ts'

const SIZE = 40
const at = (x: number, y: number, z: number): number => (y * SIZE + z) * SIZE + x

function openAir(): Uint8Array {
    return new Uint8Array(SIZE ** 3)
}

/** A box of air with solid blocks scattered through it, so that light has corners to go round. */
function rubble(seed: number, share: number): Uint8Array {
    const rng = createRng(seed)
    const blocks = new Uint8Array(SIZE ** 3)
    for (let i = 0; i < blocks.length; i++) {
        blocks[i] = rng.next() < share ? 1 : 0
    }
    return blocks
}

function lit(light: BlockLight): number {
    let count = 0
    for (const level of light.levels) {
        count += level > 0 ? 1 : 0
    }
    return count
}

test('in open air a torch at 15 lights exactly the cells within fourteen steps: 4,089', () => {
    const light = new BlockLight(SIZE, SIZE, SIZE, openAir())
    const wave = light.createWave()
    light.place(at(20, 20, 20), MAX_LIGHT, wave)
    light.settle(wave)
    // An octahedron of radius 14: 1 + the sum of 4 r squared + 2 over r = 1..14.
    assert.equal(lit(light), 4089)
    assert.equal(light.levels[at(20, 20, 20)], 15)
    assert.equal(light.levels[at(27, 20, 20)], 8)
    assert.equal(light.levels[at(22, 23, 19)], 15 - 6)
    assert.equal(light.levels[at(35, 20, 20)], 0)
    // Each lit cell was written once: nothing was visited twice.
    assert.equal(light.written, 4089)
})

test('light goes round a wall, not through it', () => {
    const blocks = openAir()
    // A wall across x = 22 with one hole in it, four cells up from the torch.
    for (let y = 0; y < SIZE; y++) {
        for (let z = 0; z < SIZE; z++) {
            blocks[at(22, y, z)] = y === 24 && z === 20 ? 0 : 1
        }
    }
    const light = new BlockLight(SIZE, SIZE, SIZE, blocks)
    const wave = light.createWave()
    light.place(at(20, 20, 20), MAX_LIGHT, wave)
    light.settle(wave)
    assert.equal(light.levels[at(22, 20, 20)], 0, 'the wall holds no light')
    // Straight through would be three steps. Through the hole it is 2 across, 4 up, 1 through, 4 down: eleven.
    assert.equal(light.levels[at(23, 20, 20)], 15 - 11)
})

test('each ring of the flood is one step further from the torch', () => {
    const light = new BlockLight(SIZE, SIZE, SIZE, openAir())
    const wave = light.createWave()
    light.place(at(20, 20, 20), MAX_LIGHT, wave)
    const sizes: number[] = []
    let before = 0
    while (light.step(wave)) {
        sizes.push(lit(light) - before)
        before = lit(light)
    }
    // The torch's own cell, then shells of 4 r squared + 2 cells.
    assert.deepEqual(sizes.slice(0, 4), [1 + 6, 18, 38, 66])
    assert.equal(sizes.length, 14)
})

test('every lit cell is a light or has a neighbor exactly one brighter', () => {
    const blocks = rubble(5, 0.3)
    const light = new BlockLight(SIZE, SIZE, SIZE, blocks)
    const wave = light.createWave()
    const rng = createRng(9)
    for (let n = 0; n < 12; n++) {
        light.place(rng.int(SIZE ** 3), 8 + rng.int(8), wave)
    }
    light.settle(wave)
    let checked = 0
    for (let y = 1; y < SIZE - 1; y++) {
        for (let z = 1; z < SIZE - 1; z++) {
            for (let x = 1; x < SIZE - 1; x++) {
                const cell = at(x, y, z)
                const level = light.levels[cell] ?? 0
                if (level === 0 || light.sources[cell] === level) {
                    continue
                }
                const around = [cell - 1, cell + 1, cell - SIZE, cell + SIZE, cell - SIZE * SIZE, cell + SIZE * SIZE]
                assert.ok(around.some((n) => light.levels[n] === level + 1))
                assert.ok(around.every((n) => (light.levels[n] ?? 0) <= level + 1))
                checked += 1
            }
        }
    }
    assert.ok(checked > 1000, `${checked} cells checked`)
})

test('taking a torch away leaves no light behind, and visits only what it had lit', () => {
    const blocks = rubble(2, 0.25)
    const light = new BlockLight(SIZE, SIZE, SIZE, blocks)
    const scratch = new BlockLight(SIZE, SIZE, SIZE, blocks)
    const wave = light.createWave()
    const spare = scratch.createWave()
    const a = blocks.indexOf(0, at(20, 20, 20))
    const b = blocks.indexOf(0, at(26, 20, 20))
    light.place(a, 15, wave)
    light.place(b, 15, wave)
    light.settle(wave)
    const both = lit(light)
    light.written = 0
    light.remove(a, wave)
    light.settle(wave)
    assert.equal(countWrongLevels(light, scratch, spare), 0)
    assert.ok(lit(light) < both)
    // Clear what one torch lit, light some of it again from the other: a few thousand cells, of 64,000.
    assert.ok(light.written < 3 * 4089, `${light.written} cells written`)
    light.remove(b, wave)
    light.settle(wave)
    assert.equal(lit(light), 0)
})

test('a dimmer torch inside a removed torch gets its own light back', () => {
    const light = new BlockLight(SIZE, SIZE, SIZE, openAir())
    const wave = light.createWave()
    light.place(at(20, 20, 20), 15, wave)
    light.place(at(22, 20, 20), 9, wave)
    light.settle(wave)
    assert.equal(light.levels[at(22, 20, 20)], 13)
    light.remove(at(20, 20, 20), wave)
    light.settle(wave)
    assert.equal(light.levels[at(22, 20, 20)], 9)
    assert.equal(light.levels[at(20, 20, 20)], 7)
})

test('after any sequence of placing and removing, the levels equal a flood from nothing', () => {
    for (let seed = 1; seed <= 40; seed++) {
        const blocks = rubble(seed, 0.1 + 0.3 * (seed % 3))
        const light = new BlockLight(SIZE, SIZE, SIZE, blocks)
        const scratch = new BlockLight(SIZE, SIZE, SIZE, blocks)
        // Two waves, as the exhibit has: one stepped a ring at a time, one settled at once, each cutting across
        // the other's floods while they are still traveling.
        const slow = light.createWave()
        const fast = light.createWave()
        const spare = scratch.createWave()
        const rng = createRng(seed * 77)
        const placed: number[] = []
        for (let op = 0; op < 60; op++) {
            const wave = rng.next() < 0.5 ? slow : fast
            if (placed.length > 0 && rng.next() < 0.45) {
                const [cell] = placed.splice(rng.int(placed.length), 1)
                light.remove(cell ?? 0, wave)
            } else {
                // Near the middle, so the lights overlap.
                const cell = at(12 + rng.int(17), 12 + rng.int(17), 12 + rng.int(17))
                if (blocks[cell] === 0 && !placed.includes(cell)) {
                    light.place(cell, 6 + rng.int(10), wave)
                    placed.push(cell)
                }
            }
            light.settle(fast)
            for (let rings = rng.int(7); rings > 0; rings--) {
                light.step(slow)
            }
        }
        light.settle(slow)
        assert.equal(countWrongLevels(light, scratch, spare), 0, `seed ${seed}`)
    }
})

test('the result does not depend on the order the torches were placed in', () => {
    const blocks = rubble(11, 0.3)
    const cells = [at(15, 20, 20), at(22, 20, 20), at(20, 26, 21), at(25, 18, 14), at(18, 17, 24)].map((c) =>
        blocks.indexOf(0, c),
    )
    const forward = new BlockLight(SIZE, SIZE, SIZE, blocks)
    const backward = new BlockLight(SIZE, SIZE, SIZE, blocks)
    const wave = forward.createWave()
    cells.forEach((cell, n) => {
        forward.place(cell, 15 - n, wave)
        forward.settle(wave)
    })
    cells.toReversed().forEach((cell, n) => {
        backward.place(cell, 15 - (cells.length - 1 - n), wave)
        backward.settle(wave)
    })
    assert.deepEqual(forward.levels, backward.levels)
    // And with one placed and taken away again in the middle.
    backward.place(blocks.indexOf(0, at(20, 20, 20)), 15, wave)
    backward.settle(wave)
    backward.remove(blocks.indexOf(0, at(20, 20, 20)), wave)
    backward.settle(wave)
    assert.deepEqual(forward.levels, backward.levels)
})

test('clearing only the torch own cell leaves its glow: the bug', () => {
    const light = new BlockLight(SIZE, SIZE, SIZE, openAir())
    const scratch = new BlockLight(SIZE, SIZE, SIZE, openAir())
    const wave = light.createWave()
    light.place(at(20, 20, 20), 15, wave)
    light.settle(wave)
    light.removeByClearingItsCell(at(20, 20, 20))
    // Everything it lit but its own cell is still lit, by nothing.
    assert.equal(lit(light), 4088)
    assert.equal(countWrongLevels(light, scratch, scratch.createWave()), 4088)
})

test("in E6.8's hill a torch touches a few hundred to a few thousand cells of 196,608", () => {
    const density = new Float32Array(HILL_X * HILL_Y * HILL_Z)
    const blocks = new Uint8Array(density.length)
    fillHillDensity({ seed: 1, volumetric: true, scale: 12 }, density)
    fillHillBlocks(density, 0, blocks)
    const light = new BlockLight(HILL_X, HILL_Y, HILL_Z, blocks)
    const wave = light.createWave()
    let most = 0
    let tried = 0
    // Torches on cave floors: air with rock below and rock somewhere above.
    for (let x = 6; x < HILL_X; x += 9) {
        for (let z = 6; z < HILL_Z; z += 9) {
            for (let y = 2; y < HILL_Y - 12; y++) {
                const cell = hillIndex(x, y, z)
                const roofed = [2, 3, 4, 5, 6].some((up) => blocks[hillIndex(x, y + up, z)] !== 0)
                if (blocks[cell] !== 0 || blocks[hillIndex(x, y - 1, z)] === 0 || !roofed) {
                    continue
                }
                light.written = 0
                light.place(cell, 15, wave)
                light.settle(wave)
                most = Math.max(most, light.written)
                assert.ok(light.written >= 1 && light.written < 4089, `${light.written} cells`)
                light.remove(cell, wave)
                light.settle(wave)
                tried += 1
                break
            }
        }
    }
    assert.ok(tried >= 10, `${tried} torches tried`)
    assert.ok(most > 800, `the most one torch lit was ${most}`)
    assert.equal(lit(light), 0)
})
