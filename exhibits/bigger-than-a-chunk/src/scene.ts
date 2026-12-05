import { CHUNK } from '@cutaway/core'
import { ChunkMeshes } from '@cutaway/gfx'
import type { ExhibitContext } from '@cutaway/kit'
import {
    CHUNK_STATE,
    ChunkStreamer,
    chunkInView,
    createGeneratorTransport,
    defaultPolicy,
    generatedCatalog,
    parseColumn,
} from '@cutaway/stream'
import type { DecodedChunk } from '@cutaway/stream'

import type { WorkerGenerator } from './generators.ts'

/** A streamed chunk is E3.6's: a column of the voxel world, 32 x 32 blocks of ground and 64 tall. */
export const COLUMN_M = CHUNK
/** A little wider than E3.6's 96 and 144: a viaduct is five chunks long, and most of it should be in sight. */
export const LOAD_RADIUS_M = 112
export const KEEP_RADIUS_M = 168
const HEADING_LEAN = 0.3
/** What the memory budget charges for a chunk: E3.6's, and a third more for what is built on it. */
const COLUMN_BUDGET_BYTES = 128 * 1024
const MEMORY_BUDGET_BYTES = 24 * 1024 * 1024

/** Where the scene's (0, 0) is in the endless world, in chunks. See E3.6's scene.ts for why there is one. */
export interface WorldOrigin {
    cx: number
    cz: number
}

/** The streamed world: E3.6's pipeline, with this exhibit's generator behind it. */
export interface StructureWorld {
    readonly streamer: ChunkStreamer<DecodedChunk>
    readonly meshes: ChunkMeshes
    /** Draw the live chunks within `viewM` in a cone round the facing direction, or all of them. */
    cull: (x: number, z: number, faceX: number, faceZ: number, viewM: number, everything: boolean) => void
    dispose: () => void
}

const VIEW_HALF_ANGLE_RAD = 0.95
const VIEW_COS = Math.cos(VIEW_HALF_ANGLE_RAD)
const VIEW_SIN = Math.sin(VIEW_HALF_ANGLE_RAD)
/** What a capture's pretend clock charges for an upload, so that its counts are repeatable. */
const SHOT_UPLOAD_BYTES_PER_MS = 200_000

/**
 * Build the streaming pipeline. Nothing here is new: the streamer, its policy, the sliced upload and the meshes
 * are E3.3's, wired as E3.6 wired them. The exhibit throws the whole thing away and builds it again when a setting
 * changes what a chunk holds, which is the plain way to regenerate a world that is a function of its settings.
 * The workers outlive it.
 */
export function createStructureWorld(
    ctx: ExhibitContext,
    origin: WorldOrigin,
    workers: WorkerGenerator,
): StructureWorld {
    const { gfx } = ctx
    const policy = defaultPolicy()
    policy.chunkSizeM = COLUMN_M
    policy.loadRadiusM = LOAD_RADIUS_M
    policy.keepRadiusM = KEEP_RADIUS_M
    policy.headingWeight = HEADING_LEAN
    policy.maxConcurrent = workers.size
    policy.memoryBudgetBytes = MEMORY_BUDGET_BYTES
    const meshes = new ChunkMeshes({
        renderer: gfx.renderer,
        stage: gfx.stage,
        palette: gfx.artKit.texture,
        chunkSizeM: COLUMN_M,
    })
    gfx.scene.add(meshes.object)
    const streamer = new ChunkStreamer<DecodedChunk>({
        catalog: generatedCatalog(COLUMN_BUDGET_BYTES),
        transport: createGeneratorTransport((cx, cz, signal) =>
            workers.generate(cx + origin.cx, cz + origin.cz, signal),
        ),
        decoder: { decode: (bytes, cx, cz) => Promise.resolve(parseColumn(bytes, cx, cz)) },
        sink: meshes,
        policy,
        // The upload budget is a wall-clock budget, so this is the one place a real clock steers work. A capture
        // gets a pretend clock instead, so its counts are repeatable.
        nowMs: ctx.mode === 'shot' ? () => meshes.uploadedBytes / SHOT_UPLOAD_BYTES_PER_MS : () => performance.now(),
    })
    const halfDiagonalM = COLUMN_M * Math.SQRT1_2
    return {
        streamer,
        meshes,
        cull(x, z, faceX, faceZ, viewM, everything) {
            for (let slot = 0; slot < streamer.highWater; slot++) {
                if (streamer.state[slot] !== CHUNK_STATE.live) {
                    continue
                }
                const dx = ((streamer.cx[slot] ?? 0) + 0.5) * COLUMN_M - x
                const dz = ((streamer.cz[slot] ?? 0) + 0.5) * COLUMN_M - z
                meshes.setVisible(
                    slot,
                    everything || chunkInView(dx, dz, faceX, faceZ, viewM, halfDiagonalM, VIEW_COS, VIEW_SIN),
                )
            }
        },
        dispose() {
            streamer.dispose()
            gfx.scene.remove(meshes.object)
            meshes.dispose()
        },
    }
}
