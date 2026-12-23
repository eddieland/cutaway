import type { DataTexture } from 'three'
import {
    abs,
    float,
    floor,
    fract,
    fwidth,
    ivec2,
    min,
    mix,
    normalWorld,
    positionWorld,
    select,
    smoothstep,
    step,
    texture,
    textureLoad,
    uniform,
    vec2,
    vec4,
} from 'three/tsl'
import { MeshBasicNodeMaterial } from 'three/webgpu'
import type { Node } from 'three/webgpu'

import { PALETTE } from '@cutaway/core'
import { GRID_H, GRID_W, HALF_ROAD_M, LAND_H_M, LAND_W_M } from '@cutaway/sim'

import { lensMask, lit, swatch } from './stage.tsl.ts'
import type { StageUniforms } from './stage.tsl.ts'

/** Bright on the gallery's dark stage: a toy, readable at arm's length in daylight. */
const GRASS = 0x5fd0a5
const GRASS_MOWN = 0x54c49a
const ROAD = 0x3a3363
const ROAD_LINE = 0x8f86c9
const CURB_RED = 0xff5a5f
const CURB_WHITE = 0xfff4e6
const SOIL = 0x2f6f73
const STRIPE_M = 5

/**
 * What a place on the land looks like from above, wherever the land is drawn and however large. `place` is in meters
 * from the land's center. `room` is meters to the edge of the road, positive on it, and may be blended; `along` is
 * meters round the track, which has a seam where the end meets the start and so never is.
 */
export function landPaint(
    stage: StageUniforms,
    place: Node<'vec2'>,
    room: Node<'float'>,
    along: Node<'float'>,
    lengthM: Node<'float'>,
): Node<'vec3'> {
    const soft = fwidth(room).max(0.001).toVar()
    /** 1 where `room` is over `at`, with an edge one pixel wide. */
    const over = (at: number): Node<'float'> => smoothstep(float(at).sub(soft), float(at).add(soft), room)
    const mown = step(0.5, fract(room.div(STRIPE_M * 2)))
    const grass = mix(swatch(GRASS), swatch(GRASS_MOWN), mown)
    const curb = mix(swatch(CURB_WHITE), swatch(CURB_RED), step(0.5, fract(along.div(4))))
    const dash = step(0.5, fract(along.div(6))).mul(over(HALF_ROAD_M - 0.3))
    const road = mix(swatch(ROAD), swatch(ROAD_LINE), dash.mul(0.8))
    const fromStart = min(along, lengthM.sub(along))
    const check = abs(floor(place.x.div(1.25)).add(floor(place.y.div(1.25)))).mod(2)
    const start = step(fromStart, 1.6).mul(over(0))
    const top = mix(
        mix(mix(grass, curb, over(-0.9)), road, over(0)),
        mix(swatch(0x14122b), swatch(0xffffff), check),
        start,
    )

    // The Lens: contour lines a meter apart, brightest at the road's edge. On a land drawn so small that a meter is
    // not a pixel there is nothing to draw but the edge.
    const line = float(1)
        .sub(smoothstep(0, 1.6, abs(fract(room.sub(0.5)).sub(0.5)).div(soft)))
        .mul(float(1).sub(smoothstep(0.5, 0.9, soft)))
    const edge = float(1).sub(smoothstep(1, 2.4, abs(room).div(soft)))
    const ink = swatch(PALETTE.ink.hex)
    const onRoad = step(0, room)
    const blueprint = swatch(PALETTE.stage.hex)
        .mul(2.4)
        .add(ink.mul(line).mul(select(onRoad.greaterThan(0.5), float(0.75), float(0.22))))
        .add(ink.mul(edge))

    return mix(top, blueprint, lensMask(stage))
}

/** The sides of a slab of land. */
export function landSide(stage: StageUniforms): Node<'vec3'> {
    return lit(stage, swatch(SOIL), normalWorld)
}

/**
 * The slab of land. `field` holds, for each grid point, meters to the edge of the road (positive on it) and meters
 * round the track. Under the Lens the paint comes off and the distances show as contour lines, one a meter: the
 * gallery's look for a field.
 */
export function createLandMaterial(
    stage: StageUniforms,
    field: DataTexture,
): { material: MeshBasicNodeMaterial; lengthM: { value: number } } {
    const material = new MeshBasicNodeMaterial()
    const lengthM = uniform(1)
    const place = positionWorld.xz
    const gridPoint = place.add(vec2(LAND_W_M / 2, LAND_H_M / 2))
    const room = texture(field, gridPoint.add(0.5).div(vec2(GRID_W, GRID_H))).x.toVar()
    // Round the track there is a seam where the end meets the start, so that number is never blended.
    const cell = ivec2(floor(gridPoint.add(0.5)))
    const along = textureLoad(field, cell).y.toVar()
    const top = landPaint(stage, place, room, along, lengthM)
    material.colorNode = vec4(select(normalWorld.y.greaterThan(0.5), top, landSide(stage)), 1)
    material.fog = false
    return { material, lengthM }
}
