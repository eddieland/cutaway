import type { Texture } from 'three'
import { texture, uv, vec4 } from 'three/tsl'
import { MeshBasicNodeMaterial } from 'three/webgpu'

import { lensMask } from './stage.tsl.ts'
import type { StageUniforms } from './stage.tsl.ts'

/**
 * Shows an off-screen frame over the whole canvas, stretched to fit, everywhere except inside the Lens. What
 * was drawn on the canvas before shows through the Lens untouched.
 */
export function createScaledFrameMaterial(stage: StageUniforms, frame: Texture): MeshBasicNodeMaterial {
    const material = new MeshBasicNodeMaterial()
    // three reads a render target with v running down the screen, on both backends; a plane's UVs run up.
    material.colorNode = vec4(texture(frame, uv().flipY()).rgb, 1)
    material.maskNode = lensMask(stage).lessThan(0.5)
    material.depthTest = false
    material.depthWrite = false
    material.fog = false
    return material
}
