import { Color } from 'three'
import {
    dot,
    float,
    fract,
    mix,
    normalGeometry,
    positionGeometry,
    screenCoordinate,
    sin,
    step,
    texture,
    uint,
    uniform,
    uv,
    vec2,
    vec3,
    vec4,
} from 'three/tsl'
import { MeshBasicNodeMaterial } from 'three/webgpu'
import type { Node } from 'three/webgpu'

import { LOD_COVER_ALL, LOD_RAMP } from '@cutaway/core'

import { firstSlotUniform, instanceLookup, rotateY } from './instances.tsl.ts'
import type { InstanceTextures } from './instances.tsl.ts'
import { fogged, lensMask, lit } from './stage.tsl.ts'
import type { StageUniforms } from './stage.tsl.ts'

const RAMP_COLORS = LOD_RAMP.map((hex) => new Color(hex))
const LAST_RAMP = RAMP_COLORS.length - 1

/** Per-object uniform: the heat-ramp colour of the level a mesh draws, from `userData.level`. */
export function lodRampUniform(): Node<'color'> {
    return uniform(new Color(LOD_RAMP[0])).onObjectUpdate(({ object }) => {
        const level: unknown = object?.userData['level']
        return RAMP_COLORS[typeof level === 'number' ? Math.min(LAST_RAMP, Math.max(0, level)) : 0]
    })
}

/**
 * A different value in [0, 1) at every pixel, the same every frame: the dither pattern a cross-fade is cut
 * from. This is "interleaved gradient noise" (Jimenez, 2014), chosen because neighbouring pixels get
 * well-spread values from two multiplies, with no texture to fetch.
 */
export function ditherNoise(): Node<'float'> {
    return fract(fract(dot(screenCoordinate.xy, vec2(0.067_110_56, 0.005_837_15))).mul(52.982_918_9))
}

/**
 * Kit models drawn through the slot list, with the two things LOD selection adds.
 *
 * The cross-fade. A slot's flags say what share of the dither pattern this entry of the object covers
 * (`packLodSlots` in core). The level fading in keeps the pixels whose pattern value is under the threshold;
 * the level fading out keeps the rest. Every pixel belongs to exactly one of them, so nothing is blended.
 *
 * The Lens. Inside it each level is tinted along the heat ramp: white is the full model, deep red the simplest.
 */
export function createLodMaterial(stage: StageUniforms, tex: InstanceTextures): MeshBasicNodeMaterial {
    const material = new MeshBasicNodeMaterial()
    const inst = instanceLookup(tex, firstSlotUniform(), false)

    // The same sway as the plain instance material, so a bush does not jump when its level changes.
    const phase = inst.position.x.mul(3.1).add(inst.position.z.mul(1.7))
    const lean = sin(stage.timeS.mul(1.9).add(phase)).mul(inst.sway).mul(positionGeometry.y)
    const local = positionGeometry.add(vec3(lean, 0, lean.mul(0.6)))
    const world = rotateY(local.mul(inst.scale), inst.yaw).add(inst.position)
    material.positionNode = world

    const worldVarying = world.toVarying()
    const normalVarying = rotateY(normalGeometry, inst.yaw).toVarying()
    // A little over 1 for a settled object, so that no pattern value can reach it.
    const cover = inst.flags.bitAnd(uint(LOD_COVER_ALL)).toFloat().div(LOD_COVER_ALL).add(0.004).toVarying()
    const fadingOut = inst.flags.shiftRight(uint(7)).toFloat().toVarying()
    const beyond = step(cover, ditherNoise())
    material.maskNode = mix(float(1).sub(beyond), beyond, fadingOut).greaterThan(0.5)

    const albedo = texture(tex.palette, uv()).rgb
    const shaded = lit(stage, albedo, normalVarying)
    // Under the Lens the level's colour replaces the model's own, and the shading stays so shapes still read.
    const brightness = dot(shaded, vec3(0.3, 0.5, 0.2)).add(0.22)
    const tinted = lodRampUniform().mul(brightness)
    material.colorNode = vec4(fogged(stage, mix(shaded, tinted, lensMask(stage)), worldVarying), 1)
    material.fog = false
    return material
}
