import type { DataTexture, Texture } from 'three'
import {
    attribute,
    float,
    ivec2,
    mix,
    normalGeometry,
    positionWorld,
    sin,
    step,
    texture,
    textureLoad,
    uv,
    vec3,
    vec4,
} from 'three/tsl'
import { LineBasicNodeMaterial, MeshBasicNodeMaterial } from 'three/webgpu'

import { PALETTE } from '@cutaway/core'
import { fogged, hatch, lensMask, lit, swatch } from '@cutaway/gfx'
import type { StageUniforms } from '@cutaway/gfx'

/**
 * The island: E51's flat-shaded triangles, with two marks read from a texture that holds one texel a cell.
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

/**
 * Water that runs: a ribbon whose brightness pulses downstream. Each vertex carries how many steps of river are
 * left below it (the `flow` attribute), and the pulse is a wave along that number. `lensOnly` is for the drainage
 * tree, which is drawn inside the Lens and nowhere else.
 */
export function createRibbonMaterial(stage: StageUniforms, hex: number, lensOnly: boolean): MeshBasicNodeMaterial {
    const material = new MeshBasicNodeMaterial()
    const stepsLeft = attribute<'float'>('flow', 'float').toVarying()
    const pulse = sin(stepsLeft.mul(0.8).add(stage.timeS.mul(3.2)))
        .mul(0.16)
        .add(1)
    // Unlit: running water is the brightest thing on the island, in the sun or under the Lens.
    const color = swatch(hex).mul(pulse)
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

/** Standing water: the sea, and the lakes. A slow shimmer so that the hook is never still. */
export function createWaterMaterial(stage: StageUniforms, palette: Texture, uvU: number, uvV: number, alpha: number) {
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

/** The arrows, one a cell: blueprint ink, and only inside the Lens. */
export function createArrowMaterial(stage: StageUniforms): LineBasicNodeMaterial {
    const material = new LineBasicNodeMaterial()
    material.colorNode = vec4(swatch(PALETTE.ink.hex), lensMask(stage).mul(0.9))
    material.transparent = true
    material.depthWrite = false
    material.fog = false
    return material
}
