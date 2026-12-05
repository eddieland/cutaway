import type { Material, Mesh } from 'three'

import { ChunkMeshes, createWorldGround } from '@cutaway/gfx'
import {
    CHUNK_STATE,
    ChunkStreamer,
    DecodePool,
    MainThreadDecoder,
    SimulatedTransport,
    chunkInView,
    createFetchTransport,
    createWorldCatalog,
    defaultPolicy,
    isWorldManifest,
    spawnDecodeWorker,
} from '@cutaway/stream'
import type { ChunkDecoder, DecodedChunk, StreamPolicy, WorldCatalog } from '@cutaway/stream'

import type { ExhibitContext } from './types.ts'

export interface WorldStreamOptions {
    /** One material per district instead of a single shared one. The caller disposes them. */
    readonly materialFor?: (district: number) => Material
    /** Upload slices are at most this many vertices. */
    readonly maxPartVertices?: number
}

/** The streamed world, wired up: every piece an exhibit might want to show or change. */
export interface WorldStream {
    readonly catalog: WorldCatalog
    /** Live settings. Sliders write into this; the streamer reads it every tick. */
    readonly policy: StreamPolicy
    /** The simulated network in front of the real one. Advance it on the fixed clock. */
    readonly network: SimulatedTransport
    /** Cosine of the half-angle `cull` uses. Count holes with the same cone. */
    readonly viewCos: number
    readonly streamer: ChunkStreamer<DecodedChunk>
    readonly meshes: ChunkMeshes
    readonly pool: DecodePool
    /** The decoder used while `decodeOnMainThread` is set. */
    readonly mainThread: MainThreadDecoder
    /** E3.4's first break-it switch: decode inside the frame instead of in a worker. */
    decodeOnMainThread: boolean
    readonly ground: Mesh
    /** Keep the ground under the camera. Call once per frame. */
    follow: (x: number, z: number) => void
    /**
     * Decide which live chunks are drawn: those within `viewM` in a cone around the facing
     * direction, or all of them when `everything` is set (the observer's view).
     */
    cull: (x: number, z: number, faceX: number, faceZ: number, viewM: number, everything: boolean) => void
    /** Where to start: the chunk corner with the most going on around it, in meters. */
    busiestCorner: () => [number, number]
    dispose: () => void
}

/** Half the angle of the cone that counts as in view. Wider than the camera, for safety. */
const VIEW_HALF_ANGLE_RAD = 0.95
const VIEW_COS = Math.cos(VIEW_HALF_ANGLE_RAD)
const VIEW_SIN = Math.sin(VIEW_HALF_ANGLE_RAD)
/**
 * Bytes the pretend clock of a capture charges per millisecond of upload. Slow enough that one heavy chunk uploaded
 * whole is over E3.4's allowance by itself, so that shot does not depend on how many chunks finish in the same frame.
 */
const SHOT_UPLOAD_BYTES_PER_MS = 200_000

/**
 * Build the whole streaming pipeline for the shared world:
 *
 *   real fetch -> simulated network -> decode workers -> time-sliced upload -> meshes
 *
 * This is wiring only. The rules are in `@cutaway/stream`'s policy.ts.
 */
export async function createWorldStream(ctx: ExhibitContext, options: WorldStreamOptions = {}): Promise<WorldStream> {
    const { gfx } = ctx
    const response = await fetch(`${ctx.assetsUrl}world.json`, { signal: ctx.signal })
    const manifest: unknown = response.ok ? await response.json() : null
    if (!isWorldManifest(manifest)) {
        throw new Error('World manifest missing. Run `npm run bake`.')
    }
    const catalog = createWorldCatalog(manifest)
    const policy = { ...defaultPolicy(), chunkSizeM: manifest.chunkSizeM }

    const direct = createFetchTransport(ctx.assetsUrl)
    const network = new SimulatedTransport({
        source: (url, range, signal) => direct.fetch(url, range, signal),
        sizeOf: (url) => catalog.sizeOfUrl(url),
        rng: ctx.rng.fork('network'),
    })

    const settings = {
        kit: gfx.artKit.bin,
        chunkSizeM: manifest.chunkSizeM,
        maxPartVertices: options.maxPartVertices ?? 8192,
        occlusion: true,
    }
    // Leave two cores for the page and the compositor; three workers is plenty for decode.
    const cores = globalThis.navigator.hardwareConcurrency || 4
    const pool = new DecodePool(spawnDecodeWorker, Math.max(1, Math.min(3, cores - 2)), settings)
    // performance.now() here only measures, for the HUD and E3.4's bars.
    const mainThread = new MainThreadDecoder(settings, () => performance.now())

    const meshes = new ChunkMeshes({
        renderer: gfx.renderer,
        stage: gfx.stage,
        palette: gfx.artKit.texture,
        chunkSizeM: manifest.chunkSizeM,
        ...(options.materialFor === undefined ? {} : { materialFor: options.materialFor }),
    })
    const ground = createWorldGround(gfx.stage, manifest.chunkSizeM, 900)
    gfx.scene.add(ground, meshes.object)

    const stream: WorldStream = {
        catalog,
        policy,
        network,
        viewCos: VIEW_COS,
        meshes,
        pool,
        mainThread,
        decodeOnMainThread: false,
        ground,
        streamer: new ChunkStreamer<DecodedChunk>({
            catalog,
            transport: network,
            decoder: {
                decode: (bytes, cx, cz, signal) =>
                    stream.decodeOnMainThread ? mainThread.decode(bytes, cx, cz) : pool.decode(bytes, cx, cz, signal),
            } satisfies ChunkDecoder<DecodedChunk>,
            sink: meshes,
            policy,
            // The upload budget is a wall-clock budget, so this is the one place a real clock
            // steers work. A capture gets a pretend clock instead, so its counts are repeatable.
            nowMs:
                ctx.mode === 'shot' ? () => meshes.uploadedBytes / SHOT_UPLOAD_BYTES_PER_MS : () => performance.now(),
        }),
        follow(x, z) {
            // Whole meters: the ground's pattern comes from world position, so it does not slide.
            ground.position.set(Math.round(x), 0, Math.round(z))
        },
        cull(x, z, faceX, faceZ, viewM, everything) {
            const { streamer } = stream
            const size = manifest.chunkSizeM
            const halfDiagonalM = size * Math.SQRT1_2
            for (let slot = 0; slot < streamer.highWater; slot++) {
                if (streamer.state[slot] !== CHUNK_STATE.live) {
                    continue
                }
                const dx = ((streamer.cx[slot] ?? 0) + 0.5) * size - x
                const dz = ((streamer.cz[slot] ?? 0) + 0.5) * size - z
                meshes.setVisible(
                    slot,
                    everything || chunkInView(dx, dz, faceX, faceZ, viewM, halfDiagonalM, VIEW_COS, VIEW_SIN),
                )
            }
        },
        busiestCorner() {
            const n = manifest.sizeChunks
            const triangles = manifest.triangles
            let best: [number, number] = [0, 0]
            let most = -1
            for (let cz = 1; cz < n; cz++) {
                for (let cx = 1; cx < n; cx++) {
                    const sum =
                        (triangles[cz * n + cx] ?? 0) +
                        (triangles[cz * n + cx - 1] ?? 0) +
                        (triangles[(cz - 1) * n + cx] ?? 0) +
                        (triangles[(cz - 1) * n + cx - 1] ?? 0)
                    if (sum > most) {
                        most = sum
                        best = [cx * manifest.chunkSizeM, cz * manifest.chunkSizeM]
                    }
                }
            }
            return best
        },
        dispose() {
            stream.streamer.dispose()
            pool.dispose()
            gfx.scene.remove(ground, meshes.object)
            meshes.dispose()
            ground.geometry.dispose()
            const material: Material | Material[] = ground.material
            if (!Array.isArray(material)) {
                material.dispose()
            }
        },
    }
    return stream
}
