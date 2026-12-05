import { Color } from 'three'
import type { Texture } from 'three'
import { dot, length, mix, normalGeometry, positionWorld, texture, uv, vec3, vec4 } from 'three/tsl'
import { MeshBasicNodeMaterial } from 'three/webgpu'

import { lodRampHex } from '@cutaway/core'
import { fogged, lensMask, lit } from '@cutaway/gfx'
import type { StageUniforms } from '@cutaway/gfx'

/**
 * The material for one level of the tile tree. Every level is shaded the same way, so a tile and its stand-in
 * differ only in geometry. The normal's length carries baked occlusion, as in E3.3's chunks.
 *
 * Under the Lens, and in the observer's view, a tile wears the heat-ramp color of its level: white is a real
 * chunk, deep red the stand-in for the whole world.
 */
export function createTileMaterial(stage: StageUniforms, palette: Texture, level: number): MeshBasicNodeMaterial {
    const material = new MeshBasicNodeMaterial()
    const normal = normalGeometry.toVarying()
    const shaded = lit(stage, texture(palette, uv()).rgb, normal).mul(length(normal))
    const ramp = new Color(lodRampHex(level))
    const tinted = vec3(ramp.r, ramp.g, ramp.b).mul(dot(shaded, vec3(0.3, 0.5, 0.2)).add(0.2))
    // The Lens shows the level alone; the observer keeps some of the picture under the tint.
    const shown = mix(shaded, tinted, lensMask(stage).max(stage.xray.mul(0.55)))
    material.colorNode = vec4(fogged(stage, shown, positionWorld), 1)
    material.fog = false
    return material
}
