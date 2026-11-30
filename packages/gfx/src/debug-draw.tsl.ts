import { attribute, float, vec4 } from 'three/tsl'
import { LineBasicNodeMaterial } from 'three/webgpu'

import { lensMask } from './stage.tsl.ts'
import type { StageUniforms } from './stage.tsl.ts'

/**
 * Material for debug lines. Colour comes from a vertex attribute. `dash` is the distance
 * along a dashed line, or -1 for a solid one; the fragment stage cuts the gaps.
 */
export function createDebugLineMaterial(stage: StageUniforms, lensOnly: boolean): LineBasicNodeMaterial {
    const material = new LineBasicNodeMaterial()
    const dash = attribute('dash', 'float').toVarying()
    const gap = dash.greaterThanEqual(0).and(dash.mul(6).fract().greaterThan(0.5))
    const outsideLens = lensOnly ? lensMask(stage).lessThan(0.5) : float(0).greaterThan(1)
    material.colorNode = vec4(attribute('color', 'vec3'), 1)
    material.maskNode = gap.or(outsideLens).not()
    material.depthTest = false
    material.depthWrite = false
    material.fog = false
    return material
}
