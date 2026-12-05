import { Mesh, PlaneGeometry } from 'three'
import type { Material } from 'three'
import { positionWorld, vec3, vec4 } from 'three/tsl'
import { MeshBasicNodeMaterial } from 'three/webgpu'

import { PALETTE } from '@cutaway/core'
import { FrustumVolume, GpuCuller, fogged, lit, swatch } from '@cutaway/gfx'
import type { ExhibitGfx } from '@cutaway/kit'

import { createSieveMaterial, createStripMaterial } from './sieve.tsl.ts'
import type { StripMaterial } from './sieve.tsl.ts'
import { MAX_OBJECTS, SPACING_M, fieldSide, kindShape } from './technique.ts'
import type { KindShape } from './technique.ts'

/** The kit models the field is made of: small, so tens of thousands can be in view. 32, 20 and 72 triangles. */
export const KINDS = ['box_A', 'box_B', 'bush'] as const
/** How much bigger than the kit model each kind is drawn. */
const KIND_SCALE = [1.6, 1.8, 1.4] as const

export interface SieveScene {
    readonly culler: GpuCuller
    readonly shapes: readonly KindShape[]
    /** Triangles in one copy of each kind. */
    readonly triangles: readonly number[]
    readonly strip: StripMaterial
    readonly volume: FrustumVolume
    /** Size the ground to a field of this many objects. */
    fitGround: (count: number) => void
    dispose: () => void
}

export function buildSieveScene(gfx: ExhibitGfx): SieveScene {
    const models = KINDS.map((name) => gfx.artKit.model(name))
    const shapes = models.map((model, k) => kindShape(model.min, model.max, KIND_SCALE[k] ?? 1))
    const culler = new GpuCuller(
        MAX_OBJECTS,
        models.map((model) => model.geometry),
    )
    const materials: Material[] = []
    const draws = culler.geometries.map((geometry, kind) => {
        const material = createSieveMaterial(gfx.stage, culler.buffers, kind, gfx.artKit.texture)
        materials.push(material)
        const mesh = new Mesh(geometry, material)
        mesh.name = `the-sieve-${KINDS[kind] ?? 'kind'}-indirect`
        // Rule 4: three's culling stays off; the compute pass is the culling.
        mesh.frustumCulled = false
        // The real count is in the indirect arguments; this only tells three that the draw is instanced.
        mesh.count = culler.buffers.perKind
        return mesh
    })

    const groundGeometry = new PlaneGeometry(1, 1)
    groundGeometry.rotateX(-Math.PI / 2)
    const groundMaterial = new MeshBasicNodeMaterial()
    const groundColor = lit(gfx.stage, swatch(0x4a5a3c), vec3(0, 1, 0))
    groundMaterial.colorNode = vec4(fogged(gfx.stage, groundColor, positionWorld), 1)
    groundMaterial.fog = false
    materials.push(groundMaterial)
    const ground = new Mesh(groundGeometry, groundMaterial)
    ground.name = 'the-sieve-ground'
    ground.frustumCulled = false

    const strip = createStripMaterial(culler.buffers)
    materials.push(strip.material)
    const stripGeometry = new PlaneGeometry(1, 1)
    const stripMesh = new Mesh(stripGeometry, strip.material)
    stripMesh.name = 'the-sieve-survival-strip'
    stripMesh.frustumCulled = false
    stripMesh.renderOrder = 10

    const volume = new FrustumVolume()
    volume.object.name = 'the-sieve-frustum-volume'
    volume.object.visible = false

    gfx.scene.add(ground, ...draws, stripMesh, volume.object)
    const triangles = culler.geometries.map((geometry) => (geometry.index?.count ?? 0) / 3)

    return {
        culler,
        shapes,
        triangles,
        strip,
        volume,
        fitGround(count) {
            const size = (fieldSide(count) + 2) * SPACING_M
            ground.scale.set(size, 1, size)
            gfx.stage.islandRadiusM.value = 1e6
        },
        dispose() {
            gfx.scene.remove(ground, ...draws, stripMesh, volume.object)
            culler.dispose()
            groundGeometry.dispose()
            stripGeometry.dispose()
            volume.dispose()
            for (const material of materials) {
                material.dispose()
            }
        },
    }
}

/** The color of the plot's lines: green for the GPU path, the frustum's pale yellow (and dashed) for the CPU's. */
export const PLOT_GPU = PALETTE.drawn.hex
export const PLOT_CPU = PALETTE.frustum.hex
