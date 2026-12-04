import { DoubleSide } from 'three'
import type { DataTexture } from 'three'
import {
    attribute,
    clamp,
    float,
    min,
    mix,
    positionGeometry,
    positionWorld,
    step,
    texture,
    uniform,
    uv,
    vec3,
    vec4,
} from 'three/tsl'
import { MeshBasicNodeMaterial } from 'three/webgpu'

import { PALETTE } from '@cutaway/core'
import { fogged, hatch, lensMask, swatch } from '@cutaway/gfx'
import type { StageUniforms } from '@cutaway/gfx'

/** What a texel of the atlas holds for each kind of tile: spread out, so that filtering between them is kind. */
export const TEXEL_PER_KIND = 100

/**
 * Every plan on the floor, in one draw. A plan is a card: a quad whose four vertices each carry two places, one
 * on the floor (`position`) and one in the chart (`chart`), and the `sort` uniform slides every card from the
 * first to the second. Its picture is its square of the atlas, one texel a tile. A plan that fails the test is
 * hatched red. Under the Lens the plans are tinted by how far their farthest room is, short levels cold and long
 * ones warm, so that the spread shows on the floor before anything is sorted.
 */
export function createPlanMaterial(stage: StageUniforms, atlas: DataTexture, flat: boolean) {
    const material = new MeshBasicNodeMaterial()
    const sort = uniform(0)
    if (!flat) {
        material.positionNode = mix(positionGeometry, attribute<'vec3'>('chart', 'vec3'), sort)
    }
    const kind = texture(atlas, uv()).r.mul(255 / TEXEL_PER_KIND)
    const wall = vec3(0.06, 0.07, 0.1)
    const room = vec3(0.8, 0.76, 0.68)
    const corridor = vec3(0.5, 0.58, 0.72)
    const plan = mix(wall, mix(room, corridor, clamp(kind.sub(1), 0, 1)), clamp(kind, 0, 1))

    // x: 1 for a plan that fails the test. y: its farthest room, in corridors.
    const mark = attribute<'vec2'>('mark', 'vec2').toVarying()
    const corner = attribute<'vec2'>('corner', 'vec2').toVarying()
    const edge = float(1).sub(step(0.025, min(min(corner.x, corner.y), min(corner.x.oneMinus(), corner.y.oneMinus()))))

    const warmth = clamp(mark.y.sub(4).div(8), 0, 1)
    const heat = mix(vec3(0.15, 0.35, 0.9), vec3(1, 0.8, 0.25), warmth)
    const lensed = mix(plan.mul(0.2), heat, clamp(kind, 0, 1).mul(0.85))
    const shown = mix(plan, lensed, lensMask(stage))
    const flagged = mix(shown, swatch(PALETTE.regionSealed.hex), mark.x.mul(hatch()).mul(0.7))
    const framed = mix(flagged, mix(vec3(0.2, 0.22, 0.28), swatch(PALETTE.regionSealed.hex), mark.x), edge)
    material.colorNode = vec4(fogged(stage, framed, positionWorld), 1)
    material.side = DoubleSide
    material.fog = false
    return { material, sort }
}
