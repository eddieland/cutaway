import {
    BoxGeometry,
    BufferAttribute,
    BufferGeometry,
    Data3DTexture,
    Group,
    Mesh,
    NearestFilter,
    PlaneGeometry,
    RedFormat,
    UnsignedByteType,
} from 'three'

import {
    CHUNK,
    HILL_CHUNKS_X,
    HILL_CHUNKS_Y,
    HILL_CHUNKS_Z,
    HILL_X,
    HILL_Y,
    HILL_Z,
    PADDED_BLOCKS,
    QuadList,
    copyHillChunk,
    greedyQuads,
} from '@cutaway/core'
import { buildQuadGeometry } from '@cutaway/gfx'
import type { ExhibitGfx } from '@cutaway/kit'

import { createCut, createFlameMaterial, createRockMaterial, createSliceMaterial } from './scene.tsl.ts'
import type { Cut } from './scene.tsl.ts'
import { CELLS, MAX_TORCHES } from './technique.ts'

export interface TorchScene {
    readonly cut: Cut
    /** One byte a cell, as `packTexels` writes them. Write here, then call `commitLevels`. */
    readonly texels: Uint8Array
    /** Mesh the hill again from its blocks. Returns the quads built. */
    rebuild: (blocks: Uint8Array) => number
    /** Send the texels to the GPU: the whole of what a changed light costs the picture. */
    commitLevels: () => void
    /** Draw a flame in each of the first `count` cells of `cells`. */
    setTorches: (cells: Int32Array, count: number) => void
    /** Put the lantern at a point in the hill, or hide it. */
    setLantern: (x: number, y: number, z: number, shown: boolean) => void
    setSlice: (sliceZ: number) => void
    dispose: () => void
}

const FLAME = 0.36
/** The eight corners of a flame's box round the middle of its cell, and the twelve triangles between them. */
const BOX_CORNERS = [0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0, 0, 0, 1, 1, 0, 1, 1, 1, 1, 0, 1, 1]
const BOX_TRIANGLES = [
    0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7, 0, 1, 5, 0, 5, 4, 3, 6, 2, 3, 7, 6, 0, 4, 7, 0, 7, 3, 1, 2, 6, 1, 6, 5,
]

/** E6.8's hill by night: one mesh a chunk, the levels as a 3D texture, the flames, and the Lens's slice. */
export function buildTorchlight(gfx: ExhibitGfx): TorchScene {
    const cut = createCut()
    const texels = new Uint8Array(CELLS)
    // Width is the hill's x, height its z and depth its y: the order the cells are stored in.
    const levels = new Data3DTexture(texels, HILL_X, HILL_Z, HILL_Y)
    levels.name = 'torchlight-light-levels'
    levels.format = RedFormat
    levels.type = UnsignedByteType
    levels.minFilter = NearestFilter
    levels.magFilter = NearestFilter
    levels.unpackAlignment = 1
    levels.needsUpdate = true

    const material = createRockMaterial(gfx.stage, gfx.artKit.texture, levels, cut)
    const group = new Group()
    group.name = 'torchlight-chunks'
    gfx.scene.add(group)
    const meshes: Mesh[] = []
    const chunk = new Uint8Array(PADDED_BLOCKS)
    const quads = new QuadList()

    const sliceGeometry = new PlaneGeometry(HILL_X, HILL_Y)
    sliceGeometry.translate(HILL_X / 2, HILL_Y / 2, 0)
    const sliceMaterial = createSliceMaterial(gfx.stage, levels, cut)
    const slice = new Mesh(sliceGeometry, sliceMaterial)
    slice.name = 'torchlight-level-slice'
    slice.frustumCulled = false
    gfx.scene.add(slice)

    // Every torch's flame in one mesh: eight corners each, moved when a torch is placed or taken.
    const flamePositions = new Float32Array(MAX_TORCHES * 24)
    const flameIndices = new Uint16Array(MAX_TORCHES * 36)
    for (let t = 0; t < MAX_TORCHES; t++) {
        for (let n = 0; n < 36; n++) {
            flameIndices[t * 36 + n] = t * 8 + (BOX_TRIANGLES[n] ?? 0)
        }
    }
    const flameGeometry = new BufferGeometry()
    const flameAttribute = new BufferAttribute(flamePositions, 3)
    flameGeometry.setAttribute('position', flameAttribute)
    flameGeometry.setIndex(new BufferAttribute(flameIndices, 1))
    flameGeometry.setDrawRange(0, 0)
    const flameMaterial = createFlameMaterial(gfx.stage, cut, 0xffc26a)
    const flames = new Mesh(flameGeometry, flameMaterial)
    flames.name = 'torchlight-torches'
    flames.frustumCulled = false
    flames.matrixAutoUpdate = false
    gfx.scene.add(flames)

    const lanternGeometry = new BoxGeometry(0.5, 0.5, 0.5)
    const lanternMaterial = createFlameMaterial(gfx.stage, cut, 0xfff3d0)
    const lantern = new Mesh(lanternGeometry, lanternMaterial)
    lantern.name = 'torchlight-lantern'
    lantern.frustumCulled = false
    gfx.scene.add(lantern)

    return {
        cut,
        texels,
        rebuild(blocks) {
            let built = 0
            let m = 0
            for (let cy = 0; cy < HILL_CHUNKS_Y; cy++) {
                for (let cz = 0; cz < HILL_CHUNKS_Z; cz++) {
                    for (let cx = 0; cx < HILL_CHUNKS_X; cx++) {
                        copyHillChunk(blocks, cx, cy, cz, chunk)
                        quads.clear()
                        greedyQuads(chunk, true, false, quads)
                        const geometry = buildQuadGeometry(quads, cx * CHUNK, cy * CHUNK, cz * CHUNK)
                        built += quads.count
                        let mesh = meshes[m]
                        if (mesh === undefined) {
                            mesh = new Mesh(geometry ?? new BufferGeometry(), material)
                            mesh.name = `torchlight-chunk-${cx}-${cy}-${cz}`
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
        commitLevels() {
            levels.needsUpdate = true
        },
        setTorches(cells, count) {
            for (let t = 0; t < count; t++) {
                const cell = cells[t] ?? 0
                const x = (cell % HILL_X) + 0.5 - FLAME / 2
                const z = (Math.floor(cell / HILL_X) % HILL_Z) + 0.5 - FLAME / 2
                const y = Math.floor(cell / (HILL_X * HILL_Z)) + 0.5 - FLAME / 2
                for (let corner = 0; corner < 8; corner++) {
                    const at = t * 24 + corner * 3
                    flamePositions[at] = x + (BOX_CORNERS[corner * 3] ?? 0) * FLAME
                    flamePositions[at + 1] = y + (BOX_CORNERS[corner * 3 + 1] ?? 0) * FLAME
                    flamePositions[at + 2] = z + (BOX_CORNERS[corner * 3 + 2] ?? 0) * FLAME
                }
            }
            flameAttribute.needsUpdate = true
            flameGeometry.setDrawRange(0, count * 36)
        },
        setLantern(x, y, z, shown) {
            lantern.position.set(x, y, z)
            lantern.visible = shown
        },
        setSlice(sliceZ) {
            // The plane stands in the middle of the layer of cells it shows.
            slice.position.z = sliceZ + 0.5
            cut.sliceZ.value = sliceZ + 0.5
        },
        dispose() {
            gfx.scene.remove(group, slice, flames, lantern)
            for (const mesh of meshes) {
                mesh.geometry.dispose()
            }
            material.dispose()
            sliceGeometry.dispose()
            sliceMaterial.dispose()
            flameGeometry.dispose()
            flameMaterial.dispose()
            lanternGeometry.dispose()
            lanternMaterial.dispose()
            levels.dispose()
        },
    }
}
