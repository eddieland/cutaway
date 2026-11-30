import { Mesh, PlaneGeometry } from 'three'

import { TOWN_KINDS } from '@cutaway/core'
import type { Placement, Town, TownBounds } from '@cutaway/core'

import { INSTANCE_STRIDE } from './instances.ts'
import type { InstanceRun } from './instances.ts'
import type { ArtKit, KitModel } from './kit-assets.ts'
import type { StageUniforms } from './stage.tsl.ts'
import { createTownGroundMaterial } from './town.tsl.ts'

/**
 * Turn placed objects into the instance data and per-model runs an `InstanceSet` wants.
 * `models[k]` is the model for kind k; `sway[k]` is how strongly that kind sways.
 */
export function buildInstances(
    placement: Placement,
    bounds: TownBounds,
    models: readonly KitModel[],
    sway: readonly number[] = [],
): { data: Float32Array; runs: InstanceRun[] } {
    const data = new Float32Array(placement.count * INSTANCE_STRIDE)
    for (let i = 0; i < placement.count; i++) {
        const kind = placement.kind[i] ?? 0
        const at = i * INSTANCE_STRIDE
        data[at] = placement.x[i] ?? 0
        data[at + 1] = bounds.groundY[i] ?? 0
        data[at + 2] = placement.z[i] ?? 0
        data[at + 3] = placement.scale[i] ?? 1
        data[at + 4] = placement.yawRad[i] ?? 0
        data[at + 5] = sway[kind] ?? 0
        data[at + 6] = kind
    }
    const runs = models.map((model, kind) => {
        const start = placement.kindStart[kind] ?? 0
        return { model, start, count: (placement.kindStart[kind + 1] ?? start) - start }
    })
    return { data, runs }
}

/** `buildInstances` for the shared town: its kinds, and only the vegetation sways. */
export function buildTownInstances(
    town: Town,
    bounds: TownBounds,
    kit: ArtKit,
): { data: Float32Array; runs: InstanceRun[] } {
    return buildInstances(
        town,
        bounds,
        TOWN_KINDS.map((name) => kit.model(name)),
        TOWN_KINDS.map((name) => (name === 'bush' ? 0.16 : 0)),
    )
}

/** One big quad under the town. Dispose its geometry and material when done. */
export function createTownGround(stage: StageUniforms, town: Town): Mesh {
    const { layout } = town
    const size = Math.max(layout.blocksX * layout.pitchX, layout.blocksZ * layout.pitchZ) * 3
    const geometry = new PlaneGeometry(size, size)
    geometry.rotateX(-Math.PI / 2)
    const mesh = new Mesh(geometry, createTownGroundMaterial(stage, layout))
    mesh.name = 'town-ground'
    mesh.frustumCulled = false
    mesh.renderOrder = -1
    return mesh
}
