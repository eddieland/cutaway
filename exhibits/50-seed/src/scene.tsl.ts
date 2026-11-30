import { Vector3 } from 'three'
import { float, length, mix, positionWorld, smoothstep, step, uniform, vec3, vec4 } from 'three/tsl'
import { MeshBasicNodeMaterial } from 'three/webgpu'

import { PALETTE } from '@cutaway/core'
import { fogged, lensMask, lit, swatch } from '@cutaway/gfx'
import type { StageUniforms } from '@cutaway/gfx'

/**
 * The ground: grass where cells exist, the dark stage where they do not. Under the Lens it
 * becomes the grid the world is computed on, one square per cell.
 */
export function createSeedGround(stage: StageUniforms, cellM: number) {
    const material = new MeshBasicNodeMaterial()
    /** Centre x, centre z and radius of the ground that exists, in metres. */
    const island = uniform(new Vector3(0, 0, 0))
    const fromCentre = length(positionWorld.xz.sub(island.xy))
    const onIsland = float(1).sub(smoothstep(island.z.sub(cellM), island.z, fromCentre))
    const grass = vec3(0.12, 0.2, 0.13)
    const shaded = lit(stage, grass, vec3(0, 1, 0))

    // Cell borders: a thin line wherever either coordinate is close to a multiple of the cell size.
    const inCell = positionWorld.xz.div(cellM).fract()
    const edge = float(0.04)
    const onLine = float(1).sub(step(edge, inCell.x).mul(step(edge, inCell.y)))
    const blueprint = mix(shaded.mul(0.3), swatch(PALETTE.ink.hex).mul(0.6), onLine)
    const lensed = mix(shaded, blueprint, lensMask(stage))

    const colour = mix(stage.stageColor, lensed, onIsland)
    material.colorNode = vec4(fogged(stage, colour, positionWorld), 1)
    material.fog = false
    return { material, island }
}
