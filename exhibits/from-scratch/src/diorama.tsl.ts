import {
    abs,
    attribute,
    dot,
    float,
    floor,
    max,
    min,
    mix,
    normalWorld,
    normalize,
    positionGeometry,
    positionLocal,
    positionWorld,
    select,
    smoothstep,
    varying,
    vec3,
    vec4,
} from 'three/tsl'
import { MeshBasicNodeMaterial } from 'three/webgpu'
import type { Node } from 'three/webgpu'

import { PALETTE } from '@cutaway/core'
import { fogged, hatch, swatch } from '@cutaway/gfx'
import type { StageUniforms } from '@cutaway/gfx'

import { lightArriving } from './hall.tsl.ts'

/**
 * What a box on a plinth shows, as the whole part of its `boxState`. The part after the point is how brightly it
 * glows for having just been sent to the card.
 */
export const SHOWN_DRAWN = 0
export const SHOWN_OFF_SCREEN = 1
export const SHOWN_HIDDEN = 2
export const SHOWN_TOO_FAR = 3
/** In slow motion: on the draw list, not drawn yet. */
export const SHOWN_WAITING = 4
/** In slow motion: the one being drawn now. */
export const SHOWN_NOW = 5

/**
 * The worlds on the plinths, and the crates on the conveyors: unit boxes, each placed, sized and painted by its own
 * numbers, lit by the hall's lamps. What the engine threw away this frame keeps its shape but loses its color, with
 * a hatch in the color of the reason: red for outside the view, orange for hidden, violet for too far.
 */
export function createDioramaMaterial(stage: StageUniforms): MeshBasicNodeMaterial {
    const material = new MeshBasicNodeMaterial()
    const center = attribute<'vec3'>('boxCenter', 'vec3')
    const half = attribute<'vec3'>('boxHalf', 'vec3')
    const size = half.mul(2)
    material.positionNode = positionLocal.mul(size).add(center)

    // A thin dark line round every edge, so that a wall of tiles reads as tiles.
    const inset = varying(float(0.5).sub(abs(positionGeometry)).mul(size))
    const nearest = min(min(inset.x, inset.y), inset.z)
    const farthest = max(max(inset.x, inset.y), inset.z)
    const toEdge = inset.x.add(inset.y).add(inset.z).sub(nearest).sub(farthest)
    const edge = mix(float(0.5), float(1), smoothstep(0.015, 0.06, toEdge))

    const paint = varying(attribute<'vec3'>('boxColor', 'vec3'))
    const state = varying(attribute<'float'>('boxState', 'float'))
    const shown = floor(state.add(0.001))
    const glow = state.sub(shown)
    const light = lightArriving(positionWorld, normalize(normalWorld)).mul(edge)
    const lit = paint.mul(light)
    const gray = vec3(dot(paint, vec3(0.3, 0.59, 0.11)))
    const rejected = (hex: number): Node<'vec3'> =>
        gray
            .mul(light)
            .mul(0.4)
            .add(swatch(hex).mul(hatch(7).mul(0.09).add(0.025)))
    const color = select(
        shown.equal(SHOWN_DRAWN),
        lit,
        select(
            shown.equal(SHOWN_OFF_SCREEN),
            rejected(PALETTE.rejectedFrustum.hex),
            select(
                shown.equal(SHOWN_HIDDEN),
                rejected(PALETTE.rejectedOcclusion.hex),
                select(
                    shown.equal(SHOWN_TOO_FAR),
                    rejected(PALETTE.rejectedDistance.hex),
                    select(
                        shown.equal(SHOWN_WAITING),
                        gray.mul(light).mul(0.55),
                        lit.mul(1.4).add(swatch(PALETTE.frustum.hex).mul(0.35)),
                    ),
                ),
            ),
        ),
    ).add(swatch(PALETTE.chunkUploading.hex).mul(glow.mul(0.8)))
    material.colorNode = vec4(fogged(stage, color, positionWorld), 1)
    material.fog = false
    return material
}
