import type { Material, Mesh } from 'three'

import { TOWN_KINDS, computeTownBounds, scatterTown } from '@cutaway/core'
import type { LodObjects, Town, TownBounds } from '@cutaway/core'
import { LodInstances, buildTownInstances, createTownGround, loadKitLods } from '@cutaway/gfx'
import type { KitLods } from '@cutaway/gfx'
import type { ExhibitContext } from '@cutaway/kit'

/** The first eight kinds of the town are its buildings. */
const BUILDING_KINDS = 8

export interface FarScene {
    readonly town: Town
    readonly bounds: TownBounds
    readonly objects: LodObjects
    readonly lods: KitLods
    readonly instances: LodInstances
    readonly ground: Mesh
    /** The building the flight starts in front of: the one nearest the middle of the town's +z edge. */
    readonly focus: number
    /** A few buildings further and further into the town from the focus, to label under the Lens. */
    readonly samples: readonly number[]
    dispose: () => void
}

/** Scatter the town and hand it to the renderer, every object with its chain of levels. */
export async function buildFarScene(ctx: ExhibitContext, count: number): Promise<FarScene> {
    const { gfx } = ctx
    const lods = await loadKitLods(ctx.assetsUrl, gfx.artKit, ctx.signal)
    const town = scatterTown(ctx.seed, count)
    const bounds = computeTownBounds(
        town,
        TOWN_KINDS.map((name) => gfx.artKit.model(name)),
    )
    const { data } = buildTownInstances(town, bounds, gfx.artKit)
    const objects: LodObjects = { count: town.count, center: bounds.center, scale: town.scale, kind: town.kind }
    const instances = new LodInstances({
        kit: gfx.artKit,
        lods,
        stage: gfx.stage,
        kinds: TOWN_KINDS,
        data,
        objects,
        dropWhenTiny: true,
    })
    const ground = createTownGround(gfx.stage, town)
    gfx.scene.add(ground, instances.object)

    const halfW = (town.layout.blocksX * town.layout.pitchX) / 2
    const halfD = (town.layout.blocksZ * town.layout.pitchZ) / 2
    gfx.stage.islandRadiusM.value = Math.hypot(halfW, halfD) * 1.02

    // Buildings come first in the placement, so the first run of indices is all of them.
    const buildings = town.kindStart[BUILDING_KINDS] ?? 0
    const nearest = (x: number, z: number): number => {
        let best = 0
        let bestD = Infinity
        for (let i = 0; i < buildings; i++) {
            const d = Math.hypot((town.x[i] ?? 0) - x, (town.z[i] ?? 0) - z)
            if (d < bestD) {
                bestD = d
                best = i
            }
        }
        return best
    }
    const focus = nearest(0, halfD)
    const focusZ = town.z[focus] ?? 0
    const samples = [...new Set([0, 9, 22, 45, 85, 140].map((back) => nearest(town.x[focus] ?? 0, focusZ - back)))]

    return {
        town,
        bounds,
        objects,
        lods,
        instances,
        ground,
        focus,
        samples,
        dispose() {
            gfx.scene.remove(ground, instances.object)
            instances.dispose()
            lods.dispose()
            ground.geometry.dispose()
            const material: Material | Material[] = ground.material
            if (!Array.isArray(material)) {
                material.dispose()
            }
        },
    }
}
