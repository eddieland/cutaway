import { Vector4 } from 'three'
import type { Texture } from 'three'
import {
    cos,
    ivec2,
    max,
    mix,
    normalGeometry,
    positionGeometry,
    screenUV,
    sin,
    texture,
    textureLoad,
    uint,
    uniform,
    vec3,
    vec4,
} from 'three/tsl'
import { MeshBasicNodeMaterial } from 'three/webgpu'
import type { Node } from 'three/webgpu'

import { PALETTE, lodRampHex } from '@cutaway/core'
import { createCrowdMaterial, fogged, hatch, lensMask, lit, swatch } from '@cutaway/gfx'
import type { CrowdTextures, StageUniforms } from '@cutaway/gfx'

/** The crowd switches the materials share: x is the pose table (1 plays, 0 holds the first frame). */
export function createCrowdSwitches() {
    return uniform(new Vector4(1, 0, 0, 0))
}
export type CrowdSwitches = ReturnType<typeof createCrowdSwitches>

function rotateY(v: Node<'vec3'>, yaw: Node<'float'>): Node<'vec3'> {
    const c = cos(yaw)
    const s = sin(yaw)
    return vec3(v.x.mul(c).add(v.z.mul(s)), v.y, v.z.mul(c).sub(v.x.mul(s)))
}

/** Level 0: E22's posed skeleton, for the survivor `index` names. Under the Lens, E22's own colours: by bone. */
export function createWalkerMaterial(
    stage: StageUniforms,
    tex: CrowdTextures,
    index: Node<'uint'>,
    switches: CrowdSwitches,
): MeshBasicNodeMaterial {
    return createCrowdMaterial(stage, tex, { index, animate: switches.x }).material
}

/**
 * Level 1: a box the height of a walker, in its palette's colour. E06's chains end in a box; so does this one.
 * Under the Lens, the level heat ramp's colour for a coarser level.
 */
export function createWalkerBoxMaterial(stage: StageUniforms, tex: CrowdTextures, index: Node<'uint'>) {
    const material = new MeshBasicNodeMaterial()
    const w = uint(tex.instancesWidth)
    const first = index.mul(uint(2))
    const place = textureLoad(tex.instances, ivec2(first.mod(w).toInt(), first.div(w).toInt())).toVar()
    const world = rotateY(positionGeometry, place.z).add(vec3(place.x, 0, place.y))
    material.positionNode = world
    const shaded = lit(stage, vec3(0.78, 0.74, 0.66), rotateY(normalGeometry, place.z).toVarying())
    const coloured = mix(shaded, swatch(lodRampHex(2)), lensMask(stage).mul(0.7))
    material.colorNode = vec4(fogged(stage, coloured, world.toVarying()), 1)
    material.fog = false
    return material
}

/**
 * Occlusion's rejects: the same skeleton, orange and hatched, drawn over everything but only where the Lens is, or
 * in the observer view. Orange wire is "rejected by occlusion" in the shared colour language; the hatch pairs it with
 * a pattern so colour is not the only sign.
 */
export function createGhostMaterial(
    stage: StageUniforms,
    tex: CrowdTextures,
    index: Node<'uint'>,
    switches: CrowdSwitches,
): MeshBasicNodeMaterial {
    const { material } = createCrowdMaterial(stage, tex, { index, animate: switches.x })
    const orange = swatch(PALETTE.rejectedOcclusion.hex)
    material.colorNode = vec4(mix(orange, orange.mul(0.3), hatch(6)), 1)
    material.opacityNode = max(lensMask(stage), stage.xray)
    material.alphaTest = 0.5
    material.depthTest = false
    material.depthWrite = false
    material.transparent = false
    return material
}

/** Puts the picture the exhibit drew into its own target on the screen: a quad over the whole canvas (as E05's). */
export function createPresentMaterial(picture: Texture): MeshBasicNodeMaterial {
    const material = new MeshBasicNodeMaterial()
    material.vertexNode = vec4(positionGeometry.xy.mul(2), 0, 1)
    material.colorNode = vec4(texture(picture, screenUV).rgb, 1)
    material.depthTest = false
    material.depthWrite = false
    material.fog = false
    return material
}
