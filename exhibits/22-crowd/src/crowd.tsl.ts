import type { Texture } from 'three'
import { fract, max, mix, normalWorld, positionWorld, step, texture, uv, vec3, vec4 } from 'three/tsl'
import { MeshBasicNodeMaterial } from 'three/webgpu'

import { fogged, lensMask, lit } from '@cutaway/gfx'
import type { StageUniforms } from '@cutaway/gfx'

/** The parade ground: dark, with a faint line every metre and a stronger one every ten. */
export function createGroundMaterial(stage: StageUniforms): MeshBasicNodeMaterial {
    const material = new MeshBasicNodeMaterial()
    const metre = fract(positionWorld.xz)
    const ten = fract(positionWorld.xz.div(10))
    const fine = max(step(0.97, metre.x), step(0.97, metre.y))
    const coarse = max(step(0.994, ten.x), step(0.994, ten.y))
    const albedo = mix(mix(vec3(0.04, 0.045, 0.058), vec3(0.06, 0.068, 0.085), fine), vec3(0.11, 0.125, 0.155), coarse)
    const shaded = lit(stage, albedo, vec3(0, 1, 0))
    material.colorNode = vec4(fogged(stage, mix(shaded, shaded.mul(0.5), lensMask(stage)), positionWorld), 1)
    material.fog = false
    return material
}

/**
 * The material for the break-it switch's ordinary skinned meshes. It says nothing about bones: three sees a
 * `SkinnedMesh` and adds its own skinning in front of this, reading each mesh's own bone texture.
 */
export function createSkinnedMaterial(stage: StageUniforms, palette: Texture): MeshBasicNodeMaterial {
    const material = new MeshBasicNodeMaterial()
    const shaded = lit(stage, texture(palette, uv()).rgb, normalWorld)
    material.colorNode = vec4(fogged(stage, shaded, positionWorld), 1)
    material.fog = false
    return material
}
