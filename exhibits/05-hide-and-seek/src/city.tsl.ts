import { Vector4 } from 'three'
import type { Texture } from 'three'
import {
    clamp,
    cos,
    float,
    floor,
    fract,
    instanceIndex,
    int,
    mix,
    normalGeometry,
    positionGeometry,
    positionWorld,
    screenUV,
    select,
    sin,
    smoothstep,
    storage,
    texture,
    uint,
    uniform,
    uv,
    vec2,
    vec3,
    vec4,
} from 'three/tsl'
import { LineBasicNodeMaterial, MeshBasicNodeMaterial } from 'three/webgpu'
import type { Node } from 'three/webgpu'

import { PALETTE } from '@cutaway/core'
import type { PyramidLevel } from '@cutaway/core'
import { fogged, lensMask, lit, swatch } from '@cutaway/gfx'
import type { PyramidShape, StageUniforms } from '@cutaway/gfx'

import { KINDS } from './hide.tsl.ts'
import type { HideBuffers } from './hide.tsl.ts'

function rotateY(v: Node<'vec3'>, yaw: Node<'float'>): Node<'vec3'> {
    const c = cos(yaw)
    const s = sin(yaw)
    return vec3(v.x.mul(c).add(v.z.mul(s)), v.y, v.z.mul(c).sub(v.x.mul(s)))
}

/**
 * The material of one indirect draw: kind `kind` in phase `phase`. Instance N is the Nth entry of that stretch of
 * the list. A building is a unit box stretched to its width and height, with bands of windows; a prop is a kit
 * model, turned by a hash of its number.
 */
export function createCityMaterial(
    stage: StageUniforms,
    buffers: HideBuffers,
    kind: number,
    phase: number,
    palette: Texture,
): MeshBasicNodeMaterial {
    const { capacity } = buffers
    const lists = storage(buffers.lists, 'uint', capacity * KINDS * 2).toReadOnly()
    const transforms = storage(buffers.transforms, 'vec4', capacity).toReadOnly()
    const id = lists.element(instanceIndex.add(uint((phase * KINDS + kind) * capacity))).toVar()
    const t = transforms.element(id).toVar()
    const material = new MeshBasicNodeMaterial()
    let albedo: Node<'vec3'>
    let normal: Node<'vec3'>
    if (kind === 0) {
        material.positionNode = positionGeometry.mul(vec3(t.z, t.w, t.z)).add(vec3(t.x, 0, t.y))
        normal = normalGeometry
        const tone = fract(id.toFloat().mul(0.618_034))
        const wall = mix(vec3(0.52, 0.5, 0.47), vec3(0.62, 0.55, 0.46), tone)
        // Windows: a band every 3.2 m up, on the walls only.
        const band = smoothstep(0.55, 0.6, fract(positionWorld.y.div(3.2))).mul(float(1).sub(normalGeometry.y))
        albedo = mix(wall, vec3(0.16, 0.2, 0.27), band.mul(0.8))
    } else {
        const yaw = fract(id.toFloat().mul(0.754_877)).mul(Math.PI * 2)
        material.positionNode = rotateY(positionGeometry.mul(t.z), yaw).add(vec3(t.x, 0, t.y))
        normal = rotateY(normalGeometry, yaw)
        albedo = texture(palette, uv()).rgb
    }
    const shaded = lit(stage, albedo, normal.toVarying())
    // Under the Lens, everything that was drawn is the shared language's green.
    const drawn = mix(shaded, swatch(PALETTE.drawn.hex).mul(shaded.add(0.25)), 0.7)
    material.colorNode = vec4(fogged(stage, mix(shaded, drawn, lensMask(stage)), positionWorld), 1)
    material.fog = false
    return material
}

/**
 * Ghosts: everything the occlusion test hid, as orange wire boxes the size of the sphere it tested, seen only
 * inside the Lens and through every wall (nothing in the pass they are drawn in writes depth).
 */
export function createGhostMaterial(stage: StageUniforms, buffers: HideBuffers, cap: number): LineBasicNodeMaterial {
    const ghosts = storage(buffers.ghosts, 'uint', cap).toReadOnly()
    const spheres = storage(buffers.spheres, 'vec4', buffers.capacity).toReadOnly()
    const sphere = spheres.element(ghosts.element(instanceIndex)).toVar()
    const material = new LineBasicNodeMaterial()
    material.positionNode = positionGeometry.mul(sphere.w.mul(0.62)).add(sphere.xyz)
    material.colorNode = vec4(swatch(PALETTE.rejectedOcclusion.hex), 1)
    material.maskNode = lensMask(stage).greaterThan(0.5)
    material.depthTest = false
    material.depthWrite = false
    material.fog = false
    return material
}

/** Puts the picture the exhibit drew into its own target on the screen: a quad over the whole canvas. */
export function createPresentMaterial(picture: Texture): MeshBasicNodeMaterial {
    const material = new MeshBasicNodeMaterial()
    material.vertexNode = vec4(positionGeometry.xy.mul(2), 0, 1)
    material.colorNode = vec4(texture(picture, screenUV).rgb, 1)
    material.depthTest = false
    material.depthWrite = false
    material.fog = false
    return material
}

/** Pyramid levels the panel shows, in a grid of three by two. */
export const PANEL_LEVELS = 6

/**
 * The floating panel: the first six levels of the pyramid, each in a cell, lighter where the scene is nearer.
 * Depth is turned back into distance first, or the whole picture would be one pale grey.
 */
export function createPyramidPanelMaterial(shape: PyramidShape, nearM: number, farM: number) {
    const rect = uniform(new Vector4(0.4, 0.4, 0.9, 0.9))
    const pyramid = storage(shape.buffer, 'float', shape.buffer.count).toReadOnly()
    const material = new MeshBasicNodeMaterial()
    material.vertexNode = vec4(positionGeometry.xy.add(0.5).mul(rect.zw.sub(rect.xy)).add(rect.xy), 0, 1)
    const where = vec2(uv().x, float(1).sub(uv().y))
    const cellX = floor(where.x.mul(3))
    const cellY = floor(where.y.mul(2))
    const local = vec2(fract(where.x.mul(3)), fract(where.y.mul(2)))
    const k = cellY.mul(3).add(cellX).toInt()
    const pick = (field: (level: PyramidLevel) => number): Node<'int'> => {
        let chosen: Node<'int'> = int(0)
        shape.levels.slice(0, PANEL_LEVELS).forEach((level, i) => {
            chosen = select(k.equal(int(i)), int(field(level)), chosen)
        })
        return chosen
    }
    const width = pick((l) => l.width)
    const height = pick((l) => l.height)
    const offset = pick((l) => l.offset)
    const tx = floor(local.x.mul(width.toFloat())).toInt()
    const ty = floor(local.y.mul(height.toFloat())).toInt()
    const depth = pyramid.element(ty.mul(width).add(tx).add(offset).toUint())
    // WebGPU depth back to metres from the camera.
    const metres = float(nearM * farM).div(float(farM).sub(depth.mul(farM - nearM)))
    const near = float(1).sub(clamp(metres.div(farM * 0.5), 0, 1))
    const frame = local.x.lessThan(0.03).or(local.y.lessThan(0.03))
    const colour = mix(swatch(PALETTE.stage.hex), swatch(PALETTE.ink.hex), near.mul(near))
    material.colorNode = vec4(select(frame, swatch(PALETTE.frustum.hex).mul(0.5), colour), 1)
    material.depthTest = false
    material.depthWrite = false
    material.fog = false
    return { material, rect }
}
