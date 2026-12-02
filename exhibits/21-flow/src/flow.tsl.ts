import type { DataTexture } from 'three'
import {
    float,
    fract,
    instanceIndex,
    ivec2,
    max,
    mix,
    normalGeometry,
    normalize,
    positionGeometry,
    step,
    storage,
    textureLoad,
    uint,
    uniform,
    vec2,
    vec3,
    vec4,
} from 'three/tsl'
import { MeshBasicNodeMaterial } from 'three/webgpu'
import type { Node } from 'three/webgpu'

import { PALETTE } from '@cutaway/core'
import { fogged, lensMask, lit, swatch } from '@cutaway/gfx'
import type { StageUniforms } from '@cutaway/gfx'

import type { FlowGpu } from './flow-gpu.tsl.ts'

export interface AgentUniforms {
    /** Agents numbered below this are walking; the rest are waiting their turn, and drawn dark. */
    readonly active: { value: number }
}

/**
 * Every agent in one draw. Instance N reads agent N: position in the first two channels, velocity in the other
 * two. The dart-shaped mesh is turned to face along the velocity. Nothing else is uploaded per agent, and nothing
 * per agent runs on the CPU for drawing. The script path hands the agents over in a float texture
 * (`createAgentMaterial`); the GPU path draws straight from the buffers its step writes (`createGpuAgentMaterial`).
 */
function agentMaterial(
    stage: StageUniforms,
    agent: Node<'vec4'>,
): { material: MeshBasicNodeMaterial; uniforms: AgentUniforms } {
    const material = new MeshBasicNodeMaterial()
    const active = uniform(1e9)
    // Facing: along the velocity, or along +x when standing still.
    const facing = normalize(agent.zw.add(vec2(1e-3, 0)))
    const turned = (v: Node<'vec3'>): Node<'vec3'> =>
        vec3(v.x.mul(facing.x).sub(v.z.mul(facing.y)), v.y, v.x.mul(facing.y).add(v.z.mul(facing.x)))
    const world = turned(positionGeometry).add(vec3(agent.x, 0, agent.y))
    material.positionNode = world

    const worldVarying = world.toVarying()
    const normal = turned(normalGeometry).toVarying()
    // Two coats, chosen by a hash of the agent's number, so the crowd is not one flat colour.
    const pick = fract(instanceIndex.toFloat().mul(0.618_034)).toVarying()
    const coat = mix(vec3(0.93, 0.62, 0.3), vec3(0.42, 0.72, 0.9), step(0.5, pick))
    const waiting = step(active, instanceIndex.toFloat()).toVarying()
    const shaded = lit(stage, mix(coat, vec3(0.2, 0.22, 0.27), waiting), normal)
    // Under the Lens the crowd steps back so the map beneath it reads.
    const colour = mix(shaded, swatch(PALETTE.ink.hex).mul(0.85), lensMask(stage).mul(0.55))
    material.colorNode = vec4(fogged(stage, colour, worldVarying), 1)
    // And thins out: inside the Lens one agent in six is drawn, enough to see them follow the arrows.
    const kept = step(fract(instanceIndex.toFloat().mul(1 / 6)), 0.1).toVarying()
    material.maskNode = max(kept, float(1).sub(lensMask(stage))).greaterThan(0.5)
    material.fog = false
    return { material, uniforms: { active } }
}

/** The script path: texel N of a float texture, already in world coordinates. */
export function createAgentMaterial(
    stage: StageUniforms,
    agents: DataTexture,
    textureWidth: number,
): { material: MeshBasicNodeMaterial; uniforms: AgentUniforms } {
    const w = uint(textureWidth)
    const agent = textureLoad(agents, ivec2(instanceIndex.mod(w).toInt(), instanceIndex.div(w).toInt())).toVar()
    return agentMaterial(stage, agent)
}

/**
 * The GPU path: agent N of the step's buffers, in map metres, moved to world coordinates here. An agent that is
 * not walking is drawn far below the map.
 */
export function createGpuAgentMaterial(
    stage: StageUniforms,
    gpu: FlowGpu,
    halfWidthM: number,
    halfHeightM: number,
): { material: MeshBasicNodeMaterial; uniforms: AgentUniforms } {
    const a = storage(gpu.agentsA, 'vec4', gpu.capacity).toReadOnly().element(instanceIndex).toVar()
    const walking = storage(gpu.agentsB, 'vec4', gpu.capacity).toReadOnly().element(instanceIndex).z
    const away = float(1).sub(walking).mul(1e6)
    return agentMaterial(stage, vec4(a.x.sub(halfWidthM).add(away), a.y.sub(halfHeightM), a.z, a.w))
}
