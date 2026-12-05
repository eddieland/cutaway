import type { Texture } from 'three'
import { distance, float, length, mix, normalGeometry, positionWorld, step, texture, uv, vec2, vec4 } from 'three/tsl'
import { MeshBasicNodeMaterial } from 'three/webgpu'

import { BLOCK_UV, MASONRY, blockUvAt } from '@cutaway/core'
import { fogged, lensMask, lit } from '@cutaway/gfx'
import type { StageUniforms } from '@cutaway/gfx'

/**
 * The chunk material, with this exhibit's Lens: everything the function made goes dark, and what the player
 * placed stays lit.
 *
 * No extra data says which is which. The terrain function never makes cut stone, and cut stone is all the player
 * places, so a fragment whose color comes from that one swatch of the palette is the player's. Dug blocks have no
 * fragments to light: the exhibit draws those as wire boxes.
 */
export function createSaveMaterial(stage: StageUniforms, palette: Texture): MeshBasicNodeMaterial {
    const material = new MeshBasicNodeMaterial()
    material.name = 'only-what-changed-chunk'
    const normal = normalGeometry.toVarying()
    const open = length(normal)
    const shaded = lit(stage, texture(palette, uv()).rgb, normal).mul(open)
    const stone = blockUvAt(MASONRY, 0)
    const placed = float(1).sub(step(0.002, distance(uv(), vec2(BLOCK_UV[stone] ?? 0, BLOCK_UV[stone + 1] ?? 0))))
    const underLens = mix(shaded.mul(0.16), shaded.mul(1.3).add(0.08), placed)
    const base = mix(shaded, underLens, lensMask(stage))
    material.colorNode = vec4(fogged(stage, base, positionWorld), 1)
    material.fog = false
    return material
}
