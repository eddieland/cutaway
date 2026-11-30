import { mix, normalWorld, positionWorld, smoothstep, vec3, vec4 } from 'three/tsl'
import { MeshBasicNodeMaterial } from 'three/webgpu'

import { fogged, lensMask, lit } from '@cutaway/gfx'
import type { StageUniforms } from '@cutaway/gfx'

/** The island itself: grass on top, earth on the sides, darkened under the Lens. */
export function createIslandMaterial(stage: StageUniforms): MeshBasicNodeMaterial {
    const material = new MeshBasicNodeMaterial()
    const grass = vec3(0.16, 0.3, 0.17)
    const road = vec3(0.07, 0.075, 0.09)
    const earth = vec3(0.2, 0.13, 0.09)
    // A crossroads painted on the grass: two strips through the centre.
    const onRoad = smoothstep(0.62, 0.55, positionWorld.x.abs().min(positionWorld.z.abs()))
    const top = mix(grass, road, onRoad)
    const albedo = mix(earth, top, smoothstep(0.5, 0.9, normalWorld.y))
    const shaded = lit(stage, albedo, normalWorld)
    const dimmed = mix(shaded, shaded.mul(0.35), lensMask(stage))
    material.colorNode = vec4(fogged(stage, dimmed, positionWorld), 1)
    material.fog = false
    return material
}
