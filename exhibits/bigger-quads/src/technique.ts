/**
 * E6.4 Bigger Quads: greedy meshing.
 *
 * E6.3 draws a voxel world as its surface: one square, two triangles, for every face that
 * touches air. On a hillside that is the right answer. On flat ground it is a grid of
 * identical squares, and nothing about the picture needs the grid: a hundred squares side by
 * side, all the same color and facing the same way, are one rectangle.
 *
 * Greedy meshing finds those rectangles. The rule is reusable (E3.6 Infinite builds every chunk
 * with it), so it lives in a package, and that is the page to read first:
 * packages/core/src/greedy.ts. It is short. In brief, for each direction and each layer:
 *
 *   buildFaceMask   a 32 x 32 sheet: which cells have a visible face, and of which block
 *   mergeMask       cover the sheet with rectangles: start at the first uncovered cell, grow
 *                   right while the cells look the same, grow down while the whole row does,
 *                   cross the rectangle off, repeat
 *
 * This file is the exhibit's half: turning the rectangles into triangles, and the counts that
 * show what was saved. A note on `!`: TypeScript cannot prove a typed-array index is in range,
 * so reads are marked with `!`. It means "this index exists" and costs nothing at run time.
 */
import {
    BLOCK_UV,
    QUAD_STRIDE,
    VOXEL_FACES,
    blockUvAt,
    countTJunctions,
    greedyQuads,
    writeQuadCorners,
} from '@cutaway/core'
import type { QuadList } from '@cutaway/core'

export interface MeshSettings {
    /** The break-it switch. Off: every face is its own quad, which is E6.3's mesh. */
    readonly greedy: boolean
    /** Play. On: faces of different blocks merge too, and the rectangle takes one color. */
    readonly mergeColors: boolean
}

/** A chunk's surface as triangles: four corners and two triangles per quad. */
export interface QuadMesh {
    readonly positions: Float32Array<ArrayBuffer>
    readonly normals: Float32Array<ArrayBuffer>
    readonly uvs: Float32Array<ArrayBuffer>
    /**
     * Four numbers per corner, for the Lens: where the corner is inside its own quad (two
     * numbers, in blocks) and how big the quad is (two more). The fragment shader reads them
     * to know how far it is from the quad's edge, and draws the outline there.
     */
    readonly rects: Float32Array<ArrayBuffer>
    readonly indices: Uint32Array<ArrayBuffer>
    /** Rectangles in this mesh. Two triangles and four vertices each. */
    readonly quads: number
    /** Unit faces those rectangles cover: the quads E6.3 would have built. */
    readonly faces: number
    /** Corners that sit part-way along another quad's edge: where a crack can show. */
    readonly tJunctions: number
}

/** Where each corner of a quad sits inside it, as fractions of its width and height. */
const OUTWARD_CORNERS = [0, 0, 1, 0, 1, 1, 0, 1] as const
const INWARD_CORNERS = [0, 0, 0, 1, 1, 1, 1, 0] as const

/**
 * Mesh one chunk. `blocks` is the padded chunk that `fillChunk` leaves (E6.3, step 1), and
 * (originX, originY, originZ) is the chunk's corner in the world, so the mesh needs no
 * transform. `scratch` is a quad list to work in; a worker keeps one and reuses it.
 */
export function meshChunkQuads(
    blocks: Uint8Array,
    originX: number,
    originY: number,
    originZ: number,
    settings: MeshSettings,
    scratch: QuadList,
): QuadMesh {
    // The technique: every layer in every direction, masked and merged.
    scratch.clear()
    const faces = greedyQuads(blocks, settings.greedy, settings.mergeColors, scratch)
    const quads = scratch.count
    const data = scratch.data

    const mesh: QuadMesh = {
        positions: new Float32Array(quads * 12),
        normals: new Float32Array(quads * 12),
        uvs: new Float32Array(quads * 8),
        rects: new Float32Array(quads * 16),
        indices: new Uint32Array(quads * 6),
        quads,
        faces,
        tJunctions: countTJunctions(data, quads),
    }
    for (let q = 0; q < quads; q++) {
        const face = data[q * QUAD_STRIDE]!
        const w = data[q * QUAD_STRIDE + 4]!
        const h = data[q * QUAD_STRIDE + 5]!
        const block = data[q * QUAD_STRIDE + 6]!
        // Four corners, however large the rectangle: this is the saving.
        writeQuadCorners(data, q, originX, originY, originZ, mesh.positions, q * 12)
        const n = VOXEL_FACES[face]!.n
        // One color for the whole quad. That is why only faces of the same block may merge.
        const uv = blockUvAt(block, face)
        const corners = (face & 1) === 0 ? OUTWARD_CORNERS : INWARD_CORNERS
        for (let c = 0; c < 4; c++) {
            const v = q * 4 + c
            mesh.normals[v * 3] = n[0]
            mesh.normals[v * 3 + 1] = n[1]
            mesh.normals[v * 3 + 2] = n[2]
            mesh.uvs[v * 2] = BLOCK_UV[uv]!
            mesh.uvs[v * 2 + 1] = BLOCK_UV[uv + 1]!
            mesh.rects[v * 4] = corners[c * 2]! * w
            mesh.rects[v * 4 + 1] = corners[c * 2 + 1]! * h
            mesh.rects[v * 4 + 2] = w
            mesh.rects[v * 4 + 3] = h
        }
        // Two triangles across the rectangle's four corners.
        const first = q * 4
        mesh.indices.set([first, first + 1, first + 2, first, first + 2, first + 3], q * 6)
    }
    return mesh
}
