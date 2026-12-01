import type { Texture } from 'three'
import {
    abs,
    cameraPosition,
    float,
    fract,
    fwidth,
    mix,
    normalGeometry,
    positionWorld,
    smoothstep,
    step,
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

/** Where the Lens cuts the diorama open: a plane across z. */
export interface Cut {
    readonly sliceZ: UniformNode<'float', number>
    readonly threshold: UniformNode<'float', number>
}

export function createCut(): Cut {
    return { sliceZ: uniform(32), threshold: uniform(0) }
}

/** 1 for a fragment on the camera's side of the cut, inside the Lens: the part taken away. */
function cutAway(stage: StageUniforms, cut: Cut) {
    const side = cameraPosition.z.sub(cut.sliceZ).sign()
    return step(0.5, lensMask(stage)).mul(step(0, positionWorld.z.sub(cut.sliceZ).mul(side)))
}

/** The blocks, coloured from the kit's palette as E52 draws them; under the Lens, cut open at the slice. */
export function createRockMaterial(stage: StageUniforms, palette: Texture, cut: Cut): MeshBasicNodeMaterial {
    const material = new MeshBasicNodeMaterial()
    const shaded = lit(stage, texture(palette, uv()).rgb, normalGeometry.toVarying())
    material.colorNode = vec4(fogged(stage, mix(shaded, shaded.mul(0.45), lensMask(stage)), positionWorld), 1)
    const removed = cutAway(stage, cut)
    material.maskNode = removed.lessThan(0.5)
    material.fog = false
    return material
}

/**
 * The density field on the cut, seen only under the Lens: the rock's cross-section, darkened, with a contour every
 * quarter unit of density, and the threshold's contour drawn bold round its edge. Air is left open. `field` holds
 * density at the slice, a byte a block: 0 is -1.5, 255 is +1.5.
 */
export function createSliceMaterial(stage: StageUniforms, field: Texture, cut: Cut): MeshBasicNodeMaterial {
    const material = new MeshBasicNodeMaterial()
    const density = texture(field, uv()).r.mul(3).sub(1.5)
    const contours = density.mul(4)
    const toLine = abs(fract(contours.sub(0.5)).sub(0.5)).div(fwidth(contours).max(1e-4))
    const line = float(1).sub(smoothstep(0.5, 1.5, toLine))
    const fromThreshold = abs(density.sub(cut.threshold)).div(fwidth(density).max(1e-4))
    const bold = float(1).sub(smoothstep(1, 2.5, fromThreshold))
    const solid = step(cut.threshold, density)
    const ground = mix(swatch(PALETTE.stage.hex).mul(1.6), swatch(PALETTE.drawn.hex).mul(0.22), solid)
    const inked = mix(ground, swatch(PALETTE.ink.hex), line.mul(0.55))
    const colour = mix(inked, swatch(PALETTE.frustum.hex), bold)
    material.colorNode = vec4(colour, 1)
    // Only the rock is cut: where the slice is air, it is see-through, and the cave beyond shows.
    material.maskNode = lensMask(stage).greaterThan(0.5).and(solid.add(bold).greaterThan(0.5))
    material.side = DoubleSide
    material.fog = false
    return material
}
