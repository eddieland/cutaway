import { fractalNoise2, valueNoise2 } from './noise.ts'
import { writeKitSwatchUv } from './palette.ts'
import type { KitSwatch } from './palette.ts'

/**
 * The block world, as a function. E6.3 Blocks is the exhibit that teaches it; the world and the
 * way a chunk is filled moved here when E6.4 Bigger Quads needed the same chunks, and E3.6
 * Infinite generates them without end.
 *
 * A voxel world is a grid of blocks, each solid or air. Nothing is stored: what a block is
 * follows from the seed and its position (E6.1), through E6.2's terrain. The world is cut into
 * chunks of 32 x 32 x 32 blocks so it can be built a piece at a time, each piece alone.
 */

/** Blocks along one side of a chunk. */
export const CHUNK = 32
/** A chunk's blocks are stored with a border one block deep, so every block has all six neighbors. */
export const PADDED = CHUNK + 2

export const AIR = 0
export const GRASS = 1
export const EARTH = 2
export const ROCK = 3
export const SAND = 4
export const SNOW = 5
/** Grass of another shade, in patches. It is here so that flat ground is not all one color (E6.4). */
export const MOSS = 6
/** Cut stone, which no terrain makes: what E6.16's structures are built of. */
export const MASONRY = 7

/** The height of the ground where E6.2's field is zero, and of the shore, in blocks. */
export const GROUND_LEVEL = 32
const SHORE_LEVEL = 27
const SNOW_LEVEL = 43
/** How strong each octave of the terrain is beside the one before it, unless a caller says otherwise. */
export const TERRAIN_GAIN = 0.5

/**
 * The height of the ground at a column of blocks: E6.2's terrain, six octaves, asked about one
 * point instead of filled into a grid. `gain` is E6.2's roughness: how much of each finer octave
 * is added. Higher is craggier.
 */
export function surfaceHeight(seed: number, x: number, z: number, gain = TERRAIN_GAIN): number {
    return Math.floor(GROUND_LEVEL + 9 * fractalNoise2(seed, x / 64, z / 64, 6, gain))
}

/**
 * The block that lies on top of a column whose surface is at `surface`: sand by the shore, snow
 * on the heights, and between them grass, with patches of moss from a second, slower noise.
 */
function topBlock(seed: number, x: number, z: number, surface: number): number {
    if (surface <= SHORE_LEVEL) {
        return SAND
    }
    if (surface >= SNOW_LEVEL) {
        return SNOW
    }
    return valueNoise2(seed + 104_729, x / 9, z / 9) > 0.6 ? MOSS : GRASS
}

/** What a block is, given how far below the surface it sits. Nothing here is stored: E6.1's lesson. */
function blockInColumn(y: number, surface: number, top: number): number {
    if (y >= surface) {
        return AIR
    }
    if (y === surface - 1) {
        return top
    }
    return y >= surface - 4 ? EARTH : ROCK
}

/** The block at any position in the world, straight from the function. */
export function blockAt(seed: number, x: number, y: number, z: number, gain = TERRAIN_GAIN): number {
    const surface = surfaceHeight(seed, x, z, gain)
    return blockInColumn(y, surface, topBlock(seed, x, z, surface))
}

/** Where block (x, y, z) of a chunk, each from -1 to CHUNK, sits in its padded array. */
export function paddedIndex(x: number, y: number, z: number): number {
    return (y + 1) * PADDED * PADDED + (z + 1) * PADDED + (x + 1)
}

/**
 * Fill one chunk, border included.
 *
 * `out` has room for PADDED cubed blocks. Chunk (cx, cy, cz) starts at block
 * (cx * CHUNK, cy * CHUNK, cz * CHUNK) of the world. The border, one block beyond each side,
 * belongs to the neighboring chunks. It is not fetched from them: it is computed from the
 * same function, which is what lets every chunk be built alone, in any order, on any thread.
 * Returns how many of the chunk's own blocks are solid.
 */
export function fillChunk(
    seed: number,
    cx: number,
    cy: number,
    cz: number,
    out: Uint8Array,
    gain = TERRAIN_GAIN,
): number {
    let solid = 0
    for (let z = -1; z <= CHUNK; z++) {
        for (let x = -1; x <= CHUNK; x++) {
            const surface = surfaceHeight(seed, cx * CHUNK + x, cz * CHUNK + z, gain)
            const top = topBlock(seed, cx * CHUNK + x, cz * CHUNK + z, surface)
            const own = x >= 0 && x < CHUNK && z >= 0 && z < CHUNK
            for (let y = -1; y <= CHUNK; y++) {
                const block = blockInColumn(cy * CHUNK + y, surface, top)
                out[paddedIndex(x, y, z)] = block
                if (block !== AIR && own && y >= 0 && y < CHUNK) {
                    solid += 1
                }
            }
        }
    }
    return solid
}

/**
 * Lay the player's edits over the function's answer. E6.3 Blocks is the exhibit that teaches it; it moved here when
 * E6.17 Only What Changed laid edits over a generated column.
 *
 * `edits` is a list of (x, y, z, block) in world blocks: a dug block is AIR, a placed one is
 * whatever was placed. Any that fall inside this chunk or its border are written in. Returns
 * the change in the chunk's own count of solid blocks.
 */
export function applyEdits(blocks: Uint8Array, cx: number, cy: number, cz: number, edits: Int32Array): number {
    let change = 0
    for (let e = 0; e + 3 < edits.length; e += 4) {
        const x = (edits[e] ?? 0) - cx * CHUNK
        const y = (edits[e + 1] ?? 0) - cy * CHUNK
        const z = (edits[e + 2] ?? 0) - cz * CHUNK
        if (x < -1 || y < -1 || z < -1 || x > CHUNK || y > CHUNK || z > CHUNK) {
            continue
        }
        const at = paddedIndex(x, y, z)
        const block = edits[e + 3] ?? AIR
        const own = x >= 0 && y >= 0 && z >= 0 && x < CHUNK && y < CHUNK && z < CHUNK
        if (own) {
            change += Number(block !== AIR) - Number(blocks[at] !== AIR)
        }
        blocks[at] = block
    }
    return change
}

/**
 * The six faces of a block: which way each looks, and its four corners, counterclockwise seen
 * from outside. In the order +x, -x, +y, -y, +z, -z, so face `f` looks along axis `f >> 1`.
 */
export const VOXEL_FACES = [
    { n: [1, 0, 0], corners: [1, 0, 1, 1, 0, 0, 1, 1, 0, 1, 1, 1] },
    { n: [-1, 0, 0], corners: [0, 0, 0, 0, 0, 1, 0, 1, 1, 0, 1, 0] },
    { n: [0, 1, 0], corners: [0, 1, 1, 1, 1, 1, 1, 1, 0, 0, 1, 0] },
    { n: [0, -1, 0], corners: [0, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1] },
    { n: [0, 0, 1], corners: [0, 0, 1, 1, 0, 1, 1, 1, 1, 0, 1, 1] },
    { n: [0, 0, -1], corners: [1, 0, 0, 0, 0, 0, 0, 1, 0, 1, 1, 0] },
] as const
/** The face that looks up. */
export const VOXEL_FACE_TOP = 2

/** Each block's color, as a place in the kit's palette texture (D17): on top, and on its sides. */
const COLORS: readonly (readonly [top: KitSwatch, side: KitSwatch, shade: number])[] = [
    ['grass', 'grass', 0.4],
    ['grass', 'earth', 0.4],
    ['earth', 'earth', 0.55],
    ['rock', 'rock', 0.45],
    ['sand', 'sand', 0.25],
    ['white', 'white', 0.15],
    ['olive', 'earth', 0.62],
    ['stone', 'stone', 0.5],
]
/** Two UV pairs per block kind: the top's, then the sides'. Use `blockUvAt` to find one. */
export const BLOCK_UV = new Float32Array(COLORS.length * 4)
COLORS.forEach(([top, side, shade], block) => {
    writeKitSwatchUv(BLOCK_UV, block * 4, top, shade)
    writeKitSwatchUv(BLOCK_UV, block * 4 + 2, side, shade)
})

/** Where in `BLOCK_UV` the color of face `face` of a block of kind `block` starts. */
export function blockUvAt(block: number, face: number): number {
    return block * 4 + (face === VOXEL_FACE_TOP ? 0 : 2)
}
