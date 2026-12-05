import type { Data3DTexture, Texture } from 'three'
import {
    abs,
    cameraPosition,
    clamp,
    float,
    floor,
    fract,
    ivec3,
    max,
    mix,
    normalGeometry,
    positionWorld,
    pow,
    step,
    texture,
    texture3DLoad,
    uniform,
    uv,
    vec3,
    vec4,
} from 'three/tsl'
import { DoubleSide, MeshBasicNodeMaterial } from 'three/webgpu'
import type { Node, UniformNode } from 'three/webgpu'

import { HILL_X, HILL_Y, HILL_Z, LOD_RAMP, PALETTE } from '@cutaway/core'
import { fogged, hatch, lensMask, lit, swatch } from '@cutaway/gfx'
import type { StageUniforms } from '@cutaway/gfx'

/** Where the Lens cuts the hill open: a plane across z, as E6.8's does. */
export interface Cut {
    readonly sliceZ: UniformNode<'float', number>
}

export function createCut(): Cut {
    return { sliceZ: uniform(32) }
}

/** 1 for a fragment on the camera's side of the cut, inside the Lens: the part taken away. */
function cutAway(stage: StageUniforms, cut: Cut): Node<'float'> {
    const side = cameraPosition.z.sub(cut.sliceZ).sign()
    return step(0.5, lensMask(stage)).mul(step(0, positionWorld.z.sub(cut.sliceZ).mul(side)))
}

/**
 * What the texel of the cell holding `point` says, as a number 0 to 255: a light level in air, 255 in rock. This
 * is the answer to spike SW2 (D76): the level reaches the pixel through one 3D texture, read at the fragment's
 * own cell with no filtering, so a changed torch costs one small upload and no mesh is built again. The texture's
 * rows are the hill's z and its layers the hill's y, the order `hillIndex` stores cells in.
 */
function texelAt(levels: Data3DTexture, point: Node<'vec3'>): Node<'float'> {
    const cell = clamp(floor(point), vec3(0, 0, 0), vec3(HILL_X - 1, HILL_Y - 1, HILL_Z - 1))
    return texture3DLoad(levels, ivec3(cell.xzy)).r.mul(255).round()
}

/** How bright a level looks: each step from the torch keeps four fifths of the light. 0 for level 0. */
function glowOf(level: Node<'float'>): Node<'float'> {
    return pow(0.8, float(15).sub(level)).mul(step(0.5, level))
}

/** The shared heat ramp, for light: white at 15, through orange, to deep red at 1. */
function rampOf(level: Node<'float'>): Node<'vec3'> {
    const t = clamp(level.sub(1).div(14), 0, 1)
    const low = mix(swatch(LOD_RAMP[6]), swatch(LOD_RAMP[3]), clamp(t.mul(2), 0, 1))
    return mix(low, swatch(LOD_RAMP[0]), clamp(t.mul(2).sub(1), 0, 1))
}

const TORCH_COLOR = vec3(2.1, 1.3, 0.62)
const MOON = vec3(0.2, 0.26, 0.4)

/**
 * The blocks by night. Moonlight is the stage's rig turned down and blued; everything else is the level of the air
 * cell in front of the face, half a block out along its normal. Under the Lens the face is flat-colored by that
 * level, and the hill is cut open at the slice.
 */
export function createRockMaterial(
    stage: StageUniforms,
    palette: Texture,
    levels: Data3DTexture,
    cut: Cut,
): MeshBasicNodeMaterial {
    const material = new MeshBasicNodeMaterial()
    const normal = normalGeometry.toVarying()
    const albedo = texture(palette, uv()).rgb
    const texel = texelAt(levels, positionWorld.add(normal.mul(0.5)))
    // A face on the hill's own edge looks out of the grid; the clamp gives it its own rock, which is no light.
    const level = texel.mul(step(texel, 15.5))
    const moonlit = lit(stage, albedo, normal).mul(MOON)
    const shaded = moonlit.add(albedo.mul(TORCH_COLOR).mul(glowOf(level)))
    const flat = mix(moonlit.mul(0.6), rampOf(level).mul(0.85), step(0.5, level))
    material.colorNode = vec4(fogged(stage, mix(shaded, flat, lensMask(stage)), positionWorld), 1)
    material.maskNode = cutAway(stage, cut).lessThan(0.5)
    material.fog = false
    return material
}

/**
 * The cut, seen only under the Lens: one layer of the hill as a map. Rock is dark and hatched; lit air is the ramp's
 * color for its level, a square a cell with ink between; unlit air is left open, and the cave beyond shows.
 */
export function createSliceMaterial(stage: StageUniforms, levels: Data3DTexture, cut: Cut): MeshBasicNodeMaterial {
    const material = new MeshBasicNodeMaterial()
    const texel = texelAt(levels, vec3(positionWorld.x, positionWorld.y, cut.sliceZ))
    const solid = step(15.5, texel)
    const level = texel.mul(float(1).sub(solid))
    const rock = swatch(PALETTE.stage.hex).mul(mix(1.8, 3.2, hatch(7)))
    const fromEdge = abs(fract(positionWorld.xy).sub(0.5)).mul(2)
    const grid = step(0.9, max(fromEdge.x, fromEdge.y))
    const air = mix(rampOf(level).mul(0.9), swatch(PALETTE.stage.hex), grid.mul(0.7))
    material.colorNode = vec4(mix(air, rock, solid), 1)
    material.maskNode = lensMask(stage).greaterThan(0.5).and(solid.add(level).greaterThan(0.5))
    material.side = DoubleSide
    material.fog = false
    return material
}

/** A torch's flame or the lantern: a small box that is its own light, cut away with the rock under the Lens. */
export function createFlameMaterial(stage: StageUniforms, cut: Cut, hex: number): MeshBasicNodeMaterial {
    const material = new MeshBasicNodeMaterial()
    material.colorNode = vec4(swatch(hex), 1)
    material.maskNode = cutAway(stage, cut).lessThan(0.5)
    material.fog = false
    return material
}
