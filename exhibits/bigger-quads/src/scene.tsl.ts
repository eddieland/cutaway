import type { Texture } from 'three'
import { attribute, fwidth, min, mix, normalGeometry, positionWorld, step, texture, uv, vec4 } from 'three/tsl'
import { MeshBasicNodeMaterial } from 'three/webgpu'

import { PALETTE } from '@cutaway/core'
import { fogged, lensMask, lit, swatch } from '@cutaway/gfx'
import type { StageUniforms } from '@cutaway/gfx'

/** How wide a quad's outline is drawn, in pixels. */
const OUTLINE_PX = 1.1
/** And never wider than this much of a block. */
const OUTLINE_BLOCKS = 0.2

/**
 * The voxel surface, colored from the kit's palette, exactly as E6.3 draws it.
 *
 * Under the Lens every quad is outlined. The `rect` attribute says where a fragment is inside
 * its own quad and how big that quad is (technique.ts), so the distance to the nearest edge
 * is a subtraction. Dividing by how fast the position changes from one pixel to the next
 * turns that distance into pixels, which keeps the lines one pixel wide near and far.
 */
export function createQuadMaterial(stage: StageUniforms, palette: Texture): MeshBasicNodeMaterial {
    const material = new MeshBasicNodeMaterial()
    const shaded = lit(stage, texture(palette, uv()).rgb, normalGeometry.toVarying())

    const rect = attribute<'vec4'>('rect', 'vec4').toVarying()
    const pixel = fwidth(rect.xy).max(1e-5)
    const toEdgeBlocks = min(rect.xy, rect.zw.sub(rect.xy))
    const toEdgePx = toEdgeBlocks.div(pixel)
    // Never more than the outer fifth of a block, so far-away unit squares stay squares and not solid ink.
    const outline = step(min(toEdgePx.x, toEdgePx.y), OUTLINE_PX).mul(
        step(min(toEdgeBlocks.x, toEdgeBlocks.y), OUTLINE_BLOCKS),
    )
    const blueprint = mix(shaded.mul(0.4), swatch(PALETTE.ink.hex), outline.mul(0.85))

    material.colorNode = vec4(fogged(stage, mix(shaded, blueprint, lensMask(stage)), positionWorld), 1)
    material.fog = false
    return material
}
