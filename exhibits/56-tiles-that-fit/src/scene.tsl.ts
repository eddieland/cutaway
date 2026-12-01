import { attribute, mix, normalWorld, positionWorld, select, smoothstep, texture, uv, vec3, vec4 } from 'three/tsl'
import { MeshBasicNodeMaterial } from 'three/webgpu'
import type { Texture } from 'three/webgpu'

import { PALETTE } from '@cutaway/core'
import { fogged, hatch, lensMask, lit, swatch } from '@cutaway/gfx'
import type { StageUniforms } from '@cutaway/gfx'

/**
 * The town's ground: one quad per ninth of a cell, its UVs pointed at a swatch of the kit's palette by the tile the
 * cell holds (D25), so it sits beside the kit's buildings. Under the Lens, each cell
 * shows how many options it has left: deep blue for one (decided), warming through teal and amber to red for all
 * 28. A cell with none is a hole, hatched red.
 */
export function createGroundMaterial(stage: StageUniforms, palette: Texture, tileCount: number): MeshBasicNodeMaterial {
    const material = new MeshBasicNodeMaterial()
    const colour = texture(palette, uv()).rgb
    const options = attribute<'float'>('options', 'float')
    const shaded = lit(stage, colour, normalWorld)

    // 0 options left .. all of them, as 0 .. 1 on a cool-to-warm ramp.
    const share = options
        .sub(1)
        .div(tileCount - 1)
        .clamp(0, 1)
    const cool = vec3(0.12, 0.3, 0.75)
    const mid = vec3(0.2, 0.75, 0.7)
    const warm = vec3(1, 0.7, 0.25)
    const hot = vec3(0.95, 0.25, 0.2)
    const ramp = mix(
        mix(cool, mid, smoothstep(0, 0.15, share)),
        mix(warm, hot, smoothstep(0.5, 1, share)),
        smoothstep(0.1, 0.45, share),
    )
    const hole = swatch(PALETTE.chunkFailed.hex)
    const heat = select(options.lessThan(0.5), mix(hole.mul(0.35), hole, hatch()), ramp)
    const diagnostic = mix(heat, heat.mul(colour.mul(1.4)), 0.25)
    const shown = mix(shaded, diagnostic, lensMask(stage))
    material.colorNode = vec4(fogged(stage, shown, positionWorld), 1)
    material.fog = false
    return material
}
