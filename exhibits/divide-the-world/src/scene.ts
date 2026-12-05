import type { Material, Mesh } from 'three'

import { TOWN_KINDS } from '@cutaway/core'
import type { Town } from '@cutaway/core'
import { FrustumVolume, InstanceSet, buildTownInstances, createTownGround } from '@cutaway/gfx'
import type { ExhibitGfx } from '@cutaway/kit'

import type { TownResult } from './protocol.ts'

/**
 * The most objects drawn at once. The slot list, which is what is uploaded every frame, is
 * this long and no longer: with half a million objects in the world it is an eighth of them.
 */
export const DRAW_CAPACITY = 65_536

export interface DividedScene {
    readonly instances: InstanceSet
    readonly ground: Mesh
    /** The glowing pyramid shown in the observer's view. */
    readonly volume: FrustumVolume
    /** Half the town's footprint. */
    readonly halfW: number
    readonly halfD: number
    dispose: () => void
}

/** Hand the town the worker scattered to the renderer. The world is static: built once. */
export function buildDividedScene(gfx: ExhibitGfx, built: TownResult): DividedScene {
    const town: Town = {
        seed: built.seed,
        layout: built.layout,
        count: built.bounds.count,
        x: built.x,
        z: built.z,
        yawRad: built.yawRad,
        scale: built.scale,
        kind: built.kind,
        kindStart: built.kindStart,
    }
    const { data, runs } = buildTownInstances(town, built.bounds, gfx.artKit)
    const instances = new InstanceSet({
        kit: gfx.artKit,
        stage: gfx.stage,
        runs,
        data,
        slotCapacity: DRAW_CAPACITY,
    })
    instances.object.name = 'divide-the-world-town'
    const ground = createTownGround(gfx.stage, town)
    const volume = new FrustumVolume()
    volume.object.visible = false
    gfx.scene.add(ground, instances.object, volume.object)

    const halfW = (town.layout.blocksX * town.layout.pitchX) / 2
    const halfD = (town.layout.blocksZ * town.layout.pitchZ) / 2
    gfx.stage.islandRadiusM.value = Math.hypot(halfW, halfD) * 1.02

    return {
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
            gfx.stage.islandRadiusM.value = 1e6
        },
    }
}

/** How many kinds of object the town has: one draw call each. */
export const KIND_COUNT = TOWN_KINDS.length
