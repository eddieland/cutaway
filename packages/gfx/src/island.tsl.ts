import type { Texture } from 'three'
import { attribute, float, mix, positionWorld, sin, texture, vec3, vec4 } from 'three/tsl'
import { MeshBasicNodeMaterial } from 'three/webgpu'

import { fogged, lensMask, lit, swatch } from './stage.tsl.ts'
import type { StageUniforms } from './stage.tsl.ts'

/**
 * What a `Ribbon` is drawn with: one flat color, unlit so that it reads in the sun and under the Lens alike, with
 * a pulse of brightness that travels down the ribbon's `flow` numbers (`pulse` 0 for none). `lensOnly` draws it
 * inside the Lens and nowhere else.
 */
export function createRibbonMaterial(
    stage: StageUniforms,
    hex: number,
    pulse: number,
    lensOnly: boolean,
): MeshBasicNodeMaterial {
    const material = new MeshBasicNodeMaterial()
    const along = attribute<'float'>('flow', 'float').toVarying()
    const wave = sin(along.mul(0.8).add(stage.timeS.mul(3.2)))
        .mul(pulse)
        .add(1)
    const color = swatch(hex).mul(wave)
    material.colorNode = vec4(fogged(stage, color, positionWorld), lensOnly ? lensMask(stage) : float(1))
    material.transparent = lensOnly
    material.depthWrite = !lensOnly
    material.fog = false
    // A ribbon lies on the ground it runs over: pulled towards the camera so the ground never cuts it.
    material.polygonOffset = true
    material.polygonOffsetFactor = -4
    material.polygonOffsetUnits = -8
    return material
}

/** Standing water, in the kit's water swatch: a sea, a lake. A slow shimmer so that a hook is never still. */
export function createWaterMaterial(
    stage: StageUniforms,
    palette: Texture,
    uvU: number,
    uvV: number,
    alpha: number,
): MeshBasicNodeMaterial {
    const material = new MeshBasicNodeMaterial()
    const water = texture(palette, vec3(uvU, uvV, 0).xy).rgb
    const ripple = sin(positionWorld.x.mul(0.9).add(stage.timeS.mul(1.3)))
        .mul(sin(positionWorld.z.mul(1.1).sub(stage.timeS.mul(0.9))))
        .mul(0.06)
        .add(1)
    const shaded = lit(stage, water.mul(ripple), vec3(0, 1, 0))
    const color = mix(shaded, shaded.mul(0.3), lensMask(stage))
    material.colorNode = vec4(fogged(stage, color, positionWorld), alpha)
    material.transparent = alpha < 1
    material.depthWrite = alpha >= 1
    material.fog = false
    return material
}
