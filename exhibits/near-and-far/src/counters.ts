/**
 * What the compute pass counts, word by word, and the script's side of each number: the same counts made on the
 * CPU to check the GPU's against, and the window that turns a running total of swaps into "in the last second".
 * Headless: the kernel that writes these words is in near-and-far.tsl.ts.
 */
import { CUT_BOUNDS_STRIDE, CUT_CLUSTER_STRIDE, CUT_CLUSTER_TRIANGLES, CUT_LEVEL } from '@cutaway/core'

import { DRAWN, clusterVerdict } from './technique.ts'
import type { CutCounts, CutView } from './technique.ts'

// ---------------------------------------------------------------------------------------------------------------
// The counters buffer: u32 words, written by the kernel with atomic adds, read back once a frame.
// ---------------------------------------------------------------------------------------------------------------

/** Clusters in each of the three lists. These three are the lists' own numbers (gfx's `CLUSTER_LIST_`), in order. */
export const COUNT_DRAWN = 0
export const COUNT_OUTSIDE = 1
export const COUNT_FACING_AWAY = 2
/** Real triangles in the drawn clusters: the headline. */
export const COUNT_TRIANGLES = 3
/** Triangles one level for the whole island would draw from here: counted every frame, whatever the switch says. */
export const COUNT_ONE_LEVEL = 4
/** Clusters whose own sphere and whose group's sphere disagree. Counted only while groups do not switch together. */
export const COUNT_OUT_OF_STEP = 5
/**
 * Clusters drawn that were not chosen the frame before, added up since the exhibit was mounted and never set back
 * to zero: a read-back that is skipped loses no swap, because the next one still holds the total.
 */
export const COUNT_SWAPS = 6
/** The first of one word per level of the hierarchy: triangles drawn from that level. */
export const COUNT_LEVELS = 7

/** How many words the buffer has for a hierarchy of `levels` levels. */
export function counterWords(levels: number): number {
    return COUNT_LEVELS + levels
}

/** How many levels the drawn triangles come from: the level words that are not zero. */
export function levelsDrawn(words: Uint32Array, levels: number): number {
    let drawn = 0
    for (let level = 0; level < levels; level++) {
        drawn += (words[COUNT_LEVELS + level] ?? 0) > 0 ? 1 : 0
    }
    return drawn
}

// ---------------------------------------------------------------------------------------------------------------
// The self-check: the CPU's counts for the same camera, and how far the GPU's are from them.
// ---------------------------------------------------------------------------------------------------------------

/** Triangles drawn from each level, by the rule on the CPU, into `out` (one word a level). */
export function countLevelTriangles(
    bounds: Float32Array,
    clusters: Uint32Array,
    count: number,
    view: CutView,
    out: Uint32Array,
): Uint32Array {
    out.fill(0)
    for (let c = 0; c < count; c++) {
        if (clusterVerdict(bounds, c, view) === DRAWN) {
            const level = bounds[c * CUT_BOUNDS_STRIDE + CUT_LEVEL] ?? 0
            out[level] = (out[level] ?? 0) + (clusters[c * CUT_CLUSTER_STRIDE + CUT_CLUSTER_TRIANGLES] ?? 0)
        }
    }
    return out
}

/**
 * How far the GPU's words are from the CPU's counts: the differences of every counter the two share, added up.
 * Every counter and not only the headline, because a cluster in the wrong list, or one counted on the wrong level,
 * can leave the headline as it was. Swaps are not compared: the CPU keeps no last frame to count them from.
 */
export function disagreement(gpu: Uint32Array, cpu: CutCounts, cpuLevels: Uint32Array): number {
    let total =
        Math.abs((gpu[COUNT_DRAWN] ?? 0) - cpu.drawn) +
        Math.abs((gpu[COUNT_OUTSIDE] ?? 0) - cpu.outside) +
        Math.abs((gpu[COUNT_FACING_AWAY] ?? 0) - cpu.facingAway) +
        Math.abs((gpu[COUNT_TRIANGLES] ?? 0) - cpu.triangles) +
        Math.abs((gpu[COUNT_ONE_LEVEL] ?? 0) - cpu.oneLevelTriangles) +
        Math.abs((gpu[COUNT_OUT_OF_STEP] ?? 0) - cpu.outOfStep)
    for (let level = 0; level < cpuLevels.length; level++) {
        total += Math.abs((gpu[COUNT_LEVELS + level] ?? 0) - (cpuLevels[level] ?? 0))
    }
    return total
}

// ---------------------------------------------------------------------------------------------------------------
// Swaps in the last second
// ---------------------------------------------------------------------------------------------------------------

/**
 * "Swapped in the last second". The GPU keeps a running total; `read` takes the total as each read-back brings it
 * and `step`, once per fixed step of the clock, closes that step's share. The sum is over the last `steps` steps:
 * simulated time, so a paused or slowed clock stretches the second with it. Nothing is allocated after this call.
 */
export function createSwapWindow(steps: number) {
    const ring = new Uint32Array(steps)
    let head = 0
    let sum = 0
    let pending = 0
    let lastTotal = 0
    return {
        /** A read-back's total. It is a u32 that wraps, and the difference of two wraps the same way. */
        read(total: number): void {
            pending += (total - lastTotal) >>> 0
            lastTotal = total
        },
        /** One fixed step has passed: what was read during it replaces the oldest step in the window. */
        step(): void {
            sum += pending - (ring[head] ?? 0)
            ring[head] = pending
            head = (head + 1) % steps
            pending = 0
        },
        /** Swaps in the window, the step still open included. */
        get sum(): number {
            return sum + pending
        },
    }
}

export type SwapWindow = ReturnType<typeof createSwapWindow>
