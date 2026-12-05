import { ChunkMeshes } from '@cutaway/gfx'
import type { ExhibitContext } from '@cutaway/kit'
import {
    CHUNK_STATE,
    ChunkStreamer,
    chunkInView,
    createGeneratorTransport,
    defaultPolicy,
    generatedCatalog,
} from '@cutaway/stream'
import type { DecodedChunk, StreamPolicy } from '@cutaway/stream'

import { MainThreadGenerator, WorkerGenerator } from './generators.ts'
import { COLUMN_BUDGET_BYTES, COLUMN_M, parseColumn } from './technique.ts'

/**
 * Where the scene's (0, 0) is in the endless world, in chunks.
 *
 * A world with no edge has no largest coordinate, and the GPU works in 32-bit floats, which
 * hold about seven digits: 300 km from the origin a float cannot tell two points 3 cm apart,
 * and the terrain tears. So the scene never goes there. The traveler, the streamer and every
 * mesh live in a small frame around this origin, and the one thing that needs to know where
 * in the world that frame is, is the generator: it adds the origin to a chunk's coordinates
 * before asking the terrain function, which works in 64-bit numbers and is exact for far
 * longer than anyone can walk.
 */
export interface WorldOrigin {
    cx: number
    cz: number
}

/** The generated world, wired up: every piece the exhibit shows or changes. */
export interface InfiniteWorld {
    /** Live settings. The exhibit writes into this; the streamer reads it every tick. */
    readonly policy: StreamPolicy
    readonly streamer: ChunkStreamer<DecodedChunk>
    readonly meshes: ChunkMeshes
    readonly workers: WorkerGenerator
    readonly mainThread: MainThreadGenerator
    /** The break-it switch: generate inside the frame instead of in a worker. */
    generateOnMainThread: boolean
    /** Cosine of the half-angle `cull` uses. Count holes with the same cone. */
    readonly viewCos: number
    /**
     * Decide which live chunks are drawn: those within `viewM` in a cone around the facing
     * direction, or all of them when `everything` is set (the observer's view).
     */
    cull: (x: number, z: number, faceX: number, faceZ: number, viewM: number, everything: boolean) => void
    dispose: () => void
}

/** Half the angle of the cone that counts as in view. Wider than the camera, for safety. */
const VIEW_HALF_ANGLE_RAD = 0.95
const VIEW_COS = Math.cos(VIEW_HALF_ANGLE_RAD)
const VIEW_SIN = Math.sin(VIEW_HALF_ANGLE_RAD)
/** What a capture's pretend clocks charge, so that its counts are repeatable. */
const SHOT_UPLOAD_BYTES_PER_MS = 200_000
const SHOT_GENERATE_MS = 5

/**
 * Build the streaming pipeline for the generated world. It is E3.3's (kit's `createWorldStream`)
 * with the first two boxes replaced by one:
 *
 *   E3.3   real fetch -> simulated network -> decode workers -> time-sliced upload -> meshes
 *   E3.6                  generator workers ->  (no decode)  -> time-sliced upload -> meshes
 *
 * The streamer, its policy, the sliced upload and the meshes are the very same classes.
 */
export function createInfiniteWorld(ctx: ExhibitContext, origin: WorldOrigin): InfiniteWorld {
    const { gfx } = ctx
    const policy = defaultPolicy()
    // Leave two cores for the page and the compositor, as E3.3's decode pool does.
    const cores = globalThis.navigator.hardwareConcurrency || 4
    const workers = new WorkerGenerator(ctx.seed, Math.max(1, Math.min(3, cores - 2)))
    // performance.now() here only measures, for the HUD and the flags.
    let pretendMs = 0
    const mainThread = new MainThreadGenerator(
        ctx.seed,
        ctx.mode === 'shot' ? () => (pretendMs += SHOT_GENERATE_MS) : () => performance.now(),
    )
    const meshes = new ChunkMeshes({
        renderer: gfx.renderer,
        stage: gfx.stage,
        palette: gfx.artKit.texture,
        chunkSizeM: COLUMN_M,
    })
    gfx.scene.add(meshes.object)

    const world: InfiniteWorld = {
        policy,
        meshes,
        workers,
        mainThread,
        generateOnMainThread: false,
        viewCos: VIEW_COS,
        streamer: new ChunkStreamer<DecodedChunk>({
            // No manifest: every chunk exists, and none has been made.
            catalog: generatedCatalog(COLUMN_BUDGET_BYTES),
            // The swap. Where E3.3 has a network, this has a function.
            transport: createGeneratorTransport((cx, cz, signal) => {
                // The streamer's chunk (cx, cz) is this far from the scene's origin; the generator is told where
                // that is in the world.
                const generator = world.generateOnMainThread ? mainThread : workers
                return generator.generate(cx + origin.cx, cz + origin.cz, signal)
            }),
            // A generated column arrives ready to upload: "decoding" is making views of it.
            decoder: { decode: (bytes, cx, cz) => Promise.resolve(parseColumn(bytes, cx, cz)) },
            sink: meshes,
            policy,
            // The upload budget is a wall-clock budget, so this is the one place a real clock
            // steers work. A capture gets a pretend clock instead, so its counts are repeatable.
            nowMs:
                ctx.mode === 'shot' ? () => meshes.uploadedBytes / SHOT_UPLOAD_BYTES_PER_MS : () => performance.now(),
        }),
        cull(x, z, faceX, faceZ, viewM, everything) {
            const { streamer } = world
            const halfDiagonalM = COLUMN_M * Math.SQRT1_2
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
            world.streamer.dispose()
            workers.dispose()
            gfx.scene.remove(meshes.object)
            meshes.dispose()
        },
    }
    return world
}
