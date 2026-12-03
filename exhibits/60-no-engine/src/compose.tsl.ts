import type { Texture } from 'three'
import {
    abs,
    mix,
    positionGeometry,
    positionWorld,
    screenCoordinate,
    screenUV,
    select,
    step,
    texture,
    uniform,
    vec3,
    vec4,
} from 'three/tsl'
import { MeshBasicNodeMaterial } from 'three/webgpu'

import { PALETTE } from '@cutaway/core'
import { fogged, lensMask, lit, swatch } from '@cutaway/gfx'
import type { StageUniforms } from '@cutaway/gfx'

/** The ground under three's town: one flat colour, lit and fogged as the raw side's shader does it. */
export function createGroundMaterial(
    stage: StageUniforms,
    albedo: readonly [number, number, number],
): MeshBasicNodeMaterial {
    const material = new MeshBasicNodeMaterial()
    const shaded = lit(stage, vec3(...albedo), vec3(0, 1, 0))
    const dimmed = mix(shaded, shaded.mul(0.45), lensMask(stage))
    material.colorNode = vec4(fogged(stage, dimmed, positionWorld), 1)
    material.fog = false
    return material
}

/**
 * The two pictures side by side: three's left of the line, the raw side's right of it, and the line itself.
 * A full-screen triangle pair drawn straight into clip space.
 */
export function createSideBySideMaterial(byThree: Texture, raw: Texture) {
    const material = new MeshBasicNodeMaterial()
    /** The line's place, in physical pixels from the left. */
    const splitPx = uniform(0)
    const fromLine = screenCoordinate.x.sub(splitPx)
    const picture = select(fromLine.lessThan(0), texture(byThree, screenUV).rgb, texture(raw, screenUV).rgb)
    const onLine = step(abs(fromLine), 1.5)
    material.colorNode = vec4(mix(picture, swatch(PALETTE.ink.hex), onLine), 1)
    material.vertexNode = vec4(positionGeometry.xy.mul(2), 0, 1)
    material.depthTest = false
    material.depthWrite = false
    material.fog = false
    return { material, splitPx }
}
