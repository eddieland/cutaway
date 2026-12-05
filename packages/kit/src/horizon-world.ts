import { Scene } from 'three'
import type { Material, Mesh, Object3D } from 'three'

import { TileSelector, isHlodManifest, loadRadiusM, shareBudget } from '@cutaway/core'
import type { HlodManifest, HorizonSettings, LiveTiles, TileTree } from '@cutaway/core'
import { ChunkMeshes, createWorldGround } from '@cutaway/gfx'
import {
    CHUNK_STATE,
    ChunkStreamer,
    SimulatedTransport,
    chunkInView,
    createFetchTransport,
    defaultPolicy,
    wrapIndex,
} from '@cutaway/stream'
import type { ChunkCatalog, DecodedChunk, StreamPolicy } from '@cutaway/stream'

import { createTileMaterial } from './horizon-tiles.tsl.ts'
import { createTilePool } from './tile-pool.ts'
import type { TilePool } from './tile-pool.ts'
import type { ExhibitContext } from './types.ts'

/** Nothing the generator places is taller than this: a tile's box, for measuring distance to it. */
const WORLD_HEIGHT_M = 5
/** Upload slices are at most this many vertices, as in E3.3. */
const MAX_PART_VERTICES = 16_384
/** The ground quad reaches this far in every direction: beyond the longest view distance. */
const GROUND_SIZE_M = 12_000
/** The ground's street pattern fades out between these distances from the camera: beyond, it would only shimmer. */
const GROUND_PATTERN_FADE_M = [220, 650] as const
/**
 * Bytes the pretend clock of a capture charges per millisecond of upload (see `createWorldStream`). Fast: upload
 * slicing is E3.4's subject, and a capture of the tile tree should not spend its frames on it.
 */
const SHOT_UPLOAD_BYTES_PER_MS = 4_000_000
/** Half the angle of the cone that counts as in view. Wider than the camera, for safety. */
const VIEW_HALF_ANGLE_RAD = 0.95
const VIEW_COS = Math.cos(VIEW_HALF_ANGLE_RAD)
const VIEW_SIN = Math.sin(VIEW_HALF_ANGLE_RAD)
/** The memory budget rations the finest levels: chunks and the two levels of recipes. The rest are 21 files. */
const RATIONED_LEVELS = 3
/** With the stand-ins off, chunks are asked for no further than this, however far the view is set. */
const MOST_CHUNK_REACH_M = 1200

export interface HorizonWorldOptions {
    /** Where the tiles and the ground are added: `gfx.scene` unless the caller draws the world into its own. */
    readonly parent?: Object3D
}

/** The switches `refine` reads. Keep one and change its fields: `refine` allocates nothing. */
export interface HorizonRefineOptions {
    /** Off is E3.5's break-it: only level 0 is asked for, out to the view distance, and every live chunk is shown. */
    standIns: boolean
    /** Off: the streamers are not ticked. Nothing new is requested or uploaded, and what is live stays. */
    stream: boolean
    /** Show every chosen tile, not only those in a cone in front of the camera: the observer's view. */
    everything: boolean
    /** Shared out between the finest levels by what each has to hold. The coarse levels are not rationed. */
    memoryBudgetBytes: number
}

/** The tile tree, wired up: one of E3.3's streamers for each level, sharing a network and a worker pool. */
export interface HorizonWorld {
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
    /** The walk as the last `refine` left it. It is not run while the stand-ins are off, and is then stale. */
    readonly selector: TileSelector
    /** Per level: how far out its tiles were asked for by the last `refine`, in meters. */
    readonly reachM: Float32Array
    /** Per rationed level (the three finest): its share of the memory budget at the last `refine`. */
    readonly budgetBytes: Float64Array
    /** Tiles the last `refine` chose to draw, before the cone: the walk's list, or every live chunk without it. */
    drawn: number
    /** Triangles in those tiles. */
    triangles: number
    /** Keep the ground under the camera. Call once per frame. */
    follow: (x: number, z: number) => void
    /**
     * Once a frame: tell each level's streamer how far its tiles are needed and tick it with `pendingS` of
     * simulated time, walk the tree from the camera at (x, y, z), and show the chosen tiles that are in front of
     * it. The camera travels along (dirX, dirZ) at `speedMPerS` and faces along (faceX, faceZ).
     */
    refine: (
        pendingS: number,
        x: number,
        y: number,
        z: number,
        dirX: number,
        dirZ: number,
        speedMPerS: number,
        faceX: number,
        faceZ: number,
        pxPerRadian: number,
        settings: HorizonSettings,
        options: HorizonRefineOptions,
    ) => void
    dispose: () => void
}

/** The pipelines are compiled for the scene the tiles will be drawn in, when the caller hands that over. */
function isScene(object: Object3D): object is Scene {
    return object instanceof Scene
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
 * Each level is a grid of tiles, which is exactly what E3.3's streamer schedules: so each level gets a
 * streamer of its own, with its own tile size and load radius, and nothing in `stream` had to change. This is
 * wiring only. Which tiles are drawn is `TileSelector`'s decision, in core's tile-select.ts. E3.5 Horizon
 * teaches it; E7.1 draws the same world.
 */
export async function buildHorizonWorld(ctx: ExhibitContext, options: HorizonWorldOptions = {}): Promise<HorizonWorld> {
    const { gfx } = ctx
    const parent = options.parent ?? gfx.scene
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
    const top = tree.levels - 1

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
    /** Per level: how many bytes a square meter of its tiles weighs once decoded. */
    const bytesPerM2 = Float32Array.from(manifest.levels, (level, l) => {
        const bytes = level.liveBytes.reduce((sum, n) => sum + n, 0) / level.liveBytes.length
        return bytes / (tree.tileSizeM[l] ?? 1) ** 2
    })

    const direct = createFetchTransport(ctx.assetsUrl)
    const network = new SimulatedTransport({
        source: (url, range, signal) => direct.fetch(url, range, signal),
        sizeOf: (url) => sizes.get(url) ?? 0,
        rng: ctx.rng.fork('network'),
    })
    // Leave two cores for the page and the compositor, as E3.3 does.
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
    /** Per level, per streamer slot: 1 when the walk chose that tile this frame. */
    const chosen = streamers.map((streamer) => new Uint8Array(streamer.capacity))
    // One pipeline per level, compiled before any tile arrives, and one at a time: three compiles one at once.
    await meshes[0]?.warm(materials, isScene(parent) ? parent : gfx.scene, gfx.cameras.cull)

    const ground = createWorldGround(gfx.stage, manifest.chunkSizeM, GROUND_SIZE_M, GROUND_PATTERN_FADE_M)
    ground.name = 'horizon-ground'
    parent.add(ground)
    for (const sink of meshes) {
        parent.add(sink.object)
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

    const world: HorizonWorld = {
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
        selector: new TileSelector(),
        reachM: new Float32Array(tree.levels),
        budgetBytes: new Float64Array(RATIONED_LEVELS),
        drawn: 0,
        triangles: 0,
        follow(x, z) {
            // Whole meters: the ground's pattern comes from world position, so it does not slide.
            ground.position.set(Math.round(x), 0, Math.round(z))
        },
        refine(pendingS, x, y, z, dirX, dirZ, speedMPerS, faceX, faceZ, pxPerRadian, settings, switches) {
            const { selector, reachM: reach, budgetBytes: budgets } = world
            const withTree = switches.standIns
            const viewM = settings.viewDistanceM

            // ----- Loading: each level's streamer is told how far its tiles are needed -----
            for (let level = 0; level <= top; level++) {
                let reachM = loadRadiusM(tree, level, y, pxPerRadian, settings)
                if (!withTree) {
                    // Break it: no stand-ins. Everything out to the view distance has to be real chunks.
                    reachM = level === 0 ? Math.min(viewM, MOST_CHUNK_REACH_M) : 0
                }
                reach[level] = reachM
            }
            // The fine levels share the memory budget by what each has to hold. The coarse levels are a
            // handful of files, shared by every copy of the world: they are not rationed.
            shareBudget(reach, bytesPerM2, RATIONED_LEVELS, switches.memoryBudgetBytes, budgets)
            if (switches.stream) {
                // The uploader draws inside a tick: labeled, its draws are not counted as the scene's.
                gfx.passes.begin('upload')
            }
            for (let level = 0; level <= top; level++) {
                const policy = policies[level]
                const streamer = streamers[level]
                if (policy === undefined || streamer === undefined) {
                    continue
                }
                const reachM = reach[level] ?? 0
                policy.loadRadiusM = reachM
                policy.keepRadiusM = reachM === 0 ? 0 : reachM * 1.15 + (tree.tileSizeM[level] ?? 0) * 0.5
                policy.maxConcurrent = 4
                policy.uploadBudgetMs = 1
                policy.memoryBudgetBytes = level < RATIONED_LEVELS ? (budgets[level] ?? 0) : Infinity
                if (switches.stream) {
                    streamer.tick(pendingS, x, z, dirX, dirZ, speedMPerS)
                }
            }
            if (switches.stream) {
                gfx.passes.end()
            }

            // ----- The technique: walk the tree and list the tiles to draw -----
            for (const flags of chosen) {
                flags.fill(0)
            }
            let triangles = 0
            let drawn = 0
            if (withTree) {
                selector.select(tree, live, x, y, z, pxPerRadian, settings)
                for (let i = 0; i < selector.count; i++) {
                    const level = selector.level[i] ?? 0
                    const flags = chosen[level]
                    if (flags !== undefined) {
                        flags[selector.slot[i] ?? 0] = 1
                    }
                    const n = tree.tilesPerSide[level] ?? 1
                    const index = wrapIndex(selector.tz[i] ?? 0, n) * n + wrapIndex(selector.tx[i] ?? 0, n)
                    triangles += manifest.levels[level]?.triangles[index] ?? 0
                }
                drawn = selector.count
            }

            // ----- Draw what was chosen, and of that only what is in front of the camera -----
            for (let level = 0; level <= top; level++) {
                const streamer = streamers[level]
                const sink = meshes[level]
                const flags = chosen[level]
                if (streamer === undefined || sink === undefined || flags === undefined) {
                    continue
                }
                const size = tree.tileSizeM[level] ?? 0
                const halfDiagonalM = size * Math.SQRT1_2
                for (let slot = 0; slot < streamer.highWater; slot++) {
                    if (streamer.state[slot] !== CHUNK_STATE.live) {
                        continue
                    }
                    const tx = streamer.cx[slot] ?? 0
                    const tz = streamer.cz[slot] ?? 0
                    if (!withTree && level === 0) {
                        // With no tree there is nothing to choose: every chunk that has arrived is drawn.
                        flags[slot] = 1
                        drawn += 1
                        const n = tree.tilesPerSide[0] ?? 1
                        triangles += manifest.levels[0]?.triangles[wrapIndex(tz, n) * n + wrapIndex(tx, n)] ?? 0
                    }
                    const dx = (tx + 0.5) * size - x
                    const dz = (tz + 0.5) * size - z
                    const inView =
                        switches.everything ||
                        chunkInView(dx, dz, faceX, faceZ, viewM, halfDiagonalM, VIEW_COS, VIEW_SIN)
                    sink.setVisible(slot, flags[slot] === 1 && inView)
                }
            }
            world.triangles = triangles
            world.drawn = drawn
        },
        dispose() {
            for (const streamer of streamers) {
                streamer.dispose()
            }
            pool.dispose()
            parent.remove(ground)
            for (const sink of meshes) {
                parent.remove(sink.object)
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
    return world
}
