import { Vector2 } from 'three'
import type { DataTexture } from 'three'
import {
    abs,
    dot,
    float,
    floor,
    fract,
    ivec2,
    max,
    mix,
    normalize,
    positionWorld,
    step,
    textureLoad,
    uniform,
    vec2,
    vec3,
    vec4,
} from 'three/tsl'
import { MeshBasicNodeMaterial } from 'three/webgpu'
import type { Node } from 'three/webgpu'

import { PALETTE } from '@cutaway/core'

import { fogged, hatch, lensMask, lit, swatch } from './stage.tsl.ts'
import type { StageUniforms } from './stage.tsl.ts'

/** What the alpha channel of a field texel says about its cell. Thresholds sit between these. */
export const CELL_OPEN = 0
export const CELL_SEALED = 85
export const CELL_FRONT = 170
export const CELL_WALL = 255

function between(value: Node<'float'>, from: number, to: number): Node<'float'> {
    return step(from, value).mul(step(value, to))
}

/**
 * The ground, which is also the Lens's picture of the flow field. One quad and one small texture with a texel
 * per cell: distance in red, the cell's direction in green and blue, and its kind in alpha.
 *
 * Outside the Lens it is a dark floor with a faint grid. Two things show in every view, because they are the
 * technique's failure and its cost: a sealed pocket is hatched red, and the wavefront of a solve in progress
 * is a bright line. Inside the Lens each cell takes a colour from its distance to the gate, with a contour
 * every eight steps, and an arrow that points the way an agent standing there will walk.
 *
 * E21 Flow taught it; E41 Siege plays on it.
 */
export function createFlowGroundMaterial(
    stage: StageUniforms,
    field: DataTexture,
    widthCells: number,
    heightCells: number,
    cellM: number,
) {
    const material = new MeshBasicNodeMaterial()
    /** Where the grid's first corner is in the world, x and z. */
    const corner = uniform(new Vector2((-widthCells * cellM) / 2, (-heightCells * cellM) / 2))
    // World metres to cells. The grid's y axis is the world's z.
    const p = positionWorld.xz.sub(corner).div(cellM)
    const cell = floor(p).clamp(vec2(0, 0), vec2(widthCells - 1, heightCells - 1))
    const local = fract(p).sub(0.5)
    const texel = textureLoad(field, ivec2(cell.x.toInt(), cell.y.toInt()))
    const kind = texel.a.mul(255)
    const sealed = between(kind, 40, 128)
    const front = between(kind, 128, 212)
    const wall = step(212, kind)

    // The floor.
    const line = max(step(0.47, abs(local.x)), step(0.47, abs(local.y)))
    const floorColour = mix(vec3(0.05, 0.056, 0.07), vec3(0.085, 0.095, 0.12), line)
    const plain = mix(floorColour, vec3(0.02, 0.022, 0.03), wall)

    // The field: red holds half the distance, so a contour every eight steps is every four units.
    const dist = texel.r.mul(255)
    const near = vec3(1, 0.7, 0.22)
    const far = vec3(0.07, 0.16, 0.42)
    const heat = mix(near, far, dist.div(96).min(1).pow(0.7))
    const contour = step(fract(dist.div(4)), 0.2)
    const heatColour = heat.mul(mix(float(0.5), float(0.85), contour))

    // The arrow. Green and blue hold the step along x and z as 0, 127 or 254.
    const dir = texel.gb.mul(255 / 127).sub(1)
    const has = step(0.5, abs(dir.x).add(abs(dir.y)))
    const forward = normalize(dir.add(vec2(1e-4, 0)))
    const along = dot(local, forward)
    const across = abs(local.x.mul(forward.y).sub(local.y.mul(forward.x)))
    const shaft = step(across, 0.045).mul(between(along, -0.3, 0.12))
    const head = between(along, 0.1, 0.38).mul(step(across, float(0.38).sub(along).mul(0.62)))
    const arrow = max(shaft, head).mul(has)
    const mapped = mix(mix(heatColour, vec3(0.96, 0.98, 1), arrow.mul(0.9)), vec3(0.015, 0.017, 0.024), wall)

    const lens = lensMask(stage)
    const shown = mix(lit(stage, plain, vec3(0, 1, 0)), mapped, lens)
    // Sealed: hatched red, the shared language's "unreachable" (colour and pattern both).
    const withSealed = mix(shown, swatch(PALETTE.regionSealed.hex), hatch(9).mul(0.7).mul(sealed))
    // The wavefront: blueprint ink, brighter inside the Lens.
    const withFront = mix(withSealed, swatch(PALETTE.ink.hex), front.mul(mix(float(0.55), float(0.95), lens)))
    material.colorNode = vec4(fogged(stage, withFront, positionWorld), 1)
    material.fog = false
    return { material, corner }
}
