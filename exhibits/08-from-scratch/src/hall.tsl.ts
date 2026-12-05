import { float, fwidth, max, min, mix, normalWorld, positionWorld, smoothstep, vec3, vec4 } from 'three/tsl'
import { MeshBasicNodeMaterial } from 'three/webgpu'

import { PALETTE } from '@cutaway/core'
import { fogged, lensMask, lit, swatch } from '@cutaway/gfx'
import type { StageUniforms } from '@cutaway/gfx'

/**
 * The hall's own surfaces: dark slate with a blueprint grid drawn on every level top, a line each meter, so the
 * floor reads as a drawing board and the screens are the brightest things in the room.
 */
export function createHallMaterial(stage: StageUniforms): MeshBasicNodeMaterial {
    const material = new MeshBasicNodeMaterial()
    const top = smoothstep(0.5, 0.9, normalWorld.y)
    // Things that stand on the floor are a little paler than the floor.
    const raised = smoothstep(0.02, 0.2, positionWorld.y)
    const slate = mix(vec3(0.035, 0.04, 0.055), vec3(0.075, 0.085, 0.11), raised)
    const cell = positionWorld.xz.fract()
    const toLine = min(min(cell.x, float(1).sub(cell.x)), min(cell.y, float(1).sub(cell.y)))
    const width = max(fwidth(positionWorld.x), fwidth(positionWorld.z))
    const line = float(1)
        .sub(smoothstep(0, width.mul(1.5), toLine))
        .mul(top)
    const shaded = lit(stage, slate, normalWorld)
    const drawn = mix(shaded, swatch(PALETTE.ink.hex), line.mul(0.16))
    const dimmed = mix(drawn, drawn.mul(0.5), lensMask(stage))
    material.colorNode = vec4(fogged(stage, dimmed, positionWorld), 1)
    material.fog = false
    return material
}
