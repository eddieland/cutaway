import type { DataTexture, Texture } from 'three'
import {
    attribute,
    cos,
    dot,
    float,
    floor,
    fract,
    instanceIndex,
    ivec2,
    mix,
    normalGeometry,
    positionGeometry,
    step,
    texture,
    textureLoad,
    uint,
    uniform,
    uv,
    vec3,
    vec4,
} from 'three/tsl'
import { MeshBasicNodeMaterial } from 'three/webgpu'
import type { Node } from 'three/webgpu'

import { CROWD_TEXELS_PER_BONE, PALETTE } from '@cutaway/core'

import { rotateY } from './instances.tsl.ts'
import { fogged, lensMask, lit, swatch } from './stage.tsl.ts'
import type { StageUniforms } from './stage.tsl.ts'

/** A colour for a bone, the same on a character's vertices and on that bone's rows of the pose table. */
function boneColour(bone: Node<'float'>, bones: number): Node<'vec3'> {
    // A cosine palette: three waves a third of a turn apart, so neighbouring bones differ in hue.
    const turn = bone.mul((Math.PI * 2 * 7) / bones)
    return vec3(cos(turn), cos(turn.add(2.094)), cos(turn.add(4.189)))
        .mul(0.42)
        .add(0.55)
}

export interface CrowdTextures {
    /** Half-float RGBA. One row per frame of animation, three texels per bone: the rows of its matrix. */
    readonly poses: DataTexture
    /** Float RGBA, two texels per character: (x, z, yaw, scale) and (first frame, frames, phase, rate). */
    readonly instances: DataTexture
    readonly instancesWidth: number
    readonly palette: Texture
    readonly bones: number
}

export interface CrowdMaterialOptions {
    /**
     * Which character this instance of the draw is. By default the draw's own instance number; a culled draw
     * passes the survivor list's entry instead (the capstone).
     */
    readonly index?: Node<'uint'>
    /** 1 plays the clips, 0 holds every character on its first frame. */
    readonly animate?: Node<'float'>
}

/**
 * The technique of E22, in the vertex stage. Each character is an instance of one mesh. It works out which
 * frame of which clip it is on from the clock, and each vertex then reads its two bones' matrices for that
 * frame out of the pose table: six texel reads, and the character is posed. No skeleton exists at run time,
 * and nothing about any one character's pose is computed or uploaded by script.
 */
export function createCrowdMaterial(stage: StageUniforms, tex: CrowdTextures, options: CrowdMaterialOptions = {}) {
    const material = new MeshBasicNodeMaterial()
    /** The character picked out for the X-ray, or -1. */
    const selected = uniform(-1)
    const w = uint(tex.instancesWidth)
    const character = options.index ?? instanceIndex
    const first = character.mul(uint(2))
    const second = first.add(uint(1))
    const place = textureLoad(tex.instances, ivec2(first.mod(w).toInt(), first.div(w).toInt())).toVar()
    const clip = textureLoad(tex.instances, ivec2(second.mod(w).toInt(), second.div(w).toInt())).toVar()

    // Which row of the table: how far through its clip this character is, as a frame number. A clip with a
    // negative frame count plays once and holds; any other wraps round.
    const frames = clip.y.abs()
    const through = clip.z.add(stage.timeS.mul(clip.w).mul(options.animate ?? float(1)))
    const looped = mix(through.clamp(0, 0.9999), fract(through), step(0, clip.y))
    const row = clip.x
        .add(floor(looped.mul(frames)).min(frames.sub(1)))
        .toInt()
        .toVar()

    // The skin: two bone numbers and the first one's weight.
    const skin = attribute('skin', 'vec3')
    const boneRows = (bone: Node<'float'>) => {
        const column = bone.mul(CROWD_TEXELS_PER_BONE).toInt()
        return [
            textureLoad(tex.poses, ivec2(column, row)),
            textureLoad(tex.poses, ivec2(column.add(1), row)),
            textureLoad(tex.poses, ivec2(column.add(2), row)),
        ] as const
    }
    const a = boneRows(skin.x)
    const b = boneRows(skin.y)
    // Blend the two matrices' rows, then apply once.
    const r0 = mix(b[0], a[0], skin.z).toVar()
    const r1 = mix(b[1], a[1], skin.z).toVar()
    const r2 = mix(b[2], a[2], skin.z).toVar()
    const p = vec4(positionGeometry, 1)
    const posed = vec3(dot(r0, p), dot(r1, p), dot(r2, p))
    const n = normalGeometry
    const posedNormal = vec3(dot(r0.xyz, n), dot(r1.xyz, n), dot(r2.xyz, n))

    const world = rotateY(posed.mul(place.w), place.z).add(vec3(place.x, 0, place.y))
    material.positionNode = world

    const worldVarying = world.toVarying()
    const normal = rotateY(posedNormal, place.z).toVarying()
    const shaded = lit(stage, texture(tex.palette, uv()).rgb, normal)
    // Under the Lens a vertex takes the colour of the bone it reads most: the rows of the table, on the body.
    const byBone = boneColour(skin.x, tex.bones).toVarying()
    const lens = lensMask(stage)
    const colour = mix(shaded, byBone.mul(shaded.add(0.35)), lens.mul(0.85))
    const picked = float(1)
        .sub(step(0.5, character.toFloat().sub(selected).abs()))
        .toVarying()
    const marked = mix(colour, swatch(PALETTE.frustum.hex), picked.mul(0.55))
    material.colorNode = vec4(fogged(stage, marked, worldVarying), 1)
    material.fog = false
    return { material, selected }
}

/**
 * The pose table as a picture, for a wall in the world. Time runs left to right, one texel a frame; bones
 * run top to bottom, three rows each. `cursor` is the column to light up (a frame number), `band` the
 * stretch of columns to brighten (first frame, frame count): the selected character's clip.
 */
export function createPoseWallMaterial(stage: StageUniforms, poses: DataTexture, bones: number, frames: number) {
    const material = new MeshBasicNodeMaterial()
    const cursor = uniform(-1)
    const bandFirst = uniform(0)
    const bandFrames = uniform(0)
    const at = uv()
    const frame = floor(at.x.mul(frames)).min(frames - 1)
    const texelRow = floor(
        float(1)
            .sub(at.y)
            .mul(bones * CROWD_TEXELS_PER_BONE),
    ).min(bones * CROWD_TEXELS_PER_BONE - 1)
    const texel = textureLoad(poses, ivec2(texelRow.toInt(), frame.toInt()))
    // A matrix row is a direction and an offset; shown as a colour, with the offset as brightness.
    const data = texel.xyz.mul(0.5).add(0.5).mul(texel.w.abs().mul(0.35).add(0.65))
    const tinted = boneColour(floor(texelRow.div(CROWD_TEXELS_PER_BONE)), bones).mul(data.add(0.2))
    const lens = lensMask(stage)
    const picture = mix(data, tinted, lens)
    const inBand = step(bandFirst, frame).mul(step(frame, bandFirst.add(bandFrames).sub(1)))
    const dimmed = picture.mul(mix(float(0.45), float(1), inBand))
    const onCursor = float(1).sub(step(0.5, frame.sub(cursor).abs()))
    material.colorNode = vec4(mix(dimmed, swatch(PALETTE.frustum.hex), onCursor), 1)
    material.fog = false
    return { material, cursor, bandFirst, bandFrames }
}
