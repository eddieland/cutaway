import { Vector3, Vector4 } from 'three'
import {
    Fn,
    clamp,
    dot,
    float,
    floor,
    instanceIndex,
    length,
    mix,
    positionGeometry,
    select,
    smoothstep,
    sqrt,
    storage,
    uint,
    uniform,
    uv,
    vec3,
    vec4,
} from 'three/tsl'
import { MeshBasicNodeMaterial, SpriteNodeMaterial, StorageInstancedBufferAttribute } from 'three/webgpu'
import type { ComputeNode, Node } from 'three/webgpu'

import { PALETTE } from '@cutaway/core'
import { fogged, lensMask, swatch } from '@cutaway/gfx'
import type { StageUniforms } from '@cutaway/gfx'

import { DRAG_PER_S, LANES, SOFTENING_M, SWIRL_M_PER_S2 } from './technique.ts'
import type { SwarmState } from './technique.ts'

/** The sprite's width. */
const PARTICLE_SIZE_M = 0.05
/** Where the speed colours top out: a little above the settled speed of the fastest orbit at the default pull. */
const TYPICAL_TOP_SPEED_M_PER_S = 22

/** Particles per row when the position buffer is shown as a picture. */
export const BUFFER_IMAGE_WIDTH = 1024

/**
 * The GPU half of E20: the two storage buffers, the compute pass that steps them, and the materials that read
 * them. The script half (`technique.ts`) fills the buffers once, and again whenever the break-it switch has it
 * doing the stepping.
 */
export function createSwarmGpu(state: SwarmState, stage: StageUniforms) {
    const capacity = state.capacity
    // The CPU's arrays become the buffers' contents: uploaded once here, and again only on request.
    const positionBuffer = new StorageInstancedBufferAttribute(state.position, LANES)
    const velocityBuffer = new StorageInstancedBufferAttribute(state.velocity, LANES)
    const target = uniform(new Vector3(0, 4, 0))
    const pull = uniform(24)
    const dt = uniform(1 / 60)

    // ----- The compute pass: technique.ts's loop body, run once per particle, all at once -----
    const position = storage(positionBuffer, 'vec4', capacity)
    const velocity = storage(velocityBuffer, 'vec4', capacity)
    const step: ComputeNode = Fn(() => {
        const p = position.element(instanceIndex)
        const v = velocity.element(instanceIndex)
        const toTarget = target.sub(p.xyz).toVar()
        const distance = sqrt(dot(toTarget, toTarget).add(SOFTENING_M * SOFTENING_M))
        // 1. Pull, at a fixed strength. 2. Swirl: the direction turned a quarter round the vertical.
        const pullK = pull.div(distance)
        const swirlK = p.w.mul(SWIRL_M_PER_S2).div(distance)
        const accel = vec3(
            toTarget.x.mul(pullK).sub(toTarget.z.mul(swirlK)),
            toTarget.y.mul(pullK),
            toTarget.z.mul(pullK).add(toTarget.x.mul(swirlK)),
        )
        // 3. Drag, then 4. move.
        const keep = float(1).sub(dt.mul(DRAG_PER_S))
        const nextV = v.xyz.add(accel.mul(dt)).mul(keep).toVar()
        v.assign(vec4(nextV, 0))
        p.assign(vec4(p.xyz.add(nextV.mul(dt)), p.w))
    })().compute(capacity)

    // ----- Speed as a colour: slow blue through cyan to fast white. The Lens and the buffer panel share it -----
    const speedColour = (speed: Node<'float'>): Node<'vec3'> => {
        // A particle of the highest temper settles at about 15 m/s at the default pull.
        const t = clamp(speed.div(TYPICAL_TOP_SPEED_M_PER_S), 0, 1)
        const slow = mix(vec3(0.1, 0.2, 0.85), vec3(0.2, 0.9, 1), smoothstep(0, 0.5, t))
        return mix(slow, vec3(1, 1, 1), smoothstep(0.5, 1, t))
    }

    // ----- The draw: one sprite per particle, its place read from the buffer by instance number -----
    // A second node on the same buffer, read-only, for the vertex stage: a storage buffer and not an instanced
    // vertex attribute, which the risks table in ARCHITECTURE says to prefer on iOS.
    const positionRead = storage(positionBuffer, 'vec4', capacity).toReadOnly()
    const velocityRead = storage(velocityBuffer, 'vec4', capacity).toReadOnly()
    const particle = positionRead.element(instanceIndex)
    const material = new SpriteNodeMaterial()
    material.positionNode = particle.xyz
    // Small: half a million overlapping sprites would otherwise be one solid shape, and every pixel they cover
    // is shaded several times over.
    material.scaleNode = float(PARTICLE_SIZE_M)
    const speed = length(velocityRead.element(instanceIndex).xyz).toVarying()
    const temper = particle.w.toVarying()
    const world = particle.xyz.toVarying()
    // Two coats by temper, so the orbits read as bands; faster is brighter, so the streams show.
    const band = mix(vec3(0.95, 0.38, 0.12), vec3(1, 0.82, 0.45), smoothstep(0.6, 1.4, temper))
    const coat = band.mul(mix(0.45, 1.15, clamp(speed.div(TYPICAL_TOP_SPEED_M_PER_S), 0, 1)))
    const shaded = mix(coat, speedColour(speed), lensMask(stage))
    material.colorNode = vec4(fogged(stage, shaded, world), 1)
    material.fog = false
    material.sizeAttenuation = true

    // ----- The buffer as a picture: one pixel per particle, in buffer order, x y z as red green blue -----
    /** The panel's corners in clip space: left, bottom, right, top. Set each frame. */
    const panelRect = uniform(new Vector4(0.5, 0.5, 0.9, 0.9))
    const live = uniform(capacity)
    const rows = Math.ceil(capacity / BUFFER_IMAGE_WIDTH)
    const panelMaterial = new MeshBasicNodeMaterial()
    const corner = positionGeometry.xy.add(0.5)
    panelMaterial.vertexNode = vec4(mix(panelRect.xy, panelRect.zw, corner), 0, 1)
    const column = floor(uv().x.mul(BUFFER_IMAGE_WIDTH))
    const row = floor(float(1).sub(uv().y).mul(rows))
    const index = uint(row.mul(BUFFER_IMAGE_WIDTH).add(column))
    const raw = positionRead.element(index).xyz
    // Metres to colour: the swarm lives within about 40 m of the middle.
    const asColour = clamp(raw.div(vec3(60, 24, 60)).add(vec3(0.5, 0.25, 0.5)), 0, 1)
    const empty = swatch(PALETTE.stage.hex).mul(2.4)
    panelMaterial.colorNode = vec4(select(index.lessThan(uint(live)), asColour, empty), 1)
    panelMaterial.depthTest = false
    panelMaterial.depthWrite = false
    panelMaterial.fog = false

    return {
        positionBuffer,
        velocityBuffer,
        step,
        material,
        panelMaterial,
        uniforms: { target, pull, dt, panelRect, live },
        rows,
    }
}

export type SwarmGpu = ReturnType<typeof createSwarmGpu>
