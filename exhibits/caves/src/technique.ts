/**
 * E6.8 Caves: three-dimensional noise as density.
 *
 * E6.2 and E6.3 made terrain from a height: one number for each column, ground below it, air above. A height cannot
 * make an overhang, an arch or a cave, because every column is solid up to a point and empty after it. Ask a
 * different question instead: not "how high is the ground here?" but "is this point inside the rock?", for every
 * point in space.
 *
 *   density(x, y, z) = noise(x, y, z) - (y - floor) / falloff
 *   solid where density > threshold
 *
 * The noise is three-dimensional, so it can be high at one height and low just above it, and that is a ledge. The
 * second term pulls density down with height, so the world is mostly rock low down and mostly air high up; the
 * noise decides the shape in between. Switch the noise to two dimensions, the same at every height in a column, and
 * density falls steadily up every column: it crosses the threshold once, and the world is a height field again.
 *
 * Every block here comes from that one function, so the counts below can be checked on a computer with no screen.
 */
import {
    AIR,
    HILL_CHUNKS_X,
    HILL_CHUNKS_Y,
    HILL_CHUNKS_Z,
    HILL_X,
    HILL_Y,
    HILL_Z,
    PADDED_BLOCKS,
    copyHillChunk,
    fillHillBlocks,
    fillHillDensity,
    hillIndex,
} from '@cutaway/core'
import type { HillSettings } from '@cutaway/core'

/**
 * The function itself lives in `core` (hill.ts), since E6.15 Torchlight lights the same caves. Read it there: it is
 * the two lines above and a loop.
 */
export const WORLD_X = HILL_X
export const WORLD_Y = HILL_Y
export const WORLD_Z = HILL_Z
export const CHUNKS_X = HILL_CHUNKS_X
export const CHUNKS_Y = HILL_CHUNKS_Y
export const CHUNKS_Z = HILL_CHUNKS_Z
export { PADDED_BLOCKS }
export const worldIndex = hillIndex
export const fillDensity = fillHillDensity
export const fillBlocks = fillHillBlocks
export const copyChunk = copyHillChunk
export type CaveSettings = HillSettings

/** Solid blocks with air directly beneath them: what no height field can make. The headline. */
export function countOverhangs(blocks: Uint8Array): number {
    let count = 0
    for (let y = 1; y < WORLD_Y; y++) {
        for (let i = y * WORLD_X * WORLD_Z; i < (y + 1) * WORLD_X * WORLD_Z; i++) {
            if (blocks[i] !== AIR && blocks[i - WORLD_X * WORLD_Z] === AIR) {
                count += 1
            }
        }
    }
    return count
}

/**
 * Air no path through air connects to the sky: a sealed cave. A flood fill from every air block on the top layer and
 * the four sides (the diorama is cut open there, and that air is outside), through air, six ways. `seen` and `stack`
 * are scratch, one entry per block.
 */
export function countSealedAir(blocks: Uint8Array, seen: Uint8Array, stack: Int32Array): number {
    seen.fill(0)
    let top = 0
    const push = (i: number): void => {
        if (blocks[i] === AIR && seen[i] === 0) {
            seen[i] = 1
            stack[top++] = i
        }
    }
    for (let y = 0; y < WORLD_Y; y++) {
        for (let z = 0; z < WORLD_Z; z++) {
            for (let x = 0; x < WORLD_X; x++) {
                if (y === WORLD_Y - 1 || x === 0 || z === 0 || x === WORLD_X - 1 || z === WORLD_Z - 1) {
                    push(worldIndex(x, y, z))
                }
            }
        }
    }
    const layer = WORLD_X * WORLD_Z
    while (top > 0) {
        const i = stack[--top] ?? 0
        const x = i % WORLD_X
        const z = Math.floor(i / WORLD_X) % WORLD_Z
        const y = Math.floor(i / layer)
        if (x > 0) {
            push(i - 1)
        }
        if (x < WORLD_X - 1) {
            push(i + 1)
        }
        if (z > 0) {
            push(i - WORLD_X)
        }
        if (z < WORLD_Z - 1) {
            push(i + WORLD_X)
        }
        if (y > 0) {
            push(i - layer)
        }
        if (y < WORLD_Y - 1) {
            push(i + layer)
        }
    }
    let sealed = 0
    for (let i = 0; i < blocks.length; i++) {
        sealed += blocks[i] === AIR && seen[i] === 0 ? 1 : 0
    }
    return sealed
}

/** Threshold steps for the slider: higher is less rock, more cave. */
export const THRESHOLD_STEPS = [-0.4, -0.3, -0.2, -0.1, 0, 0.1, 0.2, 0.3] as const
export const DEFAULT_THRESHOLD = 0
/** Noise scale steps for the slider, in blocks across the coarsest cell. */
export const SCALE_STEPS = [8, 10, 12, 16, 20, 24] as const
export const DEFAULT_SCALE = 12
