/**
 * E57 Caves: three-dimensional noise as density.
 *
 * E51 and E52 made terrain from a height: one number for each column, ground below it, air above. A height cannot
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
import { CHUNK, GRASS, MOSS, PADDED, ROCK, AIR, fractalNoise2, fractalNoise3, paddedIndex } from '@cutaway/core'

/** The diorama: this many blocks wide, high and deep. Two chunks by two, and two high. */
export const WORLD_X = 64
export const WORLD_Y = 48
export const WORLD_Z = 64
const FLOOR_Y = 24
const FALLOFF = 24
const OCTAVES = 3
const GAIN = 0.5

export interface CaveSettings {
    readonly seed: number
    /** Break it: off, the noise is two-dimensional and the world is a height field. */
    readonly volumetric: boolean
    /** Blocks across one cell of the coarsest noise. */
    readonly scale: number
}

/** Index of block (x, y, z) in the world's arrays: y slowest, so a layer is contiguous. */
export function worldIndex(x: number, y: number, z: number): number {
    return (y * WORLD_Z + z) * WORLD_X + x
}

/** The density at the centre of every block of the world, into `out`. */
export function fillDensity(settings: CaveSettings, out: Float32Array): void {
    const { seed, volumetric, scale } = settings
    for (let y = 0; y < WORLD_Y; y++) {
        const pull = (y - FLOOR_Y) / FALLOFF
        for (let z = 0; z < WORLD_Z; z++) {
            for (let x = 0; x < WORLD_X; x++) {
                const noise = volumetric
                    ? fractalNoise3(seed, x / scale, y / scale, z / scale, OCTAVES, GAIN)
                    : fractalNoise2(seed, x / scale, z / scale, OCTAVES, GAIN)
                out[worldIndex(x, y, z)] = noise - pull
            }
        }
    }
}

/**
 * Blocks from density: solid above the threshold. A solid block with air above is grass; one with air below, the
 * roof of a hollow, is moss; the rest is rock. The bottom layer is always rock, so nothing floats off the stage.
 * Returns the number of solid blocks.
 */
export function fillBlocks(density: Float32Array, threshold: number, out: Uint8Array): number {
    let solid = 0
    for (let y = 0; y < WORLD_Y; y++) {
        for (let z = 0; z < WORLD_Z; z++) {
            for (let x = 0; x < WORLD_X; x++) {
                const at = worldIndex(x, y, z)
                const isSolid = y === 0 || (density[at] ?? 0) > threshold
                if (!isSolid) {
                    out[at] = AIR
                    continue
                }
                solid += 1
                const above = y + 1 < WORLD_Y && (density[worldIndex(x, y + 1, z)] ?? 0) > threshold
                const below = y === 0 || y === 1 || (density[worldIndex(x, y - 1, z)] ?? 0) > threshold
                out[at] = above ? (below ? ROCK : MOSS) : GRASS
            }
        }
    }
    return solid
}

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

/**
 * Copy chunk (cx, cy, cz) of the world, with its one-block border, into a padded chunk for the mesher. Outside the
 * world is air: the diorama is cut open on every side, which is where its caves can be seen.
 */
export function copyChunk(blocks: Uint8Array, cx: number, cy: number, cz: number, out: Uint8Array): void {
    for (let y = -1; y <= CHUNK; y++) {
        for (let z = -1; z <= CHUNK; z++) {
            for (let x = -1; x <= CHUNK; x++) {
                const wx = cx * CHUNK + x
                const wy = cy * CHUNK + y
                const wz = cz * CHUNK + z
                const inside = wx >= 0 && wy >= 0 && wz >= 0 && wx < WORLD_X && wy < WORLD_Y && wz < WORLD_Z
                out[paddedIndex(x, y, z)] = inside ? (blocks[worldIndex(wx, wy, wz)] ?? AIR) : AIR
            }
        }
    }
}

/** Chunks along each axis, and the size of a padded chunk. */
export const CHUNKS_X = Math.ceil(WORLD_X / CHUNK)
export const CHUNKS_Y = Math.ceil(WORLD_Y / CHUNK)
export const CHUNKS_Z = Math.ceil(WORLD_Z / CHUNK)
export const PADDED_BLOCKS = PADDED ** 3

/** Threshold steps for the slider: higher is less rock, more cave. */
export const THRESHOLD_STEPS = [-0.4, -0.3, -0.2, -0.1, 0, 0.1, 0.2, 0.3] as const
export const DEFAULT_THRESHOLD = 0
/** Noise scale steps for the slider, in blocks across the coarsest cell. */
export const SCALE_STEPS = [8, 10, 12, 16, 20, 24] as const
export const DEFAULT_SCALE = 12
