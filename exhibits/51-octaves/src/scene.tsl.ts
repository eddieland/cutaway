import type { Texture } from 'three'
import {
    float,
    mix,
    normalGeometry,
    positionGeometry,
    positionWorld,
    sin,
    step,
    texture,
    uniform,
    uv,
    vec3,
    vec4,
} from 'three/tsl'
import { MeshBasicNodeMaterial } from 'three/webgpu'
import type { Node } from 'three/webgpu'

import { PALETTE } from '@cutaway/core'
import { fogged, lensMask, lit, swatch } from '@cutaway/gfx'
import type { StageUniforms } from '@cutaway/gfx'

/** 1 on a contour line, 0 between them: a line wherever the height passes a multiple of the interval. */
function contour(heightM: Node<'float'>, intervalM: Node<'float'> | number): Node<'float'> {
    return float(1).sub(step(0.09, heightM.div(intervalM).fract()))
}

/**
 * The summed terrain: flat-shaded triangles coloured from the kit's palette. Under the Lens
 * it shows what it is, a field of heights: contour lines on darkened ground.
 */
export function createTerrainMaterial(stage: StageUniforms, palette: Texture): MeshBasicNodeMaterial {
    const material = new MeshBasicNodeMaterial()
    const shaded = lit(stage, texture(palette, uv()).rgb, normalGeometry.toVarying())
    const lines = contour(positionWorld.y, 1)
    const blueprint = mix(shaded.mul(0.28), swatch(PALETTE.ink.hex), lines.mul(0.85))
    const colour = mix(shaded, blueprint, lensMask(stage))
    material.colorNode = vec4(fogged(stage, colour, positionWorld), 1)
    material.fog = false
    return material
}

/**
 * One octave as a floating sheet: always drawn as a field, contours on dark. Each sheet's
 * contour interval comes from its mesh (`userData.intervalM`), so a weak octave still shows
 * its pattern instead of looking flat.
 */
export function createSheetMaterial(stage: StageUniforms): MeshBasicNodeMaterial {
    const material = new MeshBasicNodeMaterial()
    const intervalM = uniform(1).onObjectUpdate(({ object }) => {
        const value: unknown = object?.userData['intervalM']
        return typeof value === 'number' ? value : 1
    })
    // The sheet's own height, before the mesh is lifted into the stack.
    const heightM = positionGeometry.y.toVarying()
    const base = lit(stage, vec3(0.1, 0.13, 0.19), normalGeometry.toVarying())
    const colour = mix(base, swatch(PALETTE.ink.hex), contour(heightM, intervalM).mul(0.9))
    material.colorNode = vec4(fogged(stage, colour, positionWorld), 1)
    material.fog = false
    return material
}

/** The sea: one quad at sea level, with a slow shimmer so the hook is never still. */
export function createSeaMaterial(stage: StageUniforms, palette: Texture, uvU: number, uvV: number) {
    const material = new MeshBasicNodeMaterial()
    const water = texture(palette, vec3(uvU, uvV, 0).xy).rgb
    const ripple = sin(positionWorld.x.mul(0.9).add(stage.timeS.mul(1.3)))
        .mul(sin(positionWorld.z.mul(1.1).sub(stage.timeS.mul(0.9))))
        .mul(0.06)
        .add(1)
    const shaded = lit(stage, water.mul(ripple), vec3(0, 1, 0))
    const colour = mix(shaded, shaded.mul(0.3), lensMask(stage))
    material.colorNode = vec4(fogged(stage, colour, positionWorld), 0.82)
    material.transparent = true
    material.depthWrite = false
    material.fog = false
    return material
}
