import { BufferGeometry, DataTexture, Float32BufferAttribute, FloatType, Mesh, NearestFilter, RGBAFormat } from 'three'

import { FlowGround, INSTANCE_STRIDE, InstanceSet } from '@cutaway/gfx'
import type { ExhibitGfx } from '@cutaway/kit'
import { AGENT_WALKING } from '@cutaway/sim'

import type { FlowGpu } from './flow-gpu.tsl.ts'
import { createAgentMaterial, createGpuAgentMaterial } from './flow.tsl.ts'
import { CELL_M, MAP_HEIGHT, MAP_WIDTH } from './technique.ts'
import type { FlowWorld } from './technique.ts'

/** Wall cells that can be drawn as crates at once. A wall beyond this still blocks; it is only not drawn. */
const MAX_CRATES = 2048
const AGENT_TEXTURE_WIDTH = 256
export const HALF_W_M = (MAP_WIDTH * CELL_M) / 2
export const HALF_H_M = (MAP_HEIGHT * CELL_M) / 2

export interface FlowScene {
    /** Upload where every agent is. Call once a frame. */
    syncAgents: (world: FlowWorld, activeCount: number) => void
    /** Repaint the field texture: distances, arrows, sealed pockets and the wavefront. */
    syncField: (world: FlowWorld) => void
    /** Rebuild the crates from the grid's walls. */
    syncWalls: (world: FlowWorld) => void
    /** Draw the GPU's agents, `count` of them, instead of the script's; 0 goes back to the script's. */
    showGpuAgents: (count: number) => void
    dispose: () => void
}

/** A dart: a low wedge with its point along +x, flat-shaded. Six triangles. */
function createDartGeometry(): BufferGeometry {
    const tip = [0.36, 0.1, 0]
    const left = [-0.22, 0.02, 0.17]
    const right = [-0.22, 0.02, -0.17]
    const top = [-0.16, 0.34, 0]
    const faces = [
        [tip, top, left],
        [tip, right, top],
        [left, top, right],
        [tip, left, right],
    ]
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new Float32BufferAttribute(faces.flat(2), 3))
    // No index, so each face gets its own flat normal.
    geometry.computeVertexNormals()
    return geometry
}

export function buildFlowScene(gfx: ExhibitGfx, capacity: number, gpu: FlowGpu | null): FlowScene {
    // ----- The ground, which is also the Lens's picture of the field -----
    const ground = new FlowGround(gfx.stage, MAP_WIDTH, MAP_HEIGHT, CELL_M)
    ground.object.name = 'flow-ground'
    ground.place(-HALF_W_M, -HALF_H_M)

    // ----- The agents: one draw, positions in a float texture -----
    const agentRows = Math.ceil(capacity / AGENT_TEXTURE_WIDTH)
    const agentTexels = new Float32Array(AGENT_TEXTURE_WIDTH * agentRows * 4)
    const agentTexture = new DataTexture(agentTexels, AGENT_TEXTURE_WIDTH, agentRows, RGBAFormat, FloatType)
    agentTexture.minFilter = NearestFilter
    agentTexture.magFilter = NearestFilter
    agentTexture.generateMipmaps = false
    agentTexture.needsUpdate = true
    const dart = createDartGeometry()
    const agentMaterial = createAgentMaterial(gfx.stage, agentTexture, AGENT_TEXTURE_WIDTH)
    const agents = new Mesh(dart, agentMaterial.material)
    agents.name = 'flow-agents'
    // Rule 4: three's culling stays off. Every agent is on the map, and the map is on screen.
    agents.frustumCulled = false
    agents.matrixAutoUpdate = false
    agents.count = 0

    // ----- The same crowd when the GPU steps it: one draw straight from the step's buffers -----
    const gpuMaterial = gpu === null ? null : createGpuAgentMaterial(gfx.stage, gpu, HALF_W_M, HALF_H_M)
    const gpuAgents = gpuMaterial === null ? null : new Mesh(dart, gpuMaterial.material)
    if (gpuAgents !== null) {
        gpuAgents.name = 'flow-agents-gpu'
        gpuAgents.frustumCulled = false
        gpuAgents.matrixAutoUpdate = false
        gpuAgents.count = 0
        gpuAgents.visible = false
        gfx.scene.add(gpuAgents)
    }

    // ----- The walls: the kit's crate, one per wall cell, through the slot list (D12) -----
    const crate = gfx.artKit.model('box_A')
    const crateSize = CELL_M / Math.max(crate.max[0] - crate.min[0], crate.max[2] - crate.min[2])
    const crates = new InstanceSet({
        kit: gfx.artKit,
        stage: gfx.stage,
        runs: [{ model: crate, start: 0, count: 0 }],
        data: new Float32Array(MAX_CRATES * INSTANCE_STRIDE),
    })
    crates.object.name = 'flow-walls'
    crates.setDrawn(0, 0, 0)

    gfx.scene.add(ground.object, agents, crates.object)

    return {
        syncAgents(world, activeCount) {
            const { x, y, vx, vy, state } = world.agents
            const count = world.count
            for (let i = 0; i < count; i++) {
                const at = i * 4
                // An agent taken off the map is drawn far below it.
                agentTexels[at] = state[i] === AGENT_WALKING ? (x[i] ?? 0) - HALF_W_M : 1e6
                agentTexels[at + 1] = (y[i] ?? 0) - HALF_H_M
                agentTexels[at + 2] = vx[i] ?? 0
                agentTexels[at + 3] = vy[i] ?? 0
            }
            agentTexture.needsUpdate = true
            agents.count = count
            agents.visible = count > 0 && gpuAgents?.visible !== true
            agentMaterial.uniforms.active.value = activeCount
        },

        showGpuAgents(count) {
            if (gpuAgents === null) {
                return
            }
            gpuAgents.count = count
            gpuAgents.visible = count > 0
            agents.visible = count === 0 && agents.count > 0
        },

        syncField(world) {
            ground.sync(world.solver)
        },

        syncWalls(world) {
            const { walls, width } = world.grid
            const { data, slots } = crates
            let n = 0
            for (let cell = 0; cell < walls.length && n < MAX_CRATES; cell++) {
                if (walls[cell] !== 1) {
                    continue
                }
                const cx = cell % width
                const cy = (cell - cx) / width
                const at = n * INSTANCE_STRIDE
                data[at] = (cx + 0.5) * CELL_M - HALF_W_M
                data[at + 1] = -crate.min[1] * crateSize
                data[at + 2] = (cy + 0.5) * CELL_M - HALF_H_M
                data[at + 3] = crateSize * 0.96
                // Quarter turns, so a block of crates is not a block of identical faces.
                data[at + 4] = ((cx * 7 + cy * 13) % 4) * (Math.PI / 2)
                data[at + 5] = 0
                data[at + 6] = 0
                slots[n] = n
                n += 1
            }
            crates.setDrawn(0, 0, n)
            crates.commitData()
            crates.commit()
        },

        dispose() {
            gfx.scene.remove(ground.object, agents, crates.object)
            crates.dispose()
            ground.dispose()
            dart.dispose()
            agentMaterial.material.dispose()
            if (gpuAgents !== null) {
                gfx.scene.remove(gpuAgents)
            }
            gpuMaterial?.material.dispose()
            agentTexture.dispose()
        },
    }
}
