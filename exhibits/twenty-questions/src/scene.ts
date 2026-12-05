import type { Material, Scene } from 'three'

import { BOUNCE_GROUND_ALBEDO, TOWN_KINDS, computeTownBounds, scatterTown } from '@cutaway/core'
import type { ProbeManifest } from '@cutaway/core'
import { TraceView, groundedBoxes } from '@cutaway/gfx'
import type { ArtKit, StageUniforms, TownBoxes } from '@cutaway/gfx'

import { createScreenMaterial } from './screen.tsl.ts'
import type { ScreenControls } from './screen.tsl.ts'

/**
 * E2.2's town of `count` objects as the boxes a ray can meet: each object's own bounding box, in the color the light
 * bake found for its kind (mid gray without a bake), and the ground as one more box.
 */
export function townBoxes(kit: ArtKit, manifest: ProbeManifest | null, seed: number, count: number): TownBoxes {
    const town = scatterTown(seed, count)
    const bounds = computeTownBounds(
        town,
        TOWN_KINDS.map((name) => kit.model(name)),
    )
    const min = new Float32Array(count * 3)
    const max = new Float32Array(count * 3)
    const albedo = new Float32Array(count * 3)
    for (let i = 0; i < count; i++) {
        const kind = town.kind[i] ?? 0
        for (let axis = 0; axis < 3; axis++) {
            min[i * 3 + axis] = (bounds.center[i * 3 + axis] ?? 0) - (bounds.half[i * 3 + axis] ?? 0)
            max[i * 3 + axis] = (bounds.center[i * 3 + axis] ?? 0) + (bounds.half[i * 3 + axis] ?? 0)
            albedo[i * 3 + axis] = manifest?.albedo[kind * 3 + axis] ?? 0.5
        }
    }
    return groundedBoxes(min, max, albedo, count, BOUNCE_GROUND_ALBEDO)
}

export interface TwentyView {
    readonly view: TraceView
    /** The picture's own screen: where the strip is marked. */
    readonly screen: ScreenControls
}

/** The two traced pictures and their rectangles. Nothing else is in the scene. */
export function buildView(scene: Scene, stage: StageUniforms, rays: Material): TwentyView {
    const controls: ScreenControls[] = []
    const view = new TraceView('twenty-questions', scene, rays, (picture) => {
        const made = createScreenMaterial(stage, picture)
        controls.push(made.controls)
        return made.material
    })
    const [screen] = controls
    if (screen === undefined) {
        throw new Error('E5.7: the view made no screen')
    }
    return { view, screen }
}
