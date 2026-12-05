import type { DataTexture, Texture } from 'three'
import { float, ivec2, mix, normalGeometry, positionWorld, step, texture, textureLoad, uv, vec4 } from 'three/tsl'
import { MeshBasicNodeMaterial } from 'three/webgpu'

import { PALETTE } from '@cutaway/core'
import { fogged, lensMask, lit, swatch } from '@cutaway/gfx'
import type { StageUniforms } from '@cutaway/gfx'

/**
 * E6.11's island. Under the Lens the ground goes dark and shows the search: one texel a cell, green channel for a
 * cell the search has put a cost on, red for which band of cost it falls in. The bands alternate, so the cost so
 * far reads as contours spreading from the village that asked.
 */
export function createTerrainMaterial(
    stage: StageUniforms,
    palette: Texture,
    marks: DataTexture,
    halfM: number,
): MeshBasicNodeMaterial {
    const material = new MeshBasicNodeMaterial()
    const shaded = lit(stage, texture(palette, uv()).rgb, normalGeometry.toVarying())
    // The grid point nearest this pixel is its cell.
    const mark = textureLoad(marks, ivec2(positionWorld.xz.add(halfM + 0.5).floor()))
    const ink = swatch(PALETTE.ink.hex)
    const contour = float(1).sub(step(0.09, positionWorld.y.fract()))
    const blueprint = mix(shaded.mul(0.22), ink, contour.mul(0.12))
    const ripple = mix(blueprint, ink, mark.g.mul(mix(float(0.1), float(0.42), mark.r)))
    material.colorNode = vec4(fogged(stage, mix(shaded, ripple, lensMask(stage)), positionWorld), 1)
    material.fog = false
    return material
}
