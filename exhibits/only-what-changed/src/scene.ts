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
import { createSaveMaterial } from './scene.tsl.ts'

/** A streamed chunk is E3.6's: a column of the voxel world, 32 x 32 blocks of ground and 64 tall. */
export const COLUMN_M = CHUNK
/** E3.6's two radii. */
const LOAD_RADIUS_M = 96
const KEEP_RADIUS_M = 144
const HEADING_LEAN = 0.3
/** What the memory budget charges for a chunk: E3.6's, and a third more for what is dug into it and built on it. */
const COLUMN_BUDGET_BYTES = 128 * 1024
const MEMORY_BUDGET_BYTES = 16 * 1024 * 1024

/** Where the scene's (0, 0) is in the endless world, in chunks. See E3.6's scene.ts for why there is one. */
export interface WorldOrigin {
    cx: number
    cz: number
}

/** The streamed world: E3.6's pipeline, with one thing E3.6 never needed, a chunk made again while it is on screen. */
export interface EditedWorld {
    readonly streamer: ChunkStreamer<DecodedChunk>
    readonly meshes: ChunkMeshes
    readonly material: ReturnType<typeof createSaveMaterial>
    /** An edit touched scene chunk (cx, cz): have it generated again, with the edits as they are now. */
    refresh: (cx: number, cz: number) => void
    /** Once a frame: put every chunk that came back on screen in place of its old self. Returns how many wait. */
    swap: () => number
    /** Draw the live chunks within `viewM` in a cone round the facing direction. */
    cull: (x: number, z: number, faceX: number, faceZ: number, viewM: number) => void
    dispose: () => void
}

const VIEW_HALF_ANGLE_RAD = 0.95
const VIEW_COS = Math.cos(VIEW_HALF_ANGLE_RAD)
const VIEW_SIN = Math.sin(VIEW_HALF_ANGLE_RAD)
/** What a capture's pretend clock charges for an upload, so that its counts are repeatable. */
const SHOT_UPLOAD_BYTES_PER_MS = 200_000

/**
 * Build the streaming pipeline. The streamer, its policy, the sliced upload and the meshes are E3.3's, wired as E3.6
 * wired them. The exhibit throws the whole thing away and builds it again when the terrain's constant changes,
 * as E6.16 does for its settings. The workers outlive it.
 */
export function createEditedWorld(ctx: ExhibitContext, origin: WorldOrigin, workers: WorkerGenerator): EditedWorld {
    const { gfx } = ctx
    const policy = defaultPolicy()
    policy.chunkSizeM = COLUMN_M
    policy.loadRadiusM = LOAD_RADIUS_M
    policy.keepRadiusM = KEEP_RADIUS_M
    policy.headingWeight = HEADING_LEAN
    policy.maxConcurrent = workers.size
    policy.memoryBudgetBytes = MEMORY_BUDGET_BYTES
    const material = createSaveMaterial(gfx.stage, gfx.artKit.texture)
    const meshes = new ChunkMeshes({
        renderer: gfx.renderer,
        stage: gfx.stage,
        palette: gfx.artKit.texture,
        chunkSizeM: COLUMN_M,
        materialFor: () => material,
    })
    meshes.object.name = 'only-what-changed-chunks'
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

    // ----- A chunk made again -----
    // The streamer's chunks are made once and kept until they are evicted. An edit needs one made again while it
    // is on screen, and the old surface must stay until the new one is here, or every tap would blink a hole 32
    // blocks wide. So the request goes round the streamer, straight to the workers, and the swap is done in one
    // frame: the old meshes out, the new ones in.
    const inFlight = new Map<string, AbortController>()
    /** Chunks edited while the streamer was still making them: made again once they are live. */
    const stale = new Set<string>()
    const arrived: DecodedChunk[] = []
    const liveSlot = (cx: number, cz: number): number => {
        const slot = streamer.slotAt(cx, cz)
        return slot !== -1 && streamer.state[slot] === CHUNK_STATE.live ? slot : -1
    }
    const regenerate = async (cx: number, cz: number, signal: AbortSignal): Promise<void> => {
        try {
            const bytes = await workers.generate(cx + origin.cx, cz + origin.cz, signal)
            arrived.push(parseColumn(bytes, cx, cz))
        } catch {
            // Superseded by a newer edit to the same chunk, or the exhibit was closed.
        }
    }
    const refresh = (cx: number, cz: number): void => {
        const key = `${cx},${cz}`
        const slot = streamer.slotAt(cx, cz)
        if (slot === -1) {
            // Not loaded. Whenever it is, it will be made with the edits of that moment.
            return
        }
        if (streamer.state[slot] !== CHUNK_STATE.live) {
            stale.add(key)
            return
        }
        inFlight.get(key)?.abort()
        const abort = new AbortController()
        inFlight.set(key, abort)
        void regenerate(cx, cz, abort.signal)
    }
    const halfDiagonalM = COLUMN_M * Math.SQRT1_2

    return {
        streamer,
        meshes,
        material,
        refresh,
        swap() {
            for (const decoded of arrived) {
                const slot = liveSlot(decoded.cx, decoded.cz)
                if (slot === -1) {
                    continue
                }
                meshes.evict(slot)
                for (let slice = 0; slice < decoded.parts.length; slice++) {
                    meshes.uploadSlice(slot, decoded.cx, decoded.cz, decoded, slice)
                }
                meshes.show(slot)
                inFlight.delete(`${decoded.cx},${decoded.cz}`)
            }
            arrived.length = 0
            for (const key of stale) {
                const comma = key.indexOf(',')
                const cx = Number(key.slice(0, comma))
                const cz = Number(key.slice(comma + 1))
                const slot = streamer.slotAt(cx, cz)
                if (slot === -1 || streamer.state[slot] === CHUNK_STATE.live) {
                    stale.delete(key)
                    refresh(cx, cz)
                }
            }
            return inFlight.size + stale.size
        },
        cull(x, z, faceX, faceZ, viewM) {
            for (let slot = 0; slot < streamer.highWater; slot++) {
                if (streamer.state[slot] !== CHUNK_STATE.live) {
                    continue
                }
                const dx = ((streamer.cx[slot] ?? 0) + 0.5) * COLUMN_M - x
                const dz = ((streamer.cz[slot] ?? 0) + 0.5) * COLUMN_M - z
                meshes.setVisible(slot, chunkInView(dx, dz, faceX, faceZ, viewM, halfDiagonalM, VIEW_COS, VIEW_SIN))
            }
        },
        dispose() {
            for (const abort of inFlight.values()) {
                abort.abort()
            }
            streamer.dispose()
            gfx.scene.remove(meshes.object)
            meshes.dispose()
            material.dispose()
        },
    }
}
