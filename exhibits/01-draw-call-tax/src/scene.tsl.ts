import { length, mix, positionWorld, smoothstep, vec3, vec4 } from 'three/tsl'
import { MeshBasicNodeMaterial } from 'three/webgpu'

import { fogged, lensMask, lit } from '@cutaway/gfx'
import type { StageUniforms } from '@cutaway/gfx'

/** The park's lawn: one disc, darker toward its rim, dimmed under the Lens like every ground. */
export function createLawnMaterial(stage: StageUniforms, radiusM: number): MeshBasicNodeMaterial {
    const material = new MeshBasicNodeMaterial()
    const fromCentre = length(positionWorld.xz)
    const grass = mix(vec3(0.1, 0.19, 0.12), vec3(0.05, 0.09, 0.07), smoothstep(radiusM * 0.5, radiusM, fromCentre))
    const shaded = lit(stage, grass, vec3(0, 1, 0))
    const dimmed = mix(shaded, shaded.mul(0.45), lensMask(stage))
    material.colorNode = vec4(fogged(stage, dimmed, positionWorld), 1)
    material.fog = false
    return material
}
