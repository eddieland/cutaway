import type { DataTexture } from 'three'
import {
    cameraPosition,
    dot,
    float,
    floor,
    fract,
    ivec2,
    max,
    mix,
    normalize,
    normalWorld,
    positionGeometry,
    positionWorld,
    pow,
    reflect,
    sin,
    step,
    textureLoad,
    vec2,
    vec3,
    vec4,
} from 'three/tsl'
import { MeshBasicNodeMaterial } from 'three/webgpu'
import type { Node } from 'three/webgpu'

import { PALETTE } from '@cutaway/core'
import { fogged, hatch, lensMask, lit, swatch } from '@cutaway/gfx'
import type { StageUniforms } from '@cutaway/gfx'

/** What the green channel of a bed texel says about its cell. */
export const STATE_ASLEEP = 0
export const STATE_AWAKE = 128
export const STATE_MOVED = 255

/** Slopes are drawn this many times steeper than they are, so a 10 mm ridge reads from a metre away. */
const RELIEF = 2.5
/**
 * A contour line every this many grains of height under the Lens: two millimetres. Closer than this, the
 * grain of speckle in the bed makes every line wander from cell to cell.
 */
const CONTOUR_GRAINS = 8

/**
 * The sand bed. The mesh is a flat grid with a vertex per cell, and its `position` attribute holds the cell's
 * column and row, not a place. The vertex stage reads the cell's height from a texture with a texel per cell
 * (grains in red), lifts the vertex, and takes a normal from the four neighbours. Only the texture changes
 * from frame to frame.
 *
 * Under the Lens the sand goes dark, with a contour line every two millimetres, and each cell shows whether the
 * simulation looked at it this tick (the texture's green): hatched green if it was checked, solid green if
 * its height changed, nothing if it slept.
 */
export function createSandMaterial(
    stage: StageUniforms,
    bed: DataTexture,
    grid: number,
    cellM: number,
    grainM: number,
): MeshBasicNodeMaterial {
    const material = new MeshBasicNodeMaterial()
    const centre = (grid - 1) / 2
    const column = positionGeometry.x
    const row = positionGeometry.z
    const grainsAt = (dx: number, dy: number): Node<'float'> => {
        const x = column
            .add(dx)
            .clamp(0, grid - 1)
            .toInt()
        const y = row
            .add(dy)
            .clamp(0, grid - 1)
            .toInt()
        return textureLoad(bed, ivec2(x, y)).r.mul(255)
    }
    const grains = grainsAt(0, 0)
    const world = vec3(column.sub(centre).mul(cellM), grains.mul(grainM), row.sub(centre).mul(cellM))
    material.positionNode = world
    const slopeX = grainsAt(-1, 0)
        .sub(grainsAt(1, 0))
        .mul(grainM * RELIEF)
    const slopeZ = grainsAt(0, -1)
        .sub(grainsAt(0, 1))
        .mul(grainM * RELIEF)
    const normal = normalize(vec3(slopeX, 2 * cellM, slopeZ)).toVarying()
    const grainsVarying = grains.toVarying()
    const cellVarying = vec2(column, row).toVarying()

    // The sand: pale, with a speckle per cell so it reads as grains and not as plaster.
    const cell = floor(cellVarying.add(0.5))
    const speckle = fract(sin(dot(cell, vec2(12.9898, 78.233))).mul(43_758.5453))
    const albedo = mix(vec3(0.74, 0.65, 0.5), vec3(0.88, 0.8, 0.65), speckle)
    const shaded = lit(stage, albedo, normal)

    // The Lens: blueprint contours, and the cells the simulation is looking at.
    const contour = step(fract(grainsVarying.div(CONTOUR_GRAINS)), 0.12)
    const relief = lit(stage, vec3(0.06, 0.075, 0.11), normal)
    const blueprint = mix(relief, swatch(PALETTE.ink.hex).mul(0.6), contour)
    const state = textureLoad(bed, ivec2(cell.x.toInt(), cell.y.toInt())).g
    const awake = step(0.25, state)
    const moved = step(0.75, state)
    const mark = max(moved.mul(0.9), awake.mul(hatch(6)).mul(0.75))
    const xray = mix(blueprint, swatch(PALETTE.cellAwake.hex), mark)

    const shown = mix(shaded, xray, lensMask(stage))
    material.colorNode = vec4(fogged(stage, shown, positionWorld), 1)
    material.fog = false
    return material
}

/** The table's wooden frame. */
export function createWoodMaterial(stage: StageUniforms): MeshBasicNodeMaterial {
    const material = new MeshBasicNodeMaterial()
    const grain = fract(
        positionWorld.x
            .mul(90)
            .add(positionWorld.z.mul(17))
            .add(sin(positionWorld.z.mul(40))),
    )
    const albedo = mix(vec3(0.3, 0.18, 0.1), vec3(0.36, 0.22, 0.12), step(0.5, grain))
    const shaded = lit(stage, albedo, normalWorld)
    material.colorNode = vec4(fogged(stage, mix(shaded, shaded.mul(0.4), lensMask(stage)), positionWorld), 1)
    material.fog = false
    return material
}

/** The steel ball: the rig's diffuse light and one hard highlight from the key light. */
export function createSteelMaterial(stage: StageUniforms): MeshBasicNodeMaterial {
    const material = new MeshBasicNodeMaterial()
    const n = normalize(normalWorld)
    const toEye = normalize(cameraPosition.sub(positionWorld))
    const glint = pow(max(dot(reflect(toEye.negate(), n), stage.keyDirection), 0), 48)
    const shaded = lit(stage, vec3(0.42, 0.44, 0.48), n).add(stage.keyColor.mul(glint).mul(1.4))
    // Under the Lens the ball is the frustum's pale ink: the thing that wakes the sand.
    const xray = mix(shaded, swatch(PALETTE.frustum.hex).mul(float(0.4).add(n.y.mul(0.5))), lensMask(stage))
    material.colorNode = vec4(fogged(stage, xray, positionWorld), 1)
    material.fog = false
    return material
}
