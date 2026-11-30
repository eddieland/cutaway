import { float, mix, positionWorld, step, vec2, vec3, vec4 } from 'three/tsl'
import { MeshBasicNodeMaterial } from 'three/webgpu'
import type { Node } from 'three/webgpu'

import type { TownLayout } from '@cutaway/core'

import { fogged, lensMask, lit } from './stage.tsl.ts'
import type { StageUniforms } from './stage.tsl.ts'

function band(value: Node<'float'>, from: number, to: number): Node<'float'> {
    return step(from, value).mul(step(value, to))
}

/**
 * The town's ground, painted procedurally from the same layout numbers the scatter used:
 * asphalt streets with centre dashes, a pale sidewalk ring, and darker lots. One quad, no
 * texture, so the streets cost nothing to "load".
 */
export function createTownGroundMaterial(stage: StageUniforms, layout: TownLayout): MeshBasicNodeMaterial {
    const material = new MeshBasicNodeMaterial()
    const p = positionWorld.xz.sub(vec2(layout.originX, layout.originZ))
    const townW = layout.blocksX * layout.pitchX - layout.streetW
    const townD = layout.blocksZ * layout.pitchZ - layout.streetW
    // A ring road surrounds the town, so "inside" extends one street beyond the last block.
    const inTown = band(p.x, -layout.streetW, townW + layout.streetW).mul(
        band(p.y, -layout.streetW, townD + layout.streetW),
    )
    const cell = vec2(p.x.mod(layout.pitchX), p.y.mod(layout.pitchZ))
    const inBlock = band(cell.x, 0, layout.blockW)
        .mul(band(cell.y, 0, layout.blockD))
        .mul(band(p.x, 0, townW))
        .mul(band(p.y, 0, townD))
    const s = layout.sidewalkW
    const inLots = band(cell.x, s, layout.blockW - s).mul(band(cell.y, s, layout.blockD - s))

    // Centre-line dashes: along X-running streets and along Z-running streets.
    const midZ = layout.blockD + layout.streetW / 2
    const midX = layout.blockW + layout.streetW / 2
    const dashX = band(cell.y, midZ - 0.022, midZ + 0.022).mul(step(0.5, p.x.mul(1.4).fract()))
    const dashZ = band(cell.x, midX - 0.022, midX + 0.022).mul(step(0.5, p.y.mul(1.4).fract()))
    const dash = dashX.add(dashZ).min(1).mul(float(1).sub(inBlock))

    const asphalt = vec3(0.05, 0.055, 0.07)
    const sidewalk = vec3(0.34, 0.35, 0.38)
    const lots = vec3(0.13, 0.17, 0.15)
    const paint = vec3(0.75, 0.7, 0.5)
    const block = mix(sidewalk, lots, inLots)
    const street = mix(asphalt, paint, dash)
    const albedo = mix(vec3(0.03, 0.035, 0.045), mix(street, block, inBlock), inTown)

    const shaded = lit(stage, albedo, vec3(0, 1, 0))
    const dimmed = mix(shaded, shaded.mul(0.45), lensMask(stage))
    material.colorNode = vec4(fogged(stage, dimmed, positionWorld), 1)
    material.fog = false
    return material
}
