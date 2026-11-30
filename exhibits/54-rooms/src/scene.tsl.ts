import type { Texture } from 'three'
import {
    attribute,
    float,
    mix,
    normalGeometry,
    positionGeometry,
    positionWorld,
    smoothstep,
    step,
    texture,
    uniform,
    uv,
    vec3,
    vec4,
} from 'three/tsl'
import { MeshBasicNodeMaterial } from 'three/webgpu'

import { PALETTE } from '@cutaway/core'
import { fogged, hatch, lensMask, lit, swatch } from '@cutaway/gfx'
import type { StageUniforms } from '@cutaway/gfx'

/**
 * Floors and walls of a generated dungeon, coloured from the kit's palette.
 *
 * `progress` runs 0..1 as the dungeon assembles. Each vertex carries the moment it appears
 * (`aux.x`): before that it is not drawn, and for a short while after it the walls grow up
 * out of the floor. `aux.y` marks the floor of a sealed room, which is hatched red in every
 * view, because it is the failure the exhibit is about.
 */
export function createDungeonMaterial(stage: StageUniforms, palette: Texture) {
    const material = new MeshBasicNodeMaterial()
    const progress = uniform(1)
    const aux = attribute('aux', 'vec2')
    const risen = smoothstep(aux.x, aux.x.add(0.06), progress)
    material.positionNode = vec3(positionGeometry.x, positionGeometry.y.mul(risen), positionGeometry.z)
    material.maskNode = risen.toVarying().greaterThan(0.001)

    const normal = normalGeometry.toVarying()
    // Tile joints on anything that faces up: the grid the generator works on, and a sense of scale.
    const inTile = positionWorld.xz.fract()
    const joint = float(1).sub(step(0.035, inTile.x).mul(step(0.035, inTile.y)))
    const albedo = texture(palette, uv()).rgb.mul(float(1).sub(joint.mul(step(0.5, normal.y)).mul(0.22)))
    const shaded = lit(stage, albedo, normal)
    const sealed = aux.y.toVarying()
    const flagged = mix(shaded, swatch(PALETTE.regionSealed.hex), hatch(11).mul(0.75).mul(sealed))
    // Under the Lens the geometry steps back and the plan is drawn over it.
    const colour = mix(flagged, flagged.mul(0.32), lensMask(stage))
    material.colorNode = vec4(fogged(stage, colour, positionWorld), 1)
    material.fog = false
    return { material, progress }
}

/** The slab the dungeon is cut from: dark, flat, and dimmed under the Lens like everything else. */
export function createSlabMaterial(stage: StageUniforms): MeshBasicNodeMaterial {
    const material = new MeshBasicNodeMaterial()
    const shaded = lit(stage, vec3(0.022, 0.025, 0.033), vec3(0, 1, 0))
    const colour = mix(shaded, shaded.mul(0.4), lensMask(stage))
    material.colorNode = vec4(fogged(stage, colour, positionWorld), 1)
    material.fog = false
    return material
}
