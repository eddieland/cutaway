import { CircleGeometry, Mesh } from 'three'

import { computeTownBounds } from '@cutaway/core'
import { InstanceSet, buildInstances } from '@cutaway/gfx'
import type { ExhibitGfx } from '@cutaway/kit'

import { createLawnMaterial } from './scene.tsl.ts'
import { MAX_DRAWS_PER_KIND, PARK_KINDS, PARK_RADIUS_M, scatterPark } from './technique.ts'

export interface ParkScene {
    readonly instances: InstanceSet
    dispose: () => void
}

/** Scatter the park and hand it to the renderer: three kinds of object, one instance set. */
export function buildParkScene(gfx: ExhibitGfx, seed: number): ParkScene {
    const park = scatterPark(seed)
    const models = PARK_KINDS.map((name) => gfx.artKit.model(name))
    const bounds = computeTownBounds(park, models)
    // Only the bushes sway.
    const { data, runs } = buildInstances(park, bounds, models, [0.16, 0, 0])
    const instances = new InstanceSet({
        kit: gfx.artKit,
        stage: gfx.stage,
        runs,
        data,
        // The many-meshes path, for comparison: each kind may be drawn in up to this many pieces.
        maxPieces: MAX_DRAWS_PER_KIND,
    })
    instances.object.name = 'draw-call-tax-park'

    const geometry = new CircleGeometry(PARK_RADIUS_M * 1.25, 64)
    geometry.rotateX(-Math.PI / 2)
    const material = createLawnMaterial(gfx.stage, PARK_RADIUS_M * 1.25)
    const lawn = new Mesh(geometry, material)
    lawn.name = 'draw-call-tax-lawn'
    lawn.frustumCulled = false
    lawn.renderOrder = -1
    gfx.scene.add(lawn, instances.object)
    gfx.stage.islandRadiusM.value = PARK_RADIUS_M * 1.3

    return {
        instances,
        dispose() {
            gfx.scene.remove(lawn, instances.object)
            instances.dispose()
            geometry.dispose()
            material.dispose()
            gfx.stage.islandRadiusM.value = 1e6
        },
    }
}
