import { BufferAttribute, BufferGeometry, Mesh } from 'three'
import type { Material } from 'three'

import { TOWN_KINDS, computeTownBounds, scatterTown } from '@cutaway/core'
import { InstanceSet, buildTownInstances, createTownGround } from '@cutaway/gfx'
import type { ExhibitGfx } from '@cutaway/kit'

import { createFogMaterial } from './scene.tsl.ts'
import { MAX_LAYERS } from './technique.ts'

/** Height of the lowest sheet of fog, and the gap between one sheet and the next. */
const FOG_BASE_M = 0.6
const FOG_GAP_M = 0.16

export interface FogScene {
    /** How far the town reaches from the origin. */
    readonly radiusM: number
    /** Draw this many sheets of fog, lowest first. */
    setLayers: (layers: number) => void
    dispose: () => void
}

/**
 * A town, and the fog over it. The fog is one mesh of `MAX_LAYERS` horizontal sheets, one above another;
 * how many are drawn is its draw range. So the load changes and the draw-call count does not: whatever the
 * frame gains or loses, it is pixels.
 */
export function buildFogScene(gfx: ExhibitGfx, seed: number, count: number): FogScene {
    const town = scatterTown(seed, count)
    const bounds = computeTownBounds(
        town,
        TOWN_KINDS.map((name) => gfx.artKit.model(name)),
    )
    const { data, runs } = buildTownInstances(town, bounds, gfx.artKit)
    const instances = new InstanceSet({ kit: gfx.artKit, stage: gfx.stage, runs, data })
    instances.object.name = 'fewer-pixels-town'
    const ground = createTownGround(gfx.stage, town)
    const halfW = (town.layout.blocksX * town.layout.pitchX) / 2
    const halfD = (town.layout.blocksZ * town.layout.pitchZ) / 2
    const radiusM = Math.hypot(halfW, halfD) * 1.02
    gfx.stage.islandRadiusM.value = radiusM

    // The sheets: a square each, big enough to cover the island, stacked bottom to top. Seen from above
    // that is also back to front, which is the order blending wants.
    const positions = new Float32Array(MAX_LAYERS * 4 * 3)
    const indices = new Uint16Array(MAX_LAYERS * 6)
    for (let layer = 0; layer < MAX_LAYERS; layer++) {
        const y = FOG_BASE_M + layer * FOG_GAP_M
        const corners = [-radiusM, -radiusM, -radiusM, radiusM, radiusM, radiusM, radiusM, -radiusM]
        for (let c = 0; c < 4; c++) {
            positions.set([corners[c * 2] ?? 0, y, corners[c * 2 + 1] ?? 0], (layer * 4 + c) * 3)
        }
        const first = layer * 4
        indices.set([first, first + 1, first + 2, first, first + 2, first + 3], layer * 6)
    }
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new BufferAttribute(positions, 3))
    geometry.setIndex(new BufferAttribute(indices, 1))
    const material = createFogMaterial(gfx.stage, radiusM)
    const fog = new Mesh(geometry, material)
    fog.name = 'fewer-pixels-fog'
    fog.frustumCulled = false
    // After the town, so the fog blends over it.
    fog.renderOrder = 10
    gfx.scene.add(ground, instances.object, fog)

    return {
        radiusM,
        setLayers(layers) {
            geometry.setDrawRange(0, Math.max(0, Math.min(MAX_LAYERS, Math.round(layers))) * 6)
            fog.visible = layers > 0
        },
        dispose() {
            gfx.scene.remove(ground, instances.object, fog)
            instances.dispose()
            geometry.dispose()
            material.dispose()
            ground.geometry.dispose()
            const groundMaterial: Material | Material[] = ground.material
            if (!Array.isArray(groundMaterial)) {
                groundMaterial.dispose()
            }
            gfx.stage.islandRadiusM.value = 1e6
        },
    }
}
