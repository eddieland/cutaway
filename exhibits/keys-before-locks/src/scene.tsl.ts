import { normalWorld, positionWorld, vec4 } from 'three/tsl'
import { MeshBasicNodeMaterial } from 'three/webgpu'

import { fogged, lit, swatch } from '@cutaway/gfx'
import type { StageUniforms } from '@cutaway/gfx'

/** A key, a door or the explorer: one flat color under the stage's light. */
export function createMarkerMaterial(stage: StageUniforms, hex: number, glow: number): MeshBasicNodeMaterial {
    const material = new MeshBasicNodeMaterial()
    const color = lit(stage, swatch(hex), normalWorld).add(swatch(hex).mul(glow))
    material.colorNode = vec4(fogged(stage, color, positionWorld), 1)
    material.fog = false
    return material
}
