import type { Texture } from 'three'
import {
    abs,
    attribute,
    dot,
    float,
    fract,
    fwidth,
    max,
    min,
    mix,
    modelWorldMatrix,
    normalGeometry,
    normalize,
    positionGeometry,
    positionWorld,
    smoothstep,
    texture,
    uniform,
    uv,
    vec4,
} from 'three/tsl'
import { DoubleSide, MeshBasicNodeMaterial } from 'three/webgpu'
import type { UniformNode } from 'three/webgpu'

import { PALETTE } from '@cutaway/core'
import { fogged, lensMask, lit, swatch } from '@cutaway/gfx'
import type { StageUniforms } from '@cutaway/gfx'

/** How far the planet is unfolded, as the material needs it. */
export interface Unfold {
    /** 0: on the ball. 1: on its cube face, or on the flat sheet. */
    readonly flatten: UniformNode<'float', number>
    /** How strongly the grid lines show outside the Lens: they come up as the planet opens. */
    readonly grid: UniformNode<'float', number>
}

export function createUnfold(): Unfold {
    return { flatten: uniform(0), grid: uniform(0) }
}

/**
 * The planet's ground and its towns, in one material. Each vertex has two places, on the ball and unfolded, and
 * the vertex stage slides between them; the hinges that open the cube into a cross are the meshes' own matrices.
 * Under the Lens a cell is colored by its area, with the grid drawn over it.
 */
export function createPlanetMaterial(stage: StageUniforms, palette: Texture, unfold: Unfold): MeshBasicNodeMaterial {
    const material = new MeshBasicNodeMaterial()
    material.positionNode = mix(positionGeometry, attribute('flatPosition', 'vec3'), unfold.flatten)
    const normalLocal = normalize(mix(normalGeometry, attribute('flatNormal', 'vec3'), unfold.flatten))
    const normalWorld = normalize(modelWorldMatrix.mul(vec4(normalLocal, 0)).xyz).toVarying()

    const shaded = lit(stage, texture(palette, uv()).rgb, normalWorld)
    const facing = max(dot(normalWorld, stage.keyDirection), 0).mul(0.45).add(0.55)
    const byArea = attribute('lensColor', 'vec3').toVarying().mul(facing)

    const grid = attribute('grid', 'vec2').toVarying()
    const toLine = abs(fract(grid.sub(0.5)).sub(0.5)).div(fwidth(grid).max(1e-5))
    const line = float(1).sub(smoothstep(0.6, 1.6, min(toLine.x, toLine.y)))

    const lens = lensMask(stage)
    const ground = mix(shaded, byArea, lens)
    const inked = mix(ground, swatch(PALETTE.ink.hex), line.mul(max(lens.mul(0.8), unfold.grid.mul(0.55))))
    material.colorNode = vec4(fogged(stage, inked, positionWorld), 1)
    // Unfolded, the cross and the sheet can be seen from behind.
    material.side = DoubleSide
    material.fog = false
    return material
}
