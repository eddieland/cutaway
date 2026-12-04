import type { Texture } from 'three'
import { cameraPosition, mix, normalGeometry, positionWorld, step, texture, uniform, uv, vec4 } from 'three/tsl'
import { MeshBasicNodeMaterial } from 'three/webgpu'
import type { UniformNode } from 'three/webgpu'

import { fogged, lensMask, lit } from '@cutaway/gfx'
import type { StageUniforms } from '@cutaway/gfx'

/** Where the Lens cuts the hill open: a plane across z. */
export interface Cut {
    readonly sliceZ: UniformNode<'float', number>
}

export function createCut(): Cut {
    return { sliceZ: uniform(32) }
}

/**
 * Faceted rock: flat-shaded, colored from the kit's palette, the wing's second look (EXHIBITS, art direction).
 * Under the Lens the half of the hill nearer the camera is taken away at the slice, and the rest is darkened so
 * that the grid's marks read against it.
 */
export function createRockMaterial(stage: StageUniforms, palette: Texture, cut: Cut): MeshBasicNodeMaterial {
    const material = new MeshBasicNodeMaterial()
    const shaded = lit(stage, texture(palette, uv()).rgb, normalGeometry.toVarying())
    const lens = lensMask(stage)
    material.colorNode = vec4(fogged(stage, mix(shaded, shaded.mul(0.4), lens), positionWorld), 1)
    const side = cameraPosition.z.sub(cut.sliceZ).sign()
    const removed = step(0.5, lens).mul(step(0, positionWorld.z.sub(cut.sliceZ).mul(side)))
    material.maskNode = removed.lessThan(0.5)
    material.fog = false
    return material
}
