import { CrowdInstances, FlowGround, INSTANCE_STRIDE, InstanceSet } from '@cutaway/gfx'
import type { CrowdKit } from '@cutaway/gfx'
import type { ExhibitGfx, WorldStream } from '@cutaway/kit'
import { AGENT_WALKING } from '@cutaway/sim'
import type { Siege } from '@cutaway/sim'
import { CHUNK_STATE } from '@cutaway/stream'

/** Characters drawn at once: the walkers, and the ones still falling over. */
const CROWD_CAPACITY = 2400
const CORPSES = 400
/** How tall a skeleton stands on the board, in meters. */
const HEIGHT_M = 1.05
/** How far the board is lifted over the world's own ground, so the two do not fight for the same pixels. */
const BOARD_LIFT_M = 0.03

export interface SiegeScene {
    /** The board's first corner in the world, and its size. */
    readonly cornerX: number
    readonly cornerZ: number
    readonly widthM: number
    readonly depthM: number
    /** The towers, from the game's list. Call when one is built or sold. */
    syncTowers: (siege: Siege) => void
    /** The board's picture of the flow field. Call when the field is solved again. */
    syncField: (siege: Siege) => void
    /** Every walker and every body, into one draw. Call each frame. Returns how many were drawn. */
    syncCrowd: (siege: Siege, timeS: number) => number
    /** Stream the city round the board, and keep the two chunks under it out of sight. Call each frame. */
    streamWorld: (dtS: number) => boolean
    dispose: () => void
}

/**
 * The battlefield, built from the three exhibits before it: the Conveyor's streamed city all round (E3.3),
 * Flow's field as the ground (E4.2), and Crowd's baked skeletons walking on it (E4.3). The board takes the
 * place of two of the city's chunks.
 */
export function buildSiegeScene(gfx: ExhibitGfx, world: WorldStream, crowdKit: CrowdKit, siege: Siege): SiegeScene {
    const { grid } = siege
    const chunkM = world.policy.chunkSizeM
    const widthM = grid.width * grid.cellM
    const depthM = grid.height * grid.cellM
    // Where the city is busiest, so there is plenty to see over the wall. The board is the two chunks side
    // by side just north of that corner.
    const [busyX, busyZ] = world.busiestCorner()
    const cornerX = busyX - chunkM
    const cornerZ = busyZ - chunkM
    const firstChunkX = Math.round(cornerX / chunkM)
    const chunkZ = Math.round(cornerZ / chunkM)
    const chunksWide = Math.round(widthM / chunkM)
    const centerX = cornerX + widthM / 2
    const centerZ = cornerZ + depthM / 2

    // ----- E3.3: the city, streamed. Here it is scenery, so the network is made instant. -----
    world.policy.loadRadiusM = 62
    world.policy.keepRadiusM = 90
    world.network.latencyMs = 0
    world.network.bandwidthBytesPerS = 1e9
    let settledFrames = 0

    // ----- E4.2: the ground is the field -----
    const ground = new FlowGround(gfx.stage, grid.width, grid.height, grid.cellM)
    ground.object.name = 'siege-board'
    ground.place(cornerX, cornerZ, BOARD_LIFT_M)
    ground.object.renderOrder = 0

    // ----- Towers: the kit's water tower, one per tower, through the slot list (D12) -----
    const tower = gfx.artKit.model('watertower')
    const towerSize = (grid.cellM * 0.82) / Math.max(tower.max[0] - tower.min[0], tower.max[2] - tower.min[2])
    const towers = new InstanceSet({
        kit: gfx.artKit,
        stage: gfx.stage,
        runs: [{ model: tower, start: 0, count: 0 }],
        data: new Float32Array(grid.width * grid.height * INSTANCE_STRIDE),
    })
    towers.object.name = 'siege-towers'
    towers.setDrawn(0, 0, 0)

    // ----- E4.3: the crowd, one draw, poses from the baked table -----
    const crowd = new CrowdInstances(crowdKit, gfx.stage, CROWD_CAPACITY)
    crowd.object.name = 'siege-crowd'
    const unit = HEIGHT_M / crowdKit.asset.manifest.heightM
    const run = crowdKit.clip('Running_A')
    const death = crowdKit.clip('Death_A')
    const { fps } = crowdKit.asset.manifest
    const runRatePerS = fps / run.frames
    const deathS = death.frames / fps
    // The fallen: where each one fell, which way it faced, and when.
    const corpseX = new Float32Array(CORPSES)
    const corpseZ = new Float32Array(CORPSES)
    const corpseYaw = new Float32Array(CORPSES)
    const corpseAtS = new Float32Array(CORPSES).fill(-1e9)
    let nextCorpse = 0

    gfx.scene.add(ground.object, towers.object, crowd.object)

    return {
        cornerX,
        cornerZ,
        widthM,
        depthM,

        syncTowers(game) {
            const { data, slots } = towers
            for (let t = 0; t < game.towerCount; t++) {
                const cell = game.towerCell[t] ?? 0
                const cx = cell % grid.width
                const cy = (cell - cx) / grid.width
                const at = t * INSTANCE_STRIDE
                data[at] = cornerX + (cx + 0.5) * grid.cellM
                data[at + 1] = -tower.min[1] * towerSize
                data[at + 2] = cornerZ + (cy + 0.5) * grid.cellM
                data[at + 3] = towerSize
                data[at + 4] = ((cx * 5 + cy * 3) % 8) * (Math.PI / 4)
                data[at + 5] = 0
                data[at + 6] = 0
                slots[t] = t
            }
            towers.setDrawn(0, 0, game.towerCount)
            towers.commitData()
            towers.commit()
        },

        syncField(game) {
            ground.sync(game.solver)
        },

        syncCrowd(game, timeS) {
            const { agents } = game
            // Whoever died this tick leaves a body where they stood.
            for (let d = 0; d < game.diedCount; d++) {
                const i = game.died[d] ?? 0
                corpseX[nextCorpse] = cornerX + (agents.x[i] ?? 0)
                corpseZ[nextCorpse] = cornerZ + (agents.y[i] ?? 0)
                corpseYaw[nextCorpse] = Math.atan2(agents.vx[i] ?? 0, agents.vy[i] ?? 1)
                corpseAtS[nextCorpse] = timeS
                nextCorpse = (nextCorpse + 1) % CORPSES
            }
            let n = 0
            for (let i = 0; i < agents.capacity && n < CROWD_CAPACITY - CORPSES; i++) {
                if (agents.state[i] !== AGENT_WALKING) {
                    continue
                }
                // Facing the way it walks. The beat is the agent's own; the vertex stage keeps the time.
                const yaw = Math.atan2(agents.vx[i] ?? 0, agents.vy[i] ?? 1)
                const x = cornerX + (agents.x[i] ?? 0)
                const z = cornerZ + (agents.y[i] ?? 0)
                crowd.set(n, x, z, yaw, unit, run, (i * 0.618_034) % 1, runRatePerS)
                n += 1
            }
            for (let c = 0; c < CORPSES; c++) {
                const sinceS = timeS - (corpseAtS[c] ?? 0)
                if (sinceS >= 0 && sinceS < deathS + 0.5) {
                    // A clip that plays once: its rate is zero and script says how far through it is.
                    crowd.set(n, corpseX[c] ?? 0, corpseZ[c] ?? 0, corpseYaw[c] ?? 0, unit, death, sinceS / deathS, 0)
                    n += 1
                }
            }
            crowd.setCount(n)
            crowd.commit()
            return n
        },

        streamWorld(dtS) {
            const { streamer, meshes } = world
            streamer.tick(dtS, centerX, centerZ, 1, 0, 0)
            world.follow(centerX, centerZ)
            world.cull(centerX, centerZ, 1, 0, 1e6, true)
            for (let slot = 0; slot < streamer.highWater; slot++) {
                const under =
                    streamer.cz[slot] === chunkZ &&
                    (streamer.cx[slot] ?? 0) >= firstChunkX &&
                    (streamer.cx[slot] ?? 0) < firstChunkX + chunksWide
                if (under && streamer.state[slot] === CHUNK_STATE.live) {
                    meshes.setVisible(slot, false)
                }
            }
            const busy =
                streamer.queueLength + streamer.fetchingCount + streamer.decodingCount + streamer.uploadingCount
            settledFrames = busy === 0 && streamer.liveCount > 0 ? settledFrames + 1 : 0
            return settledFrames >= 2
        },

        dispose() {
            gfx.scene.remove(ground.object, towers.object, crowd.object)
            ground.dispose()
            towers.dispose()
            crowd.dispose()
        },
    }
}
