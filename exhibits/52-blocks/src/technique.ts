/**
 * E52 Blocks: the technique.
 *
 * A voxel world is a grid of blocks, each solid or air. Drawn naively, every solid block is a
 * cube: six faces, twelve triangles. But a face between two solid blocks can never be seen:
 * there is rock on both sides of it. Underground, that is every face. So the mesher asks one
 * question of each face of each block: "is the block on the other side of this face air?"
 * and builds the face only if it is. What is left is the surface, a thin shell around a
 * world that is, as far as the GPU knows, hollow.
 *
 * The world is cut into chunks of 32 x 32 x 32 blocks so that it can be built, and rebuilt
 * after an edit, a piece at a time. Each chunk is meshed in a worker.
 *
 * Blocks live in a flat array, one byte each. A note on `!`: TypeScript cannot prove a
 * typed-array index is in range, so reads are marked with `!`. It means "this index exists"
 * and costs nothing at run time.
 */
import { AIR, BLOCK_UV, CHUNK, VOXEL_FACES, blockUvAt, paddedIndex } from '@cutaway/core'

/**
 * Steps 0 and 1 began in this file and moved to `packages/core/src/voxel.ts` when E53 Bigger
 * Quads needed the same chunks. Read them there before the steps below:
 *
 *   surfaceHeight(seed, x, z)            Step 0. The height of the ground at a column of
 *                                        blocks: E51's terrain, asked about one point.
 *   fillChunk(seed, cx, cy, cz, out)     Step 1. One chunk's blocks, with a border one block
 *                                        deep all round. The border is not fetched from the
 *                                        neighbouring chunks: it is computed from the same
 *                                        function, so every chunk can be built alone.
 */
export {
    AIR,
    CHUNK,
    EARTH,
    GRASS,
    GROUND_LEVEL,
    PADDED,
    ROCK,
    blockAt,
    fillChunk,
    paddedIndex,
    surfaceHeight,
} from '@cutaway/core'

/**
 * Step 2. Lay the player's edits over the function's answer.
 *
 * `edits` is a list of (x, y, z, block) in world blocks: a dug block is AIR, a placed one is
 * whatever was placed. Any that fall inside this chunk or its border are written in. Returns
 * the change in the chunk's own count of solid blocks.
 */
export function applyEdits(blocks: Uint8Array, cx: number, cy: number, cz: number, edits: Int32Array): number {
    let change = 0
    for (let e = 0; e < edits.length; e += 4) {
        const x = edits[e]! - cx * CHUNK
        const y = edits[e + 1]! - cy * CHUNK
        const z = edits[e + 2]! - cz * CHUNK
        if (x < -1 || y < -1 || z < -1 || x > CHUNK || y > CHUNK || z > CHUNK) {
            continue
        }
        const at = paddedIndex(x, y, z)
        const own = x >= 0 && y >= 0 && z >= 0 && x < CHUNK && y < CHUNK && z < CHUNK
        if (own) {
            change += Number(edits[e + 3]! !== AIR) - Number(blocks[at]! !== AIR)
        }
        blocks[at] = edits[e + 3]!
    }
    return change
}

/** A chunk's surface as triangles: four corners and two triangles per face. */
export interface ChunkMesh {
    readonly positions: Float32Array<ArrayBuffer>
    readonly normals: Float32Array<ArrayBuffer>
    readonly uvs: Float32Array<ArrayBuffer>
    readonly indices: Uint32Array<ArrayBuffer>
    readonly faces: number
}

/**
 * Step 3. The question.
 *
 * For one block of the chunk, which of its six faces must be built? Look at the block on the
 * other side of each. If that block is air, the face can be seen, so it is built. If it is
 * solid, nobody will ever see the face, and it is skipped. That one test is the whole
 * technique. The answer comes back as six bits, one per face.
 *
 * The border filled in step 1 means the look-up never leaves the array, and a face on the
 * chunk's edge is judged against the real block beyond it. So no face is built twice by two
 * neighbouring chunks, and none is missed.
 *
 * `everyFace` is the break-it switch: all six faces of every solid block, which is what
 * drawing "a cube per block" means.
 */
export function facesToBuild(blocks: Uint8Array, x: number, y: number, z: number, everyFace: boolean): number {
    if (blocks[paddedIndex(x, y, z)] === AIR) {
        return 0 // air has no faces
    }
    let bits = 0
    for (let f = 0; f < 6; f++) {
        const n = VOXEL_FACES[f]!.n
        const neighbour = blocks[paddedIndex(x + n[0], y + n[1], z + n[2])]!
        if (neighbour === AIR || everyFace) {
            bits |= 1 << f
        }
    }
    return bits
}

/** Write face `f` of the block at (x, y, z), in world blocks, as rectangle number `face` of the mesh. */
function writeFace(mesh: ChunkMesh, face: number, f: number, block: number, x: number, y: number, z: number): void {
    const { n, corners } = VOXEL_FACES[f]!
    const uv = blockUvAt(block, f)
    for (let c = 0; c < 4; c++) {
        const v = face * 4 + c
        mesh.positions[v * 3] = x + corners[c * 3]!
        mesh.positions[v * 3 + 1] = y + corners[c * 3 + 1]!
        mesh.positions[v * 3 + 2] = z + corners[c * 3 + 2]!
        mesh.normals[v * 3] = n[0]
        mesh.normals[v * 3 + 1] = n[1]
        mesh.normals[v * 3 + 2] = n[2]
        mesh.uvs[v * 2] = BLOCK_UV[uv]!
        mesh.uvs[v * 2 + 1] = BLOCK_UV[uv + 1]!
    }
    // Two triangles across the rectangle's four corners.
    const first = face * 4
    mesh.indices.set([first, first + 1, first + 2, first, first + 2, first + 3], face * 6)
}

/**
 * Step 4. The mesher: ask the question of every block, and build what it says.
 *
 * It goes over the chunk twice: once to count the faces, so the arrays can be made exactly
 * the right size, and once to fill them. (originX, originY, originZ) is the chunk's corner in
 * the world, so the mesh needs no transform.
 */
export function meshChunk(
    blocks: Uint8Array,
    originX: number,
    originY: number,
    originZ: number,
    everyFace: boolean,
): ChunkMesh {
    let faces = 0
    for (let i = 0; i < CHUNK ** 3; i++) {
        let bits = facesToBuild(
            blocks,
            i % CHUNK,
            Math.floor(i / (CHUNK * CHUNK)),
            Math.floor(i / CHUNK) % CHUNK,
            everyFace,
        )
        for (; bits !== 0; bits >>= 1) {
            faces += bits & 1
        }
    }
    const mesh: ChunkMesh = {
        positions: new Float32Array(faces * 12),
        normals: new Float32Array(faces * 12),
        uvs: new Float32Array(faces * 8),
        indices: new Uint32Array(faces * 6),
        faces,
    }
    let face = 0
    for (let i = 0; i < CHUNK ** 3; i++) {
        const x = i % CHUNK
        const y = Math.floor(i / (CHUNK * CHUNK))
        const z = Math.floor(i / CHUNK) % CHUNK
        const bits = facesToBuild(blocks, x, y, z, everyFace)
        for (let f = 0; f < 6; f++) {
            if ((bits >> f) & 1) {
                writeFace(mesh, face++, f, blocks[paddedIndex(x, y, z)]!, originX + x, originY + y, originZ + z)
            }
        }
    }
    return mesh
}
