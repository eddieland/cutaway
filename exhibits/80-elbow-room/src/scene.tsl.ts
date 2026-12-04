import { Vector3 } from 'three'
import { float, length, mix, positionWorld, smoothstep, step, uniform, vec3, vec4 } from 'three/tsl'
import { MeshBasicNodeMaterial } from 'three/webgpu'

import { PALETTE } from '@cutaway/core'
import { fogged, lensMask, lit, swatch } from '@cutaway/gfx'
import type { StageUniforms } from '@cutaway/gfx'

/**
 * The ground: lawn where tiles exist, the dark stage where they do not. Under the Lens it becomes the grid the
 * park is computed on: a thin line round every cell, which proposes one candidate, and a bold one round every tile.
 */
export function createParkGround(stage: StageUniforms, cellM: number, tileM: number) {
    const material = new MeshBasicNodeMaterial()
    /** Center x, center z and radius of the ground that exists, in meters. */
    const island = uniform(new Vector3(0, 0, 0))
    const fromCenter = length(positionWorld.xz.sub(island.xy))
    const onIsland = float(1).sub(smoothstep(island.z.sub(cellM), island.z, fromCenter))
    const shaded = lit(stage, vec3(0.13, 0.22, 0.13), vec3(0, 1, 0))

    const inCell = positionWorld.xz.div(cellM).fract()
    const cellLine = float(1).sub(step(0.05, inCell.x).mul(step(0.05, inCell.y)))
    const inTile = positionWorld.xz.div(tileM).fract()
    const tileLine = float(1).sub(step(0.012, inTile.x).mul(step(0.012, inTile.y)))
    const ink = swatch(PALETTE.ink.hex)
    const blueprint = mix(mix(shaded.mul(0.3), ink.mul(0.35), cellLine), ink, tileLine)
    const lensed = mix(shaded, blueprint, lensMask(stage))

    const color = mix(stage.stageColor, lensed, onIsland)
    material.colorNode = vec4(fogged(stage, color, positionWorld), 1)
    material.fog = false
    return { material, island }
}
