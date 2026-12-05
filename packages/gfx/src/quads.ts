import { BufferAttribute, BufferGeometry } from 'three'

import { BLOCK_UV, QUAD_STRIDE, VOXEL_FACES, blockUvAt, writeQuadCorners } from '@cutaway/core'
import type { QuadList } from '@cutaway/core'

/**
 * Geometry for a chunk's quads, as `core`'s mesher lists them: four corners a quad, a flat normal, and a UV that
 * points at the block's swatch in the kit's palette. (ox, oy, oz) is the chunk's corner in the world. Returns null
 * for a chunk with nothing to draw. E6.8 and E6.15 mesh their hill with it, on the main thread.
 */
export function buildQuadGeometry(quads: QuadList, ox: number, oy: number, oz: number): BufferGeometry | null {
    const count = quads.count
    if (count === 0) {
        return null
    }
    const positions = new Float32Array(count * 12)
    const normals = new Float32Array(count * 12)
    const uvs = new Float32Array(count * 8)
    const indices = new Uint32Array(count * 6)
    for (let q = 0; q < count; q++) {
        const face = quads.data[q * QUAD_STRIDE] ?? 0
        const block = quads.data[q * QUAD_STRIDE + 6] ?? 0
        writeQuadCorners(quads.data, q, ox, oy, oz, positions, q * 12)
        const n = VOXEL_FACES[face]?.n ?? [0, 1, 0]
        const at = blockUvAt(block, face)
        for (let c = 0; c < 4; c++) {
            const v = q * 4 + c
            normals.set(n, v * 3)
            uvs[v * 2] = BLOCK_UV[at] ?? 0
            uvs[v * 2 + 1] = BLOCK_UV[at + 1] ?? 0
        }
        const first = q * 4
        indices.set([first, first + 1, first + 2, first, first + 2, first + 3], q * 6)
    }
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new BufferAttribute(positions, 3))
    geometry.setAttribute('normal', new BufferAttribute(normals, 3))
    geometry.setAttribute('uv', new BufferAttribute(uvs, 2))
    geometry.setIndex(new BufferAttribute(indices, 1))
    return geometry
}
