import {
    BufferGeometry,
    DataTexture,
    Float32BufferAttribute,
    FloatType,
    Mesh,
    NearestFilter,
    PlaneGeometry,
    RGBAFormat,
    UnsignedByteType,
} from 'three'

import { INSTANCE_STRIDE, InstanceSet } from '@cutaway/gfx'
import type { ExhibitGfx } from '@cutaway/kit'
import { AGENT_WALKING, UNREACHED } from '@cutaway/sim'

import {
    CELL_FRONT,
    CELL_OPEN,
    CELL_SEALED,
    CELL_WALL,
    createAgentMaterial,
    createFlowGroundMaterial,
} from './flow.tsl.ts'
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

export function buildFlowScene(gfx: ExhibitGfx, capacity: number): FlowScene {
    // ----- The ground and its field texture -----
    const fieldTexels = new Uint8Array(MAP_WIDTH * MAP_HEIGHT * 4)
    const fieldTexture = new DataTexture(fieldTexels, MAP_WIDTH, MAP_HEIGHT, RGBAFormat, UnsignedByteType)
    fieldTexture.minFilter = NearestFilter
    fieldTexture.magFilter = NearestFilter
    fieldTexture.generateMipmaps = false
    fieldTexture.needsUpdate = true
    const groundGeometry = new PlaneGeometry(MAP_WIDTH * CELL_M, MAP_HEIGHT * CELL_M)
    groundGeometry.rotateX(-Math.PI / 2)
    const groundMaterial = createFlowGroundMaterial(gfx.stage, fieldTexture, MAP_WIDTH, MAP_HEIGHT, CELL_M)
    const ground = new Mesh(groundGeometry, groundMaterial)
    ground.name = 'e21-ground'
    ground.frustumCulled = false
    ground.matrixAutoUpdate = false
    ground.updateMatrix()
    ground.renderOrder = -1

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
    agents.name = 'e21-agents'
    // Rule 4: three's culling stays off. Every agent is on the map, and the map is on screen.
    agents.frustumCulled = false
    agents.matrixAutoUpdate = false
    agents.count = 0

    // ----- The walls: the kit's crate, one per wall cell, through the slot list (D12) -----
    const crate = gfx.artKit.model('box_A')
    const crateSize = CELL_M / Math.max(crate.max[0] - crate.min[0], crate.max[2] - crate.min[2])
    const crates = new InstanceSet({
        kit: gfx.artKit,
        stage: gfx.stage,
        runs: [{ model: crate, start: 0, count: 0 }],
        data: new Float32Array(MAX_CRATES * INSTANCE_STRIDE),
    })
    crates.object.name = 'e21-walls'
    crates.setDrawn(0, 0, 0)

    gfx.scene.add(ground, agents, crates.object)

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
            agents.visible = count > 0
            agentMaterial.uniforms.active.value = activeCount
        },

        syncField(world) {
            const { solver, grid } = world
            const { field, pending, solving, frontDist } = solver
            for (let cell = 0; cell < grid.walls.length; cell++) {
                const at = cell * 4
                // Behind the wavefront the new answer shows; ahead of it, the one agents are still using.
                const fresh = pending.dist[cell] ?? UNREACHED
                const behind = solving && fresh <= frontDist
                const dist = behind ? fresh : (field.dist[cell] ?? UNREACHED)
                let kind = CELL_OPEN
                if (grid.walls[cell] === 1) {
                    kind = CELL_WALL
                } else if (behind && fresh >= frontDist - 2) {
                    kind = CELL_FRONT
                } else if (dist === UNREACHED) {
                    kind = CELL_SEALED
                }
                fieldTexels[at] = dist === UNREACHED ? 255 : Math.min(254, dist >> 1)
                // Arrows come from the finished field; a cell the wave has just passed has none yet.
                fieldTexels[at + 1] = behind ? 127 : ((field.dirX[cell] ?? 0) + 1) * 127
                fieldTexels[at + 2] = behind ? 127 : ((field.dirY[cell] ?? 0) + 1) * 127
                fieldTexels[at + 3] = kind
            }
            fieldTexture.needsUpdate = true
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
            gfx.scene.remove(ground, agents, crates.object)
            crates.dispose()
            groundGeometry.dispose()
            groundMaterial.dispose()
            fieldTexture.dispose()
            dart.dispose()
            agentMaterial.material.dispose()
            agentTexture.dispose()
        },
    }
}
