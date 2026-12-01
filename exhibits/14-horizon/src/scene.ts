import type { Material, Mesh } from 'three'

import { isHlodManifest } from '@cutaway/core'
import type { HlodManifest } from '@cutaway/core'
import { ChunkMeshes, createWorldGround } from '@cutaway/gfx'
import type { ExhibitContext } from '@cutaway/kit'
import {
    CHUNK_STATE,
    ChunkStreamer,
    SimulatedTransport,
    createFetchTransport,
    defaultPolicy,
    wrapIndex,
} from '@cutaway/stream'
import type { ChunkCatalog, DecodedChunk, StreamPolicy } from '@cutaway/stream'

import { createTileMaterial } from './scene.tsl.ts'
import type { LiveTiles, TileTree } from './technique.ts'
import { createTilePool } from './tile-pool.ts'
import type { TilePool } from './tile-pool.ts'

/** Nothing the generator places is taller than this: a tile's box, for measuring distance to it. */
const WORLD_HEIGHT_M = 5
/** Upload slices are at most this many vertices, as in E12. */
const MAX_PART_VERTICES = 16_384
/** The ground quad reaches this far in every direction: beyond the longest view distance. */
const GROUND_SIZE_M = 12_000
/** The ground's street pattern fades out between these distances from the camera: beyond, it would only shimmer. */
const GROUND_PATTERN_FADE_M = [220, 650] as const
/**
 * Bytes the pretend clock of a capture charges per millisecond of upload (see `createWorldStream` in kit). Fast:
 * upload slicing is E13's subject, and a capture of this exhibit should not spend its frames on it.
 */
const SHOT_UPLOAD_BYTES_PER_MS = 4_000_000

/** The tile tree, wired up: one of E12's streamers for each level, sharing a network and a worker pool. */
export interface HorizonScene {
    readonly manifest: HlodManifest
    readonly tree: TileTree
    /** The simulated network in front of the real one. Every level's requests share its bandwidth. */
    readonly network: SimulatedTransport
    readonly pool: TilePool
    /** Per level of the tree. */
    readonly streamers: readonly ChunkStreamer<DecodedChunk>[]
    readonly policies: readonly StreamPolicy[]
    readonly meshes: readonly ChunkMeshes[]
    /** "Has this tile arrived?", answered from the streamers. */
    readonly live: LiveTiles
    readonly ground: Mesh
    /** Triangles in all the world's chunks at full detail. */
    readonly worldTriangles: number
    /** Keep the ground under the camera. Call once per frame. */
    follow: (x: number, z: number) => void
    dispose: () => void
}

function treeOf(manifest: HlodManifest): TileTree {
    const levels = manifest.levels.length
    const tilesPerSide = new Uint16Array(levels)
    const tileSizeM = new Float32Array(levels)
    const maxErrorM = new Float32Array(levels)
    const errorM: Float32Array[] = []
    manifest.levels.forEach((level, l) => {
        tilesPerSide[l] = level.tilesPerSide
        tileSizeM[l] = level.spanChunks * manifest.chunkSizeM
        const errors = Float32Array.from(level.errorM)
        errorM.push(errors)
        maxErrorM[l] = errors.reduce((most, error) => Math.max(most, error), 0)
    })
    return {
        levels,
        chunkSizeM: manifest.chunkSizeM,
        tilesPerSide,
        tileSizeM,
        errorM,
        maxErrorM,
        heightM: WORLD_HEIGHT_M,
    }
}

/**
 * Build the pipeline for the whole tree:
 *
 *   real fetch -> simulated network -> tile workers -> time-sliced upload -> meshes, per level
 *
 * Each level is a grid of tiles, which is exactly what E12's streamer schedules: so each level gets a
 * streamer of its own, with its own tile size and load radius, and nothing in `stream` had to change. This is
 * wiring only. Which tiles are drawn is `TileSelector`'s decision, in technique.ts.
 */
export async function buildHorizonScene(ctx: ExhibitContext): Promise<HorizonScene> {
    const { gfx } = ctx
    const lodFile = gfx.artKit.lods?.file
    const [manifestResponse, lodsResponse] = await Promise.all([
        fetch(`${ctx.assetsUrl}hlod.json`, { signal: ctx.signal }),
        fetch(`${ctx.assetsUrl}${lodFile ?? 'kit-lods.bin'}`, { signal: ctx.signal }),
    ])
    const manifest: unknown = manifestResponse.ok ? await manifestResponse.json() : null
    if (!isHlodManifest(manifest) || !lodsResponse.ok) {
        throw new Error('Tile tree missing. Run `npm run bake`.')
    }
    const lods = await lodsResponse.arrayBuffer()
    const tree = treeOf(manifest)

    // ----- What exists, per level: the streamers plan from this before anything arrives -----
    const sizes = new Map<string, number>()
    const catalogs = manifest.levels.map((level): ChunkCatalog => {
        const n = level.tilesPerSide
        const indexOf = (tx: number, tz: number): number => wrapIndex(tz, n) * n + wrapIndex(tx, n)
        const url = (tx: number, tz: number): string => `${level.dir}${wrapIndex(tx, n)}_${wrapIndex(tz, n)}.bin`
        for (let tz = 0; tz < n; tz++) {
            for (let tx = 0; tx < n; tx++) {
                sizes.set(url(tx, tz), level.wireBytes[indexOf(tx, tz)] ?? 0)
            }
        }
        return {
            wireBytes: (tx, tz) => level.wireBytes[indexOf(tx, tz)] ?? 0,
            liveBytes: (tx, tz) => level.liveBytes[indexOf(tx, tz)] ?? 0,
            url,
        }
    })

    const direct = createFetchTransport(ctx.assetsUrl)
    const network = new SimulatedTransport({
        source: (url, range, signal) => direct.fetch(url, range, signal),
        sizeOf: (url) => sizes.get(url) ?? 0,
        rng: ctx.rng.fork('network'),
    })
    // Leave two cores for the page and the compositor, as E12 does.
    const cores = globalThis.navigator.hardwareConcurrency || 4
    const pool = createTilePool(Math.max(1, Math.min(3, cores - 2)), {
        kit: gfx.artKit.bin,
        lods,
        levels: manifest.levels.map((level, l) => ({ kind: level.kind, tileSizeM: tree.tileSizeM[l] ?? 0 })),
        maxPartVertices: MAX_PART_VERTICES,
    })

    const materials = manifest.levels.map((_, l) => createTileMaterial(gfx.stage, gfx.artKit.texture, l))
    const meshes = manifest.levels.map((_, l) => {
        const sink = new ChunkMeshes({
            renderer: gfx.renderer,
            stage: gfx.stage,
            palette: gfx.artKit.texture,
            chunkSizeM: tree.tileSizeM[l] ?? 0,
            // The world wraps: a tile seen again further out is the same file, and is held once.
            shareKey: (tx, tz) => {
                const n = tree.tilesPerSide[l] ?? 1
                return wrapIndex(tz, n) * n + wrapIndex(tx, n)
            },
            materialFor: () => materials[l] ?? materials[0] ?? createTileMaterial(gfx.stage, gfx.artKit.texture, 0),
        })
        sink.object.name = `tiles-level-${l}`
        return sink
    })
    const uploadedBytes = (): number => meshes.reduce((sum, sink) => sum + sink.uploadedBytes, 0)
    const policies = manifest.levels.map((_, l): StreamPolicy => ({
        ...defaultPolicy(),
        chunkSizeM: tree.tileSizeM[l] ?? 0,
    }))
    const streamers = manifest.levels.map((_, l) => {
        const sink = meshes[l]
        const catalog = catalogs[l]
        const policy = policies[l]
        if (sink === undefined || catalog === undefined || policy === undefined) {
            throw new Error('a level of the tile tree is incomplete')
        }
        return new ChunkStreamer<DecodedChunk>({
            catalog,
            transport: network,
            decoder: { decode: (bytes, _tx, _tz, signal) => pool.run({ level: l, bytes }, signal) },
            sink,
            policy,
            // The upload budget is a wall-clock budget, so this is the one place a real clock steers work.
            // A capture gets a pretend clock instead, so its counts are repeatable.
            nowMs: ctx.mode === 'shot' ? () => uploadedBytes() / SHOT_UPLOAD_BYTES_PER_MS : () => performance.now(),
            // Level 0 holds the most records, and far more when the stand-ins are switched off.
            capacity: l === 0 ? 4096 : 1024,
        })
    })
    // One pipeline per level, compiled before any tile arrives, and one at a time: three compiles one at once.
    await meshes[0]?.warm(materials, gfx.scene, gfx.cameras.cull)

    const ground = createWorldGround(gfx.stage, manifest.chunkSizeM, GROUND_SIZE_M, GROUND_PATTERN_FADE_M)
    ground.name = 'e14-ground'
    gfx.scene.add(ground)
    for (const sink of meshes) {
        gfx.scene.add(sink.object)
    }

    const live: LiveTiles = {
        slotOf(level, tx, tz) {
            const streamer = streamers[level]
            if (streamer === undefined) {
                return -1
            }
            const slot = streamer.slotAt(tx, tz)
            return slot >= 0 && streamer.state[slot] === CHUNK_STATE.live ? slot : -1
        },
    }

    return {
        manifest,
        tree,
        network,
        pool,
        streamers,
        policies,
        meshes,
        live,
        ground,
        worldTriangles: (manifest.levels[0]?.triangles ?? []).reduce((sum, n) => sum + n, 0),
        follow(x, z) {
            // Whole metres: the ground's pattern comes from world position, so it does not slide.
            ground.position.set(Math.round(x), 0, Math.round(z))
        },
        dispose() {
            for (const streamer of streamers) {
                streamer.dispose()
            }
            pool.dispose()
            gfx.scene.remove(ground)
            for (const sink of meshes) {
                gfx.scene.remove(sink.object)
                sink.dispose()
            }
            for (const material of materials) {
                material.dispose()
            }
            ground.geometry.dispose()
            const material: Material | Material[] = ground.material
            if (!Array.isArray(material)) {
                material.dispose()
            }
        },
    }
}
