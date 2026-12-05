import type { DataTexture, Texture } from 'three'
import { float, ivec2, mix, normalGeometry, positionWorld, step, texture, textureLoad, uv, vec4 } from 'three/tsl'
import { LineBasicNodeMaterial, MeshBasicNodeMaterial } from 'three/webgpu'

import { PALETTE } from '@cutaway/core'
import { fogged, hatch, lensMask, lit, swatch } from '@cutaway/gfx'
import type { StageUniforms } from '@cutaway/gfx'

/**
 * The island: E6.2's flat-shaded triangles, with two marks read from a texture that holds one texel a cell.
 * Red channel: land whose water never reaches the sea, hatched red. Green: the catchment of the tapped cell,
 * lit. Under the Lens the ground goes dark with contour lines, for the arrows to be read against.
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
    const blueprint = mix(shaded.mul(0.26), ink, contour.mul(0.3))
    const ground = mix(shaded, blueprint, lensMask(stage))
    const upstream = mix(ground, ground.mul(1.3).add(ink.mul(0.42)), mark.g)
    const stranded = mix(upstream, swatch(PALETTE.regionSealed.hex), mark.r.mul(hatch()).mul(0.75))
    material.colorNode = vec4(fogged(stage, stranded, positionWorld), 1)
    material.fog = false
    return material
}

/** The arrows, one a cell: blueprint ink, and only inside the Lens. */
export function createArrowMaterial(stage: StageUniforms): LineBasicNodeMaterial {
    const material = new LineBasicNodeMaterial()
    material.colorNode = vec4(swatch(PALETTE.ink.hex), lensMask(stage).mul(0.9))
    material.transparent = true
    material.depthWrite = false
    material.fog = false
    return material
}
