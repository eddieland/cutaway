import {
    abs,
    attribute,
    float,
    fract,
    fwidth,
    mix,
    normalWorld,
    positionWorld,
    smoothstep,
    step,
    vec4,
} from 'three/tsl'
import { MeshBasicNodeMaterial } from 'three/webgpu'
import type { Node } from 'three/webgpu'

import { PALETTE } from '@cutaway/core'
import { fogged, hatch, lensMask, lit, swatch } from '@cutaway/gfx'
import type { StageUniforms } from '@cutaway/gfx'

/** Thin lines where `value` crosses a multiple of 1 / `every`, a pixel or so wide at any distance. */
function contour(value: Node<'float'>, every: number): Node<'float'> {
    const scaled = value.mul(every)
    const toLine = abs(fract(scaled.sub(0.5)).sub(0.5)).div(fwidth(scaled).max(1e-5))
    return float(1).sub(smoothstep(0.5, 1.5, toLine))
}

/**
 * The land, coloured by its blended biomes. Under the Lens: each point in the flat colour of its nearest biome, the
 * two slow fields as contour lines (temperature in warm ink, moisture in blueprint ink), and the border bands, where
 * more than one biome has a real share, hatched.
 */
export function createLandMaterial(stage: StageUniforms): MeshBasicNodeMaterial {
    const material = new MeshBasicNodeMaterial()
    const colour = attribute<'vec3'>('color', 'vec3')
    const biome = attribute<'vec3'>('biome', 'vec3')
    const temperature = attribute<'float'>('temperature', 'float')
    const moisture = attribute<'float'>('moisture', 'float')
    const nearestWeight = attribute<'float'>('nearestWeight', 'float')
    const shaded = lit(stage, colour, normalWorld)

    const blended = step(nearestWeight, 0.9)
    const flat = mix(biome.mul(0.75), biome.mul(0.35), hatch().mul(blended))
    const warmLines = contour(temperature, 10)
    const wetLines = contour(moisture, 10)
    const inked = mix(
        mix(flat, swatch(PALETTE.frustum.hex), warmLines.mul(0.8)),
        swatch(PALETTE.ink.hex),
        wetLines.mul(0.8),
    )
    const shown = mix(shaded, inked, lensMask(stage))
    material.colorNode = vec4(fogged(stage, shown, positionWorld), 1)
    material.fog = false
    return material
}
