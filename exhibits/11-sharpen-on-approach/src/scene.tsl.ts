import {
    dFdx,
    dFdy,
    float,
    length,
    log2,
    max,
    mix,
    normalWorld,
    positionWorld,
    select,
    step,
    texture,
    uniform,
    uv,
    vec2,
    vec4,
} from 'three/tsl'
import { MeshBasicNodeMaterial } from 'three/webgpu'
import type { Node, Texture, TextureNode, UniformNode } from 'three/webgpu'

import { LOD_RAMP } from '@cutaway/core'
import { fogged, hatch, lensMask, lit, swatch } from '@cutaway/gfx'
import type { StageUniforms } from '@cutaway/gfx'

/** The heat ramp of the shared visual language, one colour per level: white is finest, deep red the coarsest. */
function heatRamp(level: Node<'float'>): Node<'vec3'> {
    let colour: Node<'vec3'> = swatch(LOD_RAMP.at(-1) ?? 0)
    for (let i = LOD_RAMP.length - 2; i >= 0; i--) {
        colour = select(level.lessThan(i + 1), swatch(LOD_RAMP[i] ?? 0), colour)
    }
    return colour
}

export interface PanelMaterial {
    readonly material: MeshBasicNodeMaterial
    /** The photograph: swapped for a new texture each time its held levels change. */
    readonly map: TextureNode
    /** The finest level held, so the Lens can show the level really sampled. 99 while nothing is held. */
    readonly finest: UniformNode<'float', number>
}

/**
 * A photograph on the wall. Under the Lens it is tinted by the level the GPU samples: the level the screen asks for
 * (from how fast the texture coordinate changes from one pixel to the next), or the finest level held if that is
 * coarser. Where the held level is coarser than asked, the tint is hatched: that surface is softer than it should be.
 */
export function createPanelMaterial(stage: StageUniforms, placeholder: Texture, texels: number): PanelMaterial {
    const material = new MeshBasicNodeMaterial()
    // Image rows are stored top first; the plane's v runs bottom to top.
    const st = vec2(uv().x, float(1).sub(uv().y))
    const map = texture(placeholder, st)
    const finest = uniform(99)
    const shaded = lit(stage, map.rgb, normalWorld)

    const texelsAcross = st.mul(texels)
    const footprint = max(length(dFdx(texelsAcross)), length(dFdy(texelsAcross)))
    const asked = max(log2(footprint.max(1e-6)), 0)
    const sampled = max(asked, finest)
    // At least one whole level coarser than the screen asks for.
    const starved = step(asked.add(1), finest)
    const heat = heatRamp(sampled.floor())
    const tint = mix(heat.mul(0.85), heat.mul(0.3), hatch().mul(starved))
    // Keep a ghost of the picture under the tint, so the Lens still shows what it is looking at.
    const diagnostic = mix(tint, tint.mul(map.rgb.mul(1.6)), 0.35)
    const colour = mix(shaded, diagnostic, lensMask(stage))
    material.colorNode = vec4(fogged(stage, colour, positionWorld), 1)
    material.fog = false
    return { material, map, finest }
}

/** The dark board behind the photographs and the floor in front of them. */
export function createBackdropMaterial(stage: StageUniforms, hex: number): MeshBasicNodeMaterial {
    const material = new MeshBasicNodeMaterial()
    const shaded = lit(stage, swatch(hex), normalWorld)
    material.colorNode = vec4(fogged(stage, mix(shaded, shaded.mul(0.35), lensMask(stage)), positionWorld), 1)
    material.fog = false
    return material
}
