import type { DataTexture } from 'three'
import {
    abs,
    dot,
    float,
    floor,
    fract,
    instanceIndex,
    ivec2,
    max,
    mix,
    normalGeometry,
    normalize,
    positionGeometry,
    positionWorld,
    step,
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
import { fogged, hatch, lensMask, lit, swatch } from '@cutaway/gfx'
import type { StageUniforms } from '@cutaway/gfx'

/** What the alpha channel of a field texel says about its cell. Thresholds sit between these. */
export const CELL_OPEN = 0
export const CELL_SEALED = 85
export const CELL_FRONT = 170
export const CELL_WALL = 255

function between(value: Node<'float'>, from: number, to: number): Node<'float'> {
    return step(from, value).mul(step(value, to))
}

/**
 * The ground, which is also the Lens's picture of the flow field. One quad and one small texture with a texel
 * per cell: distance in red, the cell's direction in green and blue, and its kind in alpha.
 *
 * Outside the Lens it is a dark floor with a faint grid. Two things show in every view, because they are the
 * technique's failure and its cost: a sealed pocket is hatched red, and the wavefront of a solve in progress
 * is a bright line. Inside the Lens each cell takes a colour from its distance to the gate, with a contour
 * every eight steps, and an arrow that points the way an agent standing there will walk.
 */
export function createFlowGroundMaterial(
    stage: StageUniforms,
    field: DataTexture,
    widthCells: number,
    heightCells: number,
    cellM: number,
): MeshBasicNodeMaterial {
    const material = new MeshBasicNodeMaterial()
    // World metres to cells. The map is centred on the origin; the grid's y axis is the world's z.
    const p = positionWorld.xz.div(cellM).add(vec2(widthCells / 2, heightCells / 2))
    const cell = floor(p).clamp(vec2(0, 0), vec2(widthCells - 1, heightCells - 1))
    const local = fract(p).sub(0.5)
    const texel = textureLoad(field, ivec2(cell.x.toInt(), cell.y.toInt()))
    const kind = texel.a.mul(255)
    const sealed = between(kind, 40, 128)
    const front = between(kind, 128, 212)
    const wall = step(212, kind)

    // The floor.
    const line = max(step(0.47, abs(local.x)), step(0.47, abs(local.y)))
    const floorColour = mix(vec3(0.05, 0.056, 0.07), vec3(0.085, 0.095, 0.12), line)
    const plain = mix(floorColour, vec3(0.02, 0.022, 0.03), wall)

    // The field: red holds half the distance, so a contour every eight steps is every four units.
    const dist = texel.r.mul(255)
    const near = vec3(1, 0.7, 0.22)
    const far = vec3(0.07, 0.16, 0.42)
    const heat = mix(near, far, dist.div(96).min(1).pow(0.7))
    const contour = step(fract(dist.div(4)), 0.2)
    const heatColour = heat.mul(mix(float(0.5), float(0.85), contour))

    // The arrow. Green and blue hold the step along x and z as 0, 127 or 254.
    const dir = texel.gb.mul(255 / 127).sub(1)
    const has = step(0.5, abs(dir.x).add(abs(dir.y)))
    const forward = normalize(dir.add(vec2(1e-4, 0)))
    const along = dot(local, forward)
    const across = abs(local.x.mul(forward.y).sub(local.y.mul(forward.x)))
    const shaft = step(across, 0.045).mul(between(along, -0.3, 0.12))
    const head = between(along, 0.1, 0.38).mul(step(across, float(0.38).sub(along).mul(0.62)))
    const arrow = max(shaft, head).mul(has)
    const mapped = mix(mix(heatColour, vec3(0.96, 0.98, 1), arrow.mul(0.9)), vec3(0.015, 0.017, 0.024), wall)

    const lens = lensMask(stage)
    const shown = mix(lit(stage, plain, vec3(0, 1, 0)), mapped, lens)
    // Sealed: hatched red, the shared language's "unreachable" (colour and pattern both).
    const withSealed = mix(shown, swatch(PALETTE.regionSealed.hex), hatch(9).mul(0.7).mul(sealed))
    // The wavefront: blueprint ink, brighter inside the Lens.
    const withFront = mix(withSealed, swatch(PALETTE.ink.hex), front.mul(mix(float(0.55), float(0.95), lens)))
    material.colorNode = vec4(fogged(stage, withFront, positionWorld), 1)
    material.fog = false
    return material
}

export interface AgentUniforms {
    /** Agents numbered below this are walking; the rest are waiting their turn, and drawn dark. */
    readonly active: { value: number }
}

/**
 * Every agent in one draw. Instance N reads texel N of a float texture: position in the first two channels,
 * velocity in the other two. The dart-shaped mesh is turned to face along the velocity. Nothing else is
 * uploaded per agent, and nothing per agent runs on the CPU for drawing.
 */
export function createAgentMaterial(
    stage: StageUniforms,
    agents: DataTexture,
    textureWidth: number,
): { material: MeshBasicNodeMaterial; uniforms: AgentUniforms } {
    const material = new MeshBasicNodeMaterial()
    const active = uniform(1e9)
    const w = uint(textureWidth)
    const agent = textureLoad(agents, ivec2(instanceIndex.mod(w).toInt(), instanceIndex.div(w).toInt())).toVar()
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
