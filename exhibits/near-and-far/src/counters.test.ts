import assert from 'node:assert/strict'
import { test } from 'node:test'

import { CUT_CLUSTER_STRIDE, CUT_CLUSTER_TRIANGLES, CUT_NO_PARENT_ERROR_M, CUT_NO_PARENT_LEVEL } from '@cutaway/core'
import { CLUSTER_LIST_DRAWN, CLUSTER_LIST_FACING_AWAY, CLUSTER_LIST_OUTSIDE } from '@cutaway/gfx'

import {
    COUNT_DRAWN,
    COUNT_FACING_AWAY,
    COUNT_LEVELS,
    COUNT_ONE_LEVEL,
    COUNT_OUTSIDE,
    COUNT_OUT_OF_STEP,
    COUNT_SWAPS,
    COUNT_TRIANGLES,
    countLevelTriangles,
    counterWords,
    createSwapWindow,
    disagreement,
    levelsDrawn,
} from './counters.ts'
import { DRAWN, FACING_AWAY, OUTSIDE, countClusters } from './technique.ts'
import type { CutCounts, CutView } from './technique.ts'

const LEVELS = 4

test("the first three counters are the three lists, in the lists' order and the verdicts'", () => {
    // The kernel counts a list's clusters at the word with the list's own number.
    assert.deepEqual(
        [COUNT_DRAWN, COUNT_OUTSIDE, COUNT_FACING_AWAY],
        [CLUSTER_LIST_DRAWN, CLUSTER_LIST_OUTSIDE, CLUSTER_LIST_FACING_AWAY],
    )
    assert.deepEqual([COUNT_DRAWN, COUNT_OUTSIDE, COUNT_FACING_AWAY], [DRAWN, OUTSIDE, FACING_AWAY])
})

test('every counter has a word of its own, and the levels come last, one word each', () => {
    const fixed = [
        COUNT_DRAWN,
        COUNT_OUTSIDE,
        COUNT_FACING_AWAY,
        COUNT_TRIANGLES,
        COUNT_ONE_LEVEL,
        COUNT_OUT_OF_STEP,
        COUNT_SWAPS,
    ]
    assert.equal(new Set(fixed).size, fixed.length)
    assert.equal(Math.max(...fixed), COUNT_LEVELS - 1)
    assert.equal(counterWords(14), COUNT_LEVELS + 14)
})

test('the levels in a frame are the level words that hold triangles', () => {
    const words = new Uint32Array(counterWords(LEVELS))
    assert.equal(levelsDrawn(words, LEVELS), 0)
    words[COUNT_LEVELS] = 640
    words[COUNT_LEVELS + 2] = 1
    // Other counters are not levels, however large.
    words[COUNT_TRIANGLES] = 641
    words[COUNT_SWAPS] = 9
    assert.equal(levelsDrawn(words, LEVELS), 2)
})

/** One cluster's twenty floats: a tight sphere, a cone that never culls, group spheres, no error, and its levels. */
function lanes(center: readonly number[], level: number, parentLevel: number): number[] {
    return [...center, 1, 0, 1, 0, 1, ...center, 1, ...center, 3, 0, CUT_NO_PARENT_ERROR_M, level, parentLevel]
}

/** A box of a frustum, |x|, |y|, |z| <= 5, as six inward planes. */
const BOX = new Float32Array([1, 0, 0, 5, -1, 0, 0, 5, 0, 1, 0, 5, 0, -1, 0, 5, 0, 0, 1, 5, 0, 0, -1, 5])

// Five clusters by hand. With one level for the whole mesh, level 1 is clusters 1, 2 and 4; cluster 4 is outside.
const bounds = new Float32Array([
    ...lanes([0, 0, 0], 0, 1),
    ...lanes([1, 0, 0], 0, 2),
    ...lanes([0, 0, 1], 1, 2),
    ...lanes([0, 0, 2], 2, CUT_NO_PARENT_LEVEL),
    ...lanes([20, 0, 0], 1, 3),
])
const TRIANGLES = [64, 10, 7, 30, 50]
const clusters = new Uint32Array(TRIANGLES.length * CUT_CLUSTER_STRIDE)
TRIANGLES.forEach((triangles, c) => {
    clusters[c * CUT_CLUSTER_STRIDE + CUT_CLUSTER_TRIANGLES] = triangles
})
const oneLevel = (level: number): CutView => ({
    planes: BOX,
    eye: new Float32Array([0, 4, 0]),
    scale: 1000,
    levelPerPart: false,
    together: true,
    level,
})
const noCounts = (): CutCounts => ({
    drawn: 0,
    outside: 0,
    facingAway: 0,
    triangles: 0,
    levels: 0,
    oneLevelTriangles: 0,
    outOfStep: 0,
})

test("triangles are counted on the level of the cluster they come from, and only a drawn cluster's", () => {
    const levels = new Uint32Array(LEVELS).fill(99)
    countLevelTriangles(bounds, clusters, TRIANGLES.length, oneLevel(1), levels)
    // Cluster 1 was made at level 0 and lasts to level 2; cluster 2 is level 1's own; cluster 4 is culled.
    assert.deepEqual([...levels], [10, 7, 0, 0])
    countLevelTriangles(bounds, clusters, TRIANGLES.length, oneLevel(0), levels)
    assert.deepEqual([...levels], [74, 0, 0, 0])
    // The levels add up to the headline, and their number is the count of levels.
    for (const level of [0, 1, 2, 3]) {
        const view = oneLevel(level)
        const counts = countClusters(bounds, clusters, TRIANGLES.length, view, noCounts())
        countLevelTriangles(bounds, clusters, TRIANGLES.length, view, levels)
        assert.equal(
            levels.reduce((sum, triangles) => sum + triangles, 0),
            counts.triangles,
        )
        assert.equal(levels.filter((triangles) => triangles > 0).length, counts.levels)
    }
})

/** The words a GPU that agreed with `cpu` and `cpuLevels` would hand back. */
function wordsFor(cpu: CutCounts, cpuLevels: Uint32Array): Uint32Array {
    const words = new Uint32Array(counterWords(cpuLevels.length))
    words[COUNT_DRAWN] = cpu.drawn
    words[COUNT_OUTSIDE] = cpu.outside
    words[COUNT_FACING_AWAY] = cpu.facingAway
    words[COUNT_TRIANGLES] = cpu.triangles
    words[COUNT_ONE_LEVEL] = cpu.oneLevelTriangles
    words[COUNT_OUT_OF_STEP] = cpu.outOfStep
    words.set(cpuLevels, COUNT_LEVELS)
    return words
}

test('the GPU disagrees by the differences of every counter added up, and swaps are not compared', () => {
    const view = oneLevel(1)
    const cpu = countClusters(bounds, clusters, TRIANGLES.length, view, noCounts())
    const cpuLevels = countLevelTriangles(bounds, clusters, TRIANGLES.length, view, new Uint32Array(LEVELS))
    assert.deepEqual([cpu.drawn, cpu.outside, cpu.triangles, cpu.oneLevelTriangles], [2, 1, 17, 17])
    const agreed = wordsFor(cpu, cpuLevels)
    assert.equal(disagreement(agreed, cpu, cpuLevels), 0)
    agreed[COUNT_SWAPS] = 1234
    assert.equal(disagreement(agreed, cpu, cpuLevels), 0)

    // Each counter by itself, off by one more than the last, either way.
    const compared = [
        COUNT_DRAWN,
        COUNT_OUTSIDE,
        COUNT_FACING_AWAY,
        COUNT_TRIANGLES,
        COUNT_ONE_LEVEL,
        COUNT_OUT_OF_STEP,
        COUNT_LEVELS,
        COUNT_LEVELS + LEVELS - 1,
    ]
    compared.forEach((word, k) => {
        const off = wordsFor(cpu, cpuLevels)
        off[word] = (off[word] ?? 0) + k + 1
        assert.equal(disagreement(off, cpu, cpuLevels), k + 1)
    })
    // A cluster in the wrong list leaves the headline alone and still shows: one too many outside, one too few
    // facing away would be 2.
    const moved = wordsFor(cpu, cpuLevels)
    moved[COUNT_OUTSIDE] = cpu.outside - 1
    moved[COUNT_FACING_AWAY] = cpu.facingAway + 1
    assert.equal(disagreement(moved, cpu, cpuLevels), 2)
    // And a triangle counted on the wrong level, with the total right.
    const wrongLevel = wordsFor(cpu, cpuLevels)
    wrongLevel[COUNT_LEVELS] = (wrongLevel[COUNT_LEVELS] ?? 0) - 7
    wrongLevel[COUNT_LEVELS + 3] = 7
    assert.equal(disagreement(wrongLevel, cpu, cpuLevels), 14)
})

test('swaps in the last second: a running total becomes a sum over the last steps of the clock', () => {
    const window = createSwapWindow(3)
    assert.equal(window.sum, 0)
    // The first frame counts nothing, so the first total read is 0.
    window.read(0)
    window.step()
    assert.equal(window.sum, 0)
    // Five swaps arrive during a step: they show at once, and stay for three steps.
    window.read(5)
    assert.equal(window.sum, 5)
    window.step()
    window.read(7)
    window.step()
    assert.equal(window.sum, 7)
    window.step()
    assert.equal(window.sum, 7)
    // The step that held the five is the oldest now: one more step and it is gone.
    window.step()
    assert.equal(window.sum, 2)
    window.step()
    assert.equal(window.sum, 0)
})

test('a camera that stops reads the same total again and again, and a second later counts nothing', () => {
    const window = createSwapWindow(60)
    // It moved, and 400 clusters swapped; then it stood still.
    window.read(400)
    for (let step = 0; step < 60; step++) {
        window.step()
        window.read(400)
        assert.equal(window.sum, 400)
    }
    window.step()
    assert.equal(window.sum, 0)
})

test('read-backs that come less often than steps, or more often, lose no swap and count none twice', () => {
    const window = createSwapWindow(60)
    let total = 0
    for (let step = 0; step < 30; step++) {
        // Three swaps a step on the GPU; the script hears of them every fourth step only.
        total += 3
        if (step % 4 === 3) {
            window.read(total)
        }
        window.step()
    }
    // The last read was at the 28th step: 28 steps' worth.
    assert.equal(window.sum, 84)
    window.read(total)
    window.read(total)
    assert.equal(window.sum, 90)
})

test("the GPU's total is a u32 that wraps, and the window counts across the wrap", () => {
    const window = createSwapWindow(4)
    window.read(0xffff_fffe)
    // Long enough for that first total to leave the window.
    for (let step = 0; step < 5; step++) {
        window.step()
    }
    assert.equal(window.sum, 0)
    window.read(3)
    assert.equal(window.sum, 5)
})
