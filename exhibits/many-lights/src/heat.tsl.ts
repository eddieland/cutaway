import type ClusteredLightsNode from 'three/examples/jsm/tsl/lighting/ClusteredLightsNode.js'
import { clamp, float, int, mix, output, screenCoordinate, select, step, vec3, vec4 } from 'three/tsl'
import type { Node } from 'three/webgpu'

import { LOD_RAMP } from '@cutaway/core'
import { lensMask, swatch } from '@cutaway/gfx'
import type { StageUniforms } from '@cutaway/gfx'

/** Lights in a cell at which the ramp reaches white. */
const HOT_AT = 12

/**
 * The Lens for E5.2: under it, a lit material's output is replaced by how many lights the pixel's cell holds, read
 * from three's addon with its own debug helper. The heat ramp is the gallery's LOD ramp run the other way: deep red for
 * one light, white for a dozen or more; a cell with none is left nearly black. Thin lines mark the screen tiles.
 */
export function heatOutput(stage: StageUniforms, node: ClusteredLightsNode): Node<'vec4'> {
    const count = node.getClusterLightCount(int(-1)).toFloat()
    const t = clamp(count.div(HOT_AT), 0, 1)
    const red = swatch(LOD_RAMP[6])
    const orange = swatch(LOD_RAMP[3])
    const white = swatch(LOD_RAMP[0])
    const warm = mix(mix(red, orange, t.mul(2)), mix(orange, white, t.mul(2).sub(1)), step(0.5, t))
    const heat = select(count.greaterThan(0.5), warm, vec3(0.05, 0.06, 0.09))
    // Tile edges: a pixel at the start of a tile, in drawing-buffer pixels, which is what the addon's tiles are in.
    const tile = float(node.tileSize)
    const onEdge = step(screenCoordinate.x.mod(tile), float(1)).max(step(screenCoordinate.y.mod(tile), float(1)))
    const lensed = vec4(mix(heat, vec3(0.55, 0.83, 1), onEdge.mul(0.35)), 1)
    return mix(output, lensed, lensMask(stage))
}
