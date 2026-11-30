import { BufferAttribute, BufferGeometry, DynamicDrawUsage, Mesh, PlaneGeometry } from 'three'
import type { Texture } from 'three'

import { TILE_M } from '@cutaway/core'
import type { DungeonMesh } from '@cutaway/core'

import { createDungeonMaterial, createSlabMaterial } from './dungeon.tsl.ts'
import type { StageUniforms } from './stage.tsl.ts'

/**
 * A generated dungeon on screen: one mesh, one draw, and a slab under it.
 *
 * The mesh arrives as runs of indices, one run per room, corridor or door. What is drawn is
 * whatever runs were last copied into the index buffer, so culling here is the same move as
 * the slot list for instances (D12): write a shorter list. three's own culling is off.
 */
export class DungeonView {
    readonly object: Mesh
    readonly slab: Mesh

    readonly #material: ReturnType<typeof createDungeonMaterial>
    #geometry = new BufferGeometry()
    #mesh: DungeonMesh | null = null
    #index: BufferAttribute | null = null

    constructor(stage: StageUniforms, palette: Texture, widthTiles: number, heightTiles: number) {
        this.#material = createDungeonMaterial(stage, palette)
        this.object = new Mesh(this.#geometry, this.#material.material)
        this.object.name = 'dungeon'
        // Rule 4: three is the canvas, not the lesson. What is drawn is decided by `drawRuns`.
        this.object.frustumCulled = false
        this.object.matrixAutoUpdate = false

        const slabGeometry = new PlaneGeometry(widthTiles * TILE_M, heightTiles * TILE_M)
        slabGeometry.rotateX(-Math.PI / 2)
        this.slab = new Mesh(slabGeometry, createSlabMaterial(stage))
        this.slab.name = 'dungeon-slab'
        this.slab.frustumCulled = false
        this.slab.position.y = -0.02
        this.slab.updateMatrix()
        this.slab.matrixAutoUpdate = false
        this.slab.renderOrder = -1
    }

    /** Replace the dungeon. Every room and corridor is drawn, and no door, until `drawRuns` says otherwise. */
    show(mesh: DungeonMesh): void {
        this.#geometry.dispose()
        this.#geometry = new BufferGeometry()
        this.#geometry.setAttribute('position', new BufferAttribute(mesh.positions, 3))
        this.#geometry.setAttribute('normal', new BufferAttribute(mesh.normals, 3))
        this.#geometry.setAttribute('uv', new BufferAttribute(mesh.uvs, 2))
        this.#geometry.setAttribute('aux', new BufferAttribute(mesh.aux, 2))
        // The buffer that is drawn is a working copy: `mesh.indices` stays whole, to copy runs from.
        this.#index = new BufferAttribute(new Uint32Array(mesh.indices), 1)
        this.#index.setUsage(DynamicDrawUsage)
        this.#geometry.setIndex(this.#index)
        this.#geometry.setDrawRange(0, mesh.cellStart[mesh.cells] ?? 0)
        this.object.geometry = this.#geometry
        this.#mesh = mesh
    }

    /** 0..1: how far the dungeon has assembled. 1 is all of it. */
    setProgress(progress: number): void {
        this.#material.progress.value = progress
    }

    /**
     * Draw exactly the runs whose flag is set. `flags` has one byte per run: rooms, then
     * corridors, then doors. Returns the number of triangles that will be drawn. Call it when
     * the set changes, not every frame: it uploads the index list.
     */
    drawRuns(flags: Uint8Array): number {
        const mesh = this.#mesh
        const index = this.#index
        if (mesh === null || index === null) {
            return 0
        }
        const from = mesh.indices
        const to = index.array
        let written = 0
        for (let run = 0; run < mesh.cells + mesh.doors; run++) {
            if (flags[run] !== 1) {
                continue
            }
            const start = mesh.cellStart[run] ?? 0
            const end = mesh.cellStart[run + 1] ?? start
            to.set(from.subarray(start, end), written)
            written += end - start
        }
        this.#geometry.setDrawRange(0, written)
        index.clearUpdateRanges()
        index.addUpdateRange(0, written)
        index.needsUpdate = true
        return written / 3
    }

    dispose(): void {
        this.#geometry.dispose()
        this.#material.material.dispose()
        this.slab.geometry.dispose()
        const material = this.slab.material
        if (!Array.isArray(material)) {
            material.dispose()
        }
    }
}
