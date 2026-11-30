import { AdditiveBlending, BufferAttribute, BufferGeometry, DoubleSide, DynamicDrawUsage, Mesh } from 'three'
import { vec4 } from 'three/tsl'
import { MeshBasicNodeMaterial } from 'three/webgpu'

import { PALETTE } from '@cutaway/core'

import { swatch } from './stage.tsl.ts'

/** Faces of a frustum from its 8 corners (near ring 0..3, far ring 4..7): four sides and the far cap. */
const INDICES = [0, 4, 5, 0, 5, 1, 1, 5, 6, 1, 6, 2, 2, 6, 7, 2, 7, 3, 3, 7, 4, 3, 4, 0, 4, 6, 5, 4, 7, 6]

/**
 * The culling camera's frustum as a faint glowing volume. Lives on layer 1, so only the
 * observer sees it. Pair it with `DebugDraw.frustum` for the edges.
 */
export class FrustumVolume {
    readonly object: Mesh
    readonly #positions = new BufferAttribute(new Float32Array(24), 3)
    readonly #material = new MeshBasicNodeMaterial()

    constructor() {
        const geometry = new BufferGeometry()
        this.#positions.setUsage(DynamicDrawUsage)
        geometry.setAttribute('position', this.#positions)
        geometry.setIndex(INDICES)
        this.#material.colorNode = vec4(swatch(PALETTE.frustum.hex).mul(0.03), 1)
        this.#material.blending = AdditiveBlending
        this.#material.transparent = true
        this.#material.depthWrite = false
        this.#material.side = DoubleSide
        this.#material.fog = false
        this.object = new Mesh(geometry, this.#material)
        this.object.name = 'frustum-volume'
        this.object.frustumCulled = false
        this.object.renderOrder = 8
        this.object.layers.set(1)
    }

    /** `corners` is the 8 xyz triples from `DebugDraw.frustumCorners`. */
    update(corners: Float32Array): void {
        this.#positions.array.set(corners)
        this.#positions.needsUpdate = true
    }

    dispose(): void {
        this.object.geometry.dispose()
        this.#material.dispose()
    }
}
