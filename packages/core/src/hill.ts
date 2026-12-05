/**
 * The hill of E6.8 Caves: three-dimensional noise as density. E6.8 is the exhibit that teaches it, and its
 * `technique.ts` says why; the hill moved here when E6.15 Torchlight needed the same caves to light.
 *
 *   density(x, y, z) = noise(x, y, z) - (y - floor) / falloff
 *   solid where density > threshold
 */
import { fractalNoise2, fractalNoise3 } from './noise.ts'
import { AIR, CHUNK, GRASS, MOSS, PADDED, ROCK, paddedIndex } from './voxel.ts'

/** The diorama: this many blocks wide, high and deep. Two chunks by two, and two high. */
export const HILL_X = 64
export const HILL_Y = 48
export const HILL_Z = 64
const FLOOR_Y = 24
const FALLOFF = 24
const OCTAVES = 3
const GAIN = 0.5

export interface HillSettings {
    readonly seed: number
    /** Break it: off, the noise is two-dimensional and the world is a height field. */
    readonly volumetric: boolean
    /** Blocks across one cell of the coarsest noise. */
    readonly scale: number
}

/** Index of block (x, y, z) in the world's arrays: y slowest, so a layer is contiguous. */
export function hillIndex(x: number, y: number, z: number): number {
    return (y * HILL_Z + z) * HILL_X + x
}

/** The density at the center of every block of the world, into `out`. */
export function fillHillDensity(settings: HillSettings, out: Float32Array): void {
    const { seed, volumetric, scale } = settings
    for (let y = 0; y < HILL_Y; y++) {
        const pull = (y - FLOOR_Y) / FALLOFF
        for (let z = 0; z < HILL_Z; z++) {
            for (let x = 0; x < HILL_X; x++) {
                const noise = volumetric
                    ? fractalNoise3(seed, x / scale, y / scale, z / scale, OCTAVES, GAIN)
                    : fractalNoise2(seed, x / scale, z / scale, OCTAVES, GAIN)
                out[hillIndex(x, y, z)] = noise - pull
            }
        }
    }
}

/**
 * Blocks from density: solid above the threshold. A solid block with air above is grass; one with air below, the
 * roof of a hollow, is moss; the rest is rock. The bottom layer is always rock, so nothing floats off the stage.
 * Returns the number of solid blocks.
 */
export function fillHillBlocks(density: Float32Array, threshold: number, out: Uint8Array): number {
    let solid = 0
    for (let y = 0; y < HILL_Y; y++) {
        for (let z = 0; z < HILL_Z; z++) {
            for (let x = 0; x < HILL_X; x++) {
                const at = hillIndex(x, y, z)
                const isSolid = y === 0 || (density[at] ?? 0) > threshold
                if (!isSolid) {
                    out[at] = AIR
                    continue
                }
                solid += 1
                const above = y + 1 < HILL_Y && (density[hillIndex(x, y + 1, z)] ?? 0) > threshold
                const below = y === 0 || y === 1 || (density[hillIndex(x, y - 1, z)] ?? 0) > threshold
                out[at] = above ? (below ? ROCK : MOSS) : GRASS
            }
        }
    }
    return solid
}

/**
 * Copy chunk (cx, cy, cz) of the world, with its one-block border, into a padded chunk for the mesher. Outside the
 * world is air: the diorama is cut open on every side, which is where its caves can be seen.
 */
export function copyHillChunk(blocks: Uint8Array, cx: number, cy: number, cz: number, out: Uint8Array): void {
    for (let y = -1; y <= CHUNK; y++) {
        for (let z = -1; z <= CHUNK; z++) {
            for (let x = -1; x <= CHUNK; x++) {
                const wx = cx * CHUNK + x
                const wy = cy * CHUNK + y
                const wz = cz * CHUNK + z
                const inside = wx >= 0 && wy >= 0 && wz >= 0 && wx < HILL_X && wy < HILL_Y && wz < HILL_Z
                out[paddedIndex(x, y, z)] = inside ? (blocks[hillIndex(wx, wy, wz)] ?? AIR) : AIR
            }
        }
    }
}

/** Chunks along each axis, and the size of a padded chunk. */
export const HILL_CHUNKS_X = Math.ceil(HILL_X / CHUNK)
export const HILL_CHUNKS_Y = Math.ceil(HILL_Y / CHUNK)
export const HILL_CHUNKS_Z = Math.ceil(HILL_Z / CHUNK)
export const PADDED_BLOCKS = PADDED ** 3
