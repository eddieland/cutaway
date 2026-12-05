import type { Material, Mesh } from 'three'

import { TOWN_KINDS, computeTownBounds, scatterTown } from '@cutaway/core'
import type { Town, TownBounds } from '@cutaway/core'
import { FrustumVolume, InstanceSet, buildTownInstances, createTownGround } from '@cutaway/gfx'
import type { ExhibitGfx } from '@cutaway/kit'

export interface TownScene {
    readonly town: Town
    readonly bounds: TownBounds
    readonly instances: InstanceSet
    readonly ground: Mesh
    /** The glowing pyramid shown while frozen. */
    readonly volume: FrustumVolume
    /** Half the town's footprint. */
    readonly halfW: number
    readonly halfD: number
    dispose: () => void
}

/** Scatter the town and hand it to the renderer. The world is static: built once. */
export function buildTownScene(gfx: ExhibitGfx, seed: number, count: number): TownScene {
    const town = scatterTown(seed, count)
    const boxes = TOWN_KINDS.map((name) => gfx.artKit.model(name))
    const bounds = computeTownBounds(town, boxes)
    const { data, runs } = buildTownInstances(town, bounds, gfx.artKit)
    const instances = new InstanceSet({
        kit: gfx.artKit,
        stage: gfx.stage,
        runs,
        data,
        ghosts: true,
    })
    const ground = createTownGround(gfx.stage, town)
    const volume = new FrustumVolume()
    volume.object.visible = false
    gfx.scene.add(ground, instances.object, volume.object)

    const halfW = (town.layout.blocksX * town.layout.pitchX) / 2
    const halfD = (town.layout.blocksZ * town.layout.pitchZ) / 2
    gfx.stage.islandRadiusM.value = Math.hypot(halfW, halfD) * 1.02

    return {
        town,
        bounds,
        instances,
        ground,
        volume,
        halfW,
        halfD,
        dispose() {
            gfx.scene.remove(ground, instances.object, volume.object)
            instances.dispose()
            volume.dispose()
            ground.geometry.dispose()
            const material: Material | Material[] = ground.material
            if (!Array.isArray(material)) {
                material.dispose()
            }
        },
    }
}
