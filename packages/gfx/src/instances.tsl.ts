import { DoubleSide } from 'three'
import type { DataTexture, Texture } from 'three'
import {
    cos,
    float,
    instanceIndex,
    ivec2,
    mix,
    normalGeometry,
    positionGeometry,
    sin,
    texture,
    textureLoad,
    uint,
    uniform,
    uv,
    vec3,
    vec4,
} from 'three/tsl'
import { LineBasicNodeMaterial, MeshBasicNodeMaterial } from 'three/webgpu'
import type { Node } from 'three/webgpu'

import { PALETTE } from '@cutaway/core'

import { fogged, hatch, lensMask, lit, swatch } from './stage.tsl.ts'
import type { StageUniforms } from './stage.tsl.ts'

export interface InstanceTextures {
    /** RGBA32F, two texels per instance: (x, y, z, scale) and (yaw, sway, kind, unused). */
    readonly data: DataTexture
    readonly dataWidth: number
    /** R32UI, one texel per draw slot: instance id in the low 24 bits, flags above. */
    readonly slots: DataTexture
    readonly slotsWidth: number
    /** RGBA32F, two texels per kind: local box centre and half size. */
    readonly bounds: DataTexture
    readonly palette: Texture
}

/** Bit set on a slot when the instance passed the test without really being in view. */
export const SLOT_FLAG_FALSE_POSITIVE = 1

function fetch2(tex: DataTexture, index: Node<'uint'>, width: number): Node<'vec4'> {
    const w = uint(width)
    return textureLoad(tex, ivec2(index.mod(w).toInt(), index.div(w).toInt()))
}

/**
 * The heart of index-driven instancing. The draw's Nth instance does not mean "object N":
 * it means "whatever object the slot list names at position N". Culling is then just
 * writing a shorter list. `firstSlot` is where this draw's run starts in the list; with
 * `fromEnd` the run is read backwards from the end, which is where rejects are parked.
 */
export function instanceLookup(tex: InstanceTextures, firstSlot: Node<'uint'>, fromEnd: boolean) {
    const slotIndex = fromEnd ? firstSlot.sub(instanceIndex) : firstSlot.add(instanceIndex)
    // The slot texture holds unsigned integers; the cast only tells the type checker so.
    const slot = fetch2(tex.slots, slotIndex, tex.slotsWidth).x.toUint().toVar()
    const id = slot.bitAnd(uint(0xffffff)).toVar()
    const flags = slot.shiftRight(uint(24))
    const a = fetch2(tex.data, id.mul(uint(2)), tex.dataWidth).toVar()
    const b = fetch2(tex.data, id.mul(uint(2)).add(uint(1)), tex.dataWidth).toVar()
    return { position: a.xyz, scale: a.w, yaw: b.x, sway: b.y, kind: b.z.toUint(), flags }
}

export function rotateY(v: Node<'vec3'>, yaw: Node<'float'>): Node<'vec3'> {
    const c = cos(yaw)
    const s = sin(yaw)
    return vec3(v.x.mul(c).add(v.z.mul(s)), v.y, v.z.mul(c).sub(v.x.mul(s)))
}

/** Per-object uniform: each mesh reads its own first slot from `userData.firstSlot`. */
export function firstSlotUniform(): Node<'uint'> {
    return uniform(0, 'uint').onObjectUpdate(({ object }) => {
        const value: unknown = object?.userData['firstSlot']
        return typeof value === 'number' ? value : 0
    })
}

/** Lit, fogged, Lens-aware material for kit models drawn through the slot list. */
export function createInstanceMaterial(stage: StageUniforms, tex: InstanceTextures): MeshBasicNodeMaterial {
    const material = new MeshBasicNodeMaterial()
    const inst = instanceLookup(tex, firstSlotUniform(), false)

    // Sway: taller vertices lean further, each object on its own phase. Bushes set sway > 0.
    const phase = inst.position.x.mul(3.1).add(inst.position.z.mul(1.7))
    const lean = sin(stage.timeS.mul(1.9).add(phase)).mul(inst.sway).mul(positionGeometry.y)
    const local = positionGeometry.add(vec3(lean, 0, lean.mul(0.6)))
    const world = rotateY(local.mul(inst.scale), inst.yaw).add(inst.position)
    material.positionNode = world

    const worldVarying = world.toVarying()
    const normalVarying = rotateY(normalGeometry, inst.yaw).toVarying()
    const flagged = inst.flags.bitAnd(uint(SLOT_FLAG_FALSE_POSITIVE)).toFloat().toVarying()

    const albedo = texture(tex.palette, uv()).rgb
    const shaded = lit(stage, albedo, normalVarying)
    const lens = lensMask(stage)
    // Under the Lens, "drawn" is a solid green tint that still shows the shading beneath.
    const drawn = mix(shaded, swatch(PALETTE.drawn.hex).mul(shaded.add(0.25)), 0.75)
    const base = mix(shaded, drawn, lens)
    // False positives are hatched yellow under the Lens, and always in an X-ray view.
    const flagColor = mix(swatch(PALETTE.falsePositive.hex), shaded, hatch().mul(0.65))
    const showFlag = flagged.mul(lens.max(stage.xray))
    material.colorNode = vec4(fogged(stage, mix(base, flagColor, showFlag), worldVarying), 1)
    material.fog = false
    return material
}

/**
 * Blueprint overlay: the same instances as lines, visible only inside the Lens. It is a
 * second draw of the geometry, so it is switched off whenever the Lens is.
 */
export function createWireOverlayMaterial(stage: StageUniforms, tex: InstanceTextures): MeshBasicNodeMaterial {
    const material = new MeshBasicNodeMaterial()
    const inst = instanceLookup(tex, firstSlotUniform(), false)
    material.positionNode = rotateY(positionGeometry.mul(inst.scale), inst.yaw).add(inst.position)
    material.colorNode = vec4(swatch(PALETTE.ink.hex), 1)
    material.maskNode = lensMask(stage).greaterThan(0.5)
    material.wireframe = true
    material.depthWrite = false
    material.fog = false
    material.side = DoubleSide
    return material
}

/** Darkens whatever is under the Lens so the blueprint lines read. One full-screen-ish quad. */
export function lensDim(stage: StageUniforms, color: Node<'vec3'>): Node<'vec3'> {
    return mix(color, color.mul(0.28), lensMask(stage))
}

/**
 * Ghosts: every rejected instance as the wire box the test actually saw. Rejects sit at the
 * end of the slot list, so this one draw covers all kinds. The geometry is a unit box's edges.
 */
export function createGhostMaterial(
    stage: StageUniforms,
    tex: InstanceTextures,
    lastSlot: Node<'uint'>,
): LineBasicNodeMaterial {
    const material = new LineBasicNodeMaterial()
    const inst = instanceLookup(tex, lastSlot, true)
    const centre = textureLoad(tex.bounds, ivec2(inst.kind.mul(uint(2)).toInt(), 0)).xyz
    const half = textureLoad(tex.bounds, ivec2(inst.kind.mul(uint(2)).add(uint(1)).toInt(), 0)).xyz
    const local = positionGeometry.mul(half).add(centre).mul(inst.scale)
    const world = rotateY(local, inst.yaw).add(inst.position)
    material.positionNode = world
    const red = swatch(PALETTE.rejectedFrustum.hex)
    material.colorNode = vec4(fogged(stage, red.mul(float(0.5)), world.toVarying()), 1)
    material.fog = false
    return material
}
