import { DataTexture, DataUtils, ExtrudeGeometry, HalfFloatType, LinearFilter, Mesh, RGFormat, Shape } from 'three'
import type { MeshBasicNodeMaterial } from 'three/webgpu'

import { GRID_H, GRID_W, LAND_H_M, LAND_W_M } from '@cutaway/sim'
import type { Track } from '@cutaway/sim'

import { createLandMaterial } from './driver-land.tsl.ts'
import type { StageUniforms } from './stage.tsl.ts'

const CORNER_M = 12
const THICK_M = 5

/** The land's shape: a slab with round corners, its top at y = 0 and centered on the origin. */
export function createLandSlab(): ExtrudeGeometry {
    const w = LAND_W_M / 2
    const h = LAND_H_M / 2
    const outline = new Shape()
    outline.moveTo(-w + CORNER_M, -h)
    outline.lineTo(w - CORNER_M, -h)
    outline.quadraticCurveTo(w, -h, w, -h + CORNER_M)
    outline.lineTo(w, h - CORNER_M)
    outline.quadraticCurveTo(w, h, w - CORNER_M, h)
    outline.lineTo(-w + CORNER_M, h)
    outline.quadraticCurveTo(-w, h, -w, h - CORNER_M)
    outline.lineTo(-w, -h + CORNER_M)
    outline.quadraticCurveTo(-w, -h, -w + CORNER_M, -h)
    const geometry = new ExtrudeGeometry(outline, { depth: THICK_M, bevelEnabled: false, curveSegments: 6 })
    // Drawn lying down: the outline's y becomes z, and the slab hangs below y = 0.
    geometry.rotateX(Math.PI / 2)
    return geometry
}

/**
 * The Learning wing's one place: a slab of grass with a road on it. The road is not a mesh. It is drawn from the
 * grid of distances that the drivers' sensors read (`sim/track.ts`), so what you see is exactly what they feel, and a
 * new track is a new texture.
 */
export class DriverLand {
    readonly object: Mesh
    readonly #texels = new Uint16Array(GRID_W * GRID_H * 2)
    readonly #texture: DataTexture
    readonly #material: MeshBasicNodeMaterial
    readonly #lengthM: { value: number }

    constructor(stage: StageUniforms) {
        this.#texture = new DataTexture(this.#texels, GRID_W, GRID_H, RGFormat, HalfFloatType)
        this.#texture.minFilter = LinearFilter
        this.#texture.magFilter = LinearFilter
        this.#texture.generateMipmaps = false
        const { material, lengthM } = createLandMaterial(stage, this.#texture)
        this.#material = material
        this.#lengthM = lengthM

        const geometry = createLandSlab()
        this.object = new Mesh(geometry, this.#material)
        this.object.name = 'driver-land'
        this.object.frustumCulled = false
        this.object.matrixAutoUpdate = false
        this.object.updateMatrix()
    }

    setTrack(track: Track): void {
        for (let i = 0; i < this.#texels.length; i++) {
            this.#texels[i] = DataUtils.toHalfFloat(track.grid[i] ?? 0)
        }
        this.#lengthM.value = track.lengthM
        this.#texture.needsUpdate = true
    }

    /** Plain grass, for a new road to be drawn on. */
    clear(): void {
        this.#texels.fill(DataUtils.toHalfFloat(-GRID_W))
        this.#texture.needsUpdate = true
    }

    dispose(): void {
        this.object.geometry.dispose()
        this.#material.dispose()
        this.#texture.dispose()
    }
}
