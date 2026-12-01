import {
    BufferAttribute,
    BufferGeometry,
    DataTexture,
    Group,
    LinearFilter,
    Mesh,
    PlaneGeometry,
    RedFormat,
    UnsignedByteType,
} from 'three'

import {
    BLOCK_UV,
    CHUNK,
    QUAD_STRIDE,
    QuadList,
    VOXEL_FACES,
    blockUvAt,
    greedyQuads,
    writeQuadCorners,
} from '@cutaway/core'
import type { ExhibitGfx } from '@cutaway/kit'

import { createCut, createRockMaterial, createSliceMaterial } from './scene.tsl.ts'
import type { Cut } from './scene.tsl.ts'
import {
    CHUNKS_X,
    CHUNKS_Y,
    CHUNKS_Z,
    PADDED_BLOCKS,
    WORLD_X,
    WORLD_Y,
    WORLD_Z,
    copyChunk,
    worldIndex,
} from './technique.ts'

export interface CaveScene {
    readonly cut: Cut
    /** Mesh the whole diorama again from its blocks. Returns the quads built. */
    rebuild: (blocks: Uint8Array) => number
    /** Write the density at the slice into the plane's texture, and move the plane there. */
    setSlice: (density: Float32Array, sliceZ: number) => void
    dispose: () => void
}

/** The diorama: one mesh per chunk, built with E53's greedy mesher from `core`, and the slice plane for the Lens. */
export function buildCaves(gfx: ExhibitGfx): CaveScene {
    const cut = createCut()
    const material = createRockMaterial(gfx.stage, gfx.artKit.texture, cut)
    const group = new Group()
    group.name = 'e57-chunks'
    gfx.scene.add(group)
    const meshes: Mesh[] = []
    const chunk = new Uint8Array(PADDED_BLOCKS)
    const quads = new QuadList()

    const field = new DataTexture(new Uint8Array(WORLD_X * WORLD_Y), WORLD_X, WORLD_Y, RedFormat, UnsignedByteType)
    field.name = 'e57-density-slice'
    field.magFilter = LinearFilter
    field.minFilter = LinearFilter
    field.needsUpdate = true
    const sliceGeometry = new PlaneGeometry(WORLD_X, WORLD_Y)
    sliceGeometry.translate(WORLD_X / 2, WORLD_Y / 2, 0)
    const sliceMaterial = createSliceMaterial(gfx.stage, field, cut)
    const slice = new Mesh(sliceGeometry, sliceMaterial)
    slice.name = 'e57-density-slice'
    slice.frustumCulled = false
    gfx.scene.add(slice)

    const meshChunk = (cx: number, cy: number, cz: number): BufferGeometry | null => {
        quads.clear()
        greedyQuads(chunk, true, false, quads)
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
            writeQuadCorners(quads.data, q, cx * CHUNK, cy * CHUNK, cz * CHUNK, positions, q * 12)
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

    return {
        cut,
        rebuild(blocks) {
            let built = 0
            let m = 0
            for (let cy = 0; cy < CHUNKS_Y; cy++) {
                for (let cz = 0; cz < CHUNKS_Z; cz++) {
                    for (let cx = 0; cx < CHUNKS_X; cx++) {
                        copyChunk(blocks, cx, cy, cz, chunk)
                        const geometry = meshChunk(cx, cy, cz)
                        built += quads.count
                        let mesh = meshes[m]
                        if (mesh === undefined) {
                            mesh = new Mesh(geometry ?? new BufferGeometry(), material)
                            mesh.name = `e57-chunk-${cx}-${cy}-${cz}`
                            // Culling is not this exhibit's lesson, and three's own is off.
                            mesh.frustumCulled = false
                            mesh.matrixAutoUpdate = false
                            meshes.push(mesh)
                            group.add(mesh)
                        } else {
                            mesh.geometry.dispose()
                            mesh.geometry = geometry ?? new BufferGeometry()
                        }
                        mesh.visible = geometry !== null
                        m += 1
                    }
                }
            }
            return built
        },
        setSlice(density, sliceZ) {
            const bytes = field.image.data
            const z = Math.min(WORLD_Z - 1, Math.max(0, Math.round(sliceZ)))
            for (let y = 0; y < WORLD_Y; y++) {
                for (let x = 0; x < WORLD_X; x++) {
                    const value = density[worldIndex(x, y, z)] ?? 0
                    if (bytes !== null) {
                        bytes[y * WORLD_X + x] = Math.max(0, Math.min(255, Math.round(((value + 1.5) / 3) * 255)))
                    }
                }
            }
            field.needsUpdate = true
            // The plane stands at the middle of the slice's blocks.
            slice.position.z = z + 0.5
            cut.sliceZ.value = z + 0.5
        },
        dispose() {
            gfx.scene.remove(group, slice)
            for (const mesh of meshes) {
                mesh.geometry.dispose()
            }
            material.dispose()
            sliceGeometry.dispose()
            sliceMaterial.dispose()
            field.dispose()
        },
    }
}
