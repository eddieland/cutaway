import { Vector3 } from 'three'
import type { Texture } from 'three'
import { length, mix, normalGeometry, normalize, positionWorld, texture, uniform, uv, vec3, vec4 } from 'three/tsl'
import { MeshBasicNodeMaterial } from 'three/webgpu'

import { fogged, lensMask, lit } from '@cutaway/gfx'
import type { StageUniforms } from '@cutaway/gfx'

/** The grey of something whose colour has not arrived. */
const UNPAINTED = vec3(0.4, 0.42, 0.46)

/**
 * One material for every stage of the load. Two numbers, each 0 or 1 and eased between,
 * say what has arrived:
 *
 *   colour   0: everything is the same grey. 1: the kit's palette texture.
 *   light    0: an even, flat fill, just enough to tell one face from the next.
 *            1: the stage's light rig, and the occlusion the decode worker baked into the
 *               length of each normal (D23).
 *
 * Under the Lens the picture goes back to what the layout and the models alone give: grey
 * and unlit. It is the same branch, forced to 0.
 */
export function createStagedMaterial(stage: StageUniforms, palette: Texture) {
    const material = new MeshBasicNodeMaterial()
    const colour = uniform(0)
    const light = uniform(0)
    const lens = lensMask(stage)
    const normal = normalGeometry.toVarying()
    const n = normalize(normal)
    const albedo = mix(UNPAINTED, texture(palette, uv()).rgb, colour.mul(lens.oneMinus()))
    const flat = albedo.mul(n.y.mul(0.2).add(n.x.mul(0.1)).add(0.6))
    const full = lit(stage, albedo, normal).mul(length(normal))
    material.colorNode = vec4(fogged(stage, mix(flat, full, light.mul(lens.oneMinus())), positionWorld), 1)
    material.fog = false
    return { material, colour, light }
}

/** A crate on the loading dock: one flat colour under the stage's light. `tint` is that colour, as r, g, b. */
export function createCrateMaterial(stage: StageUniforms) {
    const material = new MeshBasicNodeMaterial()
    const tint = uniform(new Vector3(1, 1, 1))
    material.colorNode = vec4(fogged(stage, lit(stage, tint, normalGeometry.toVarying()), positionWorld), 1)
    material.fog = false
    return { material, tint }
}
