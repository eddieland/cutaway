import { cssHex, lodRampHex, pixelsPerRadian } from '@cutaway/core'
import { OrbitRig } from '@cutaway/gfx'
import { Traveller, catalogueEntry, defineExhibit, drawLifecycle } from '@cutaway/kit'
import type { ExhibitContext, ExhibitInstance } from '@cutaway/kit'
import { CHUNK_STATE, chunkInView } from '@cutaway/stream'

import { createLesson } from './lesson.ts'
import { buildHorizonScene } from './scene.ts'
import { DEFAULT_ALLOWED_PX, HYSTERESIS, TileSelector, chunksWithinM, loadRadiusM, shareBudget } from './technique.ts'
import type { HorizonSettings } from './technique.ts'
import { drawTileTree, drawTraveller } from './xray.ts'

const FOV_DEG = 60
/** Half the angle of the cone that counts as in view. Wider than the camera, for safety. */
const VIEW_HALF_ANGLE_RAD = 0.95
const VIEW_COS = Math.cos(VIEW_HALF_ANGLE_RAD)
const VIEW_SIN = Math.sin(VIEW_HALF_ANGLE_RAD)
const ALLOWED_PX_STEPS = [1, 2, 4, 8] as const
/** The memory budget rations the finest levels: chunks and the two levels of recipes. The rest are 21 files. */
const RATIONED_LEVELS = 3
/** With the stand-ins off, chunks are asked for no further than this, however far the view is set. */
const MOST_CHUNK_REACH_M = 1200
/** "Worst error" stops counting here. */
const MOST_PX_SHOWN = 99
/** A 4G link, as E12's preset has it. */
const BANDWIDTH_BYTES_PER_S = 1_125_000
const LEVEL_NAME = ['chunks', 'level 1', 'level 2', 'level 3', 'level 4', 'whole world']

async function mount(ctx: ExhibitContext): Promise<ExhibitInstance> {
    const { gfx, panel, hud } = ctx
    const scene = await buildHorizonScene(ctx)
    const { tree, streamers, policies, meshes, network } = scene
    const top = tree.levels - 1

    // ----- Controls -----
    const observing = panel.toggle({ id: 'obs', label: 'Observer', value: false, primary: true })
    const standIns = panel.toggle({ id: 'tree', label: 'Stand-ins', value: true, primary: true, breakIt: true })
    panel.section('View')
    const viewDistance = panel.slider({
        id: 'vd',
        label: 'View distance',
        min: 250,
        max: 4000,
        step: 250,
        value: 3000,
        unit: ' m',
    })
    const altitude = panel.slider({ id: 'alt', label: 'Height', min: 3, max: 200, step: 1, value: 40, unit: ' m' })
    const speed = panel.slider({ id: 'v', label: 'Travel speed', min: 0, max: 60, step: 2, value: 16, unit: ' m/s' })
    const allowed = panel.slider({
        id: 'err',
        label: 'Allowed error',
        min: 0,
        max: ALLOWED_PX_STEPS.length - 1,
        step: 1,
        value: ALLOWED_PX_STEPS.indexOf(DEFAULT_ALLOWED_PX),
        format: (at) => `${ALLOWED_PX_STEPS[at] ?? DEFAULT_ALLOWED_PX} px`,
    })
    panel.section('Network and memory')
    const latency = panel.slider({ id: 'lat', label: 'Latency', min: 0, max: 2000, step: 5, value: 165, unit: ' ms' })
    const memory = panel.slider({
        id: 'mem',
        label: 'Memory budget',
        min: 32,
        max: 192,
        step: 8,
        value: 64,
        unit: ' MB',
    })
    // Captures set this to 0 to photograph a load in progress instead of a settled world.
    ctx.params.register({ kind: 'bool', id: 'settle', value: true })

    // ----- Cameras -----
    const [startX, startZ] = busiestCorner(scene.manifest.levels[0]?.triangles ?? [], tree.tilesPerSide[0] ?? 1)
    const traveller = new Traveller(ctx, startX * tree.chunkSizeM, startZ * tree.chunkSizeM, -0.6)
    const walk = traveller.walk
    walk.pitchRad = -0.16
    const observer = new OrbitRig()
    observer.panEnabled = false
    observer.minDistanceM = 150
    observer.maxDistanceM = 9000
    observer.minPitchRad = 0.3
    observer.pitchRad = 0.95
    observer.yawRad = 0.5
    observer.distanceM = 1500 / Math.min(1, gfx.aspect) ** 0.5
    ctx.bindPose(
        'over',
        6,
        () => observer.getPose(),
        (pose) => observer.setPose(pose),
    )
    gfx.view.insetCaption = 'your view'
    const cull = gfx.cameras.cull
    cull.fov = FOV_DEG
    cull.near = 0.5
    // The observer has to see the whole view disc from above it.
    gfx.cameras.observer.far = 40_000
    gfx.cameras.observer.updateProjectionMatrix()

    // ----- HUD -----
    const trianglesHud = hud.headline('triangles to the horizon')
    const tilesHud = hud.counter('tiles', 'tiles drawn')
    const worstHud = hud.counter('worstPx', 'worst error', 'px')
    const waitingHud = hud.counter('waiting', 'waiting for children')
    const missingHud = hud.counter('missing', 'missing from view')
    const memoryHud = hud.counter('memoryMb', 'memory, MB')
    const levelsHud = hud.list('tiles at each level', tree.levels)
    const rampCss = Array.from({ length: tree.levels }, (_, level) => cssHex(lodRampHex(level)))
    const chunkTriangles = scene.worldTriangles / (tree.tilesPerSide[0] ?? 1) ** 2

    const originX = walk.x
    const originZ = walk.z
    let travelledM = 0
    ctx.lesson.setSteps(
        createLesson({
            observing: () => observing.value,
            travelledM: () => travelledM,
            standIns: () => standIns.value,
        }),
    )

    const selector = new TileSelector()
    const settings: HorizonSettings = { allowedPx: DEFAULT_ALLOWED_PX, hysteresis: HYSTERESIS, viewDistanceM: 3000 }
    /** Per level: how far its tiles are loaded this frame, and how many bytes a square metre of them weighs. */
    const reach = new Float32Array(tree.levels)
    const bytesPerM2 = Float32Array.from(scene.manifest.levels, (level, l) => {
        const bytes = level.liveBytes.reduce((sum, n) => sum + n, 0) / level.liveBytes.length
        return bytes / (tree.tileSizeM[l] ?? 1) ** 2
    })
    const budgets = new Float64Array(RATIONED_LEVELS)
    /** Per level, per streamer slot: 1 when the walk chose that tile this frame. */
    const chosen = streamers.map((streamer) => new Uint8Array(streamer.capacity))
    // Simulated seconds that passed in fixed steps since the last display frame.
    let pendingS = 0
    let wasObserving = false
    let frames = 0
    let settledFrames = 0

    return {
        update(dtS) {
            traveller.step(dtS, speed.value)
            // The simulated network runs on the simulation clock, as in E12.
            network.advance(dtS)
            pendingS += dtS
        },

        frame(dtS) {
            const watching = observing.value
            const withTree = standIns.value
            frames += 1

            // ----- Cameras -----
            walk.eyeHeightM = altitude.value
            if (watching && !wasObserving) {
                observer.glideFrom(cull)
                if (ctx.mode !== 'exhibit') {
                    observer.settle()
                }
            }
            wasObserving = watching
            gfx.cameras.frozen = watching
            if (watching) {
                observer.update(ctx.intents, dtS)
            }
            const viewM = viewDistance.value
            const far = viewM * 1.25 + 300
            if (cull.far !== far) {
                cull.far = far
                cull.updateProjectionMatrix()
            }
            // Haze, not a curtain: it starts half-way out and only closes at the view distance.
            gfx.view.fogNearM = viewM * 0.5
            gfx.view.fogFarM = viewM
            gfx.view.observerFogNearM = Math.max(observer.distanceM * 3, viewM * 2)
            gfx.view.observerFogFarM = Math.max(observer.distanceM * 8, viewM * 5)
            traveller.frame(!watching)
            observer.target.set(walk.x, 0, walk.z)
            if (watching) {
                observer.apply(gfx.cameras.observer)
            }
            gfx.cameras.update()
            scene.follow(walk.x, walk.z)
            travelledM = Math.max(travelledM, Math.hypot(walk.x - originX, walk.z - originZ))

            // ----- Loading: each level's streamer is told how far its tiles are needed -----
            settings.allowedPx = ALLOWED_PX_STEPS[allowed.value] ?? DEFAULT_ALLOWED_PX
            settings.viewDistanceM = viewM
            const pxPerRadian = pixelsPerRadian(gfx.heightPx, (FOV_DEG * Math.PI) / 180)
            const camY = walk.eyeHeightM
            network.latencyMs = latency.value
            network.bandwidthBytesPerS = BANDWIDTH_BYTES_PER_S
            const { dirX, dirZ, faceX, faceZ, speedMPerS } = traveller
            for (let level = 0; level <= top; level++) {
                let reachM = loadRadiusM(tree, level, camY, pxPerRadian, settings)
                if (!withTree) {
                    // Break it: no stand-ins. Everything out to the view distance has to be real chunks.
                    reachM = level === 0 ? Math.min(viewM, MOST_CHUNK_REACH_M) : 0
                }
                reach[level] = reachM
            }
            // The fine levels share the memory budget by what each has to hold. The coarse levels are a
            // handful of files, shared by every copy of the world: they are not rationed.
            shareBudget(reach, bytesPerM2, RATIONED_LEVELS, memory.value * 2 ** 20, budgets)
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
                streamer.tick(pendingS, walk.x, walk.z, dirX, dirZ, speedMPerS)
            }
            pendingS = 0

            // ----- The technique: walk the tree and list the tiles to draw -----
            for (const flags of chosen) {
                flags.fill(0)
            }
            let triangles = 0
            let drawn = 0
            if (withTree) {
                selector.select(tree, scene.live, walk.x, camY, walk.z, pxPerRadian, settings)
                for (let i = 0; i < selector.count; i++) {
                    const level = selector.level[i] ?? 0
                    const flags = chosen[level]
                    if (flags !== undefined) {
                        flags[selector.slot[i] ?? 0] = 1
                    }
                    const n = tree.tilesPerSide[level] ?? 1
                    const index = wrap(selector.tz[i] ?? 0, n) * n + wrap(selector.tx[i] ?? 0, n)
                    triangles += scene.manifest.levels[level]?.triangles[index] ?? 0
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
                        triangles += scene.manifest.levels[0]?.triangles[wrap(tz, n) * n + wrap(tx, n)] ?? 0
                    }
                    const dx = (tx + 0.5) * size - walk.x
                    const dz = (tz + 0.5) * size - walk.z
                    const inView =
                        watching || chunkInView(dx, dz, faceX, faceZ, viewM, halfDiagonalM, VIEW_COS, VIEW_SIN)
                    sink.setVisible(slot, flags[slot] === 1 && inView)
                }
            }

            // ----- X-ray -----
            if (watching) {
                const stackM = withTree ? observer.distanceM * 0.035 : 0
                streamers.forEach((streamer, level) => {
                    const y = 1 + level * stackM
                    drawLifecycle(gfx.debugObserver, streamer, tree.tileSizeM[level] ?? 0, ctx.clock.timeS, false, y)
                })
                if (withTree) {
                    const near = observer.distanceM * 0.7
                    drawTileTree(gfx.debugObserver, tree, selector, stackM, walk.x, walk.z, near, 32)
                }
                drawTraveller(gfx.debugObserver, walk.x, camY, walk.z, faceX, faceZ, viewM)
            } else if (ctx.lens.mode.value !== 'off' && withTree) {
                drawTileTree(gfx.debugLens, tree, selector, 0, walk.x, walk.z, 700, 16)
            }

            // ----- HUD -----
            let heldBytes = 0
            let busy = 0
            streamers.forEach((streamer, level) => {
                busy += streamer.fetchingCount + streamer.decodingCount + streamer.uploadingCount
                // A queue that memory is holding back is not work in progress: it will wait for ever.
                busy += streamer.queueLength - streamer.starvedCount
                heldBytes += meshes[level]?.heldBytes ?? 0
            })
            const wanted = chunksWithinM(tree, viewM)
            trianglesHud.set(triangles, Math.round(wanted * chunkTriangles))
            tilesHud.set(drawn)
            // A tile the camera stands on is at no distance at all, and its error in pixels has no top.
            worstHud.set(withTree ? Math.min(MOST_PX_SHOWN, selector.worstPx) : 0)
            waitingHud.set(withTree ? selector.waiting : 0)
            // With the tree: whole-world tiles in view that have nothing to draw yet. Without: chunks.
            missingHud.set(withTree ? selector.holes : Math.max(0, wanted - (streamers[0]?.liveCount ?? 0)))
            memoryHud.set(heldBytes / 2 ** 20)
            if (frames % 10 === 1) {
                let row = 0
                for (let level = 0; level <= top; level++) {
                    const count = withTree ? (selector.perLevel[level] ?? 0) : level === 0 ? drawn : 0
                    if (count > 0) {
                        const name = (LEVEL_NAME[level] ?? '').padEnd(12)
                        levelsHud.set(row++, `${name}${String(count).padStart(5)}`, rampCss[level] ?? '')
                    }
                }
                levelsHud.setCount(row)
            }

            settledFrames = busy === 0 && drawn > 0 ? settledFrames + 1 : 0
        },

        shotReady() {
            // Two quiet frames: the last tile is shown and the HUD has caught up.
            return !ctx.params.bool('settle') || settledFrames >= 2
        },

        dispose() {
            scene.dispose()
        },
    }
}

function wrap(c: number, size: number): number {
    return ((c % size) + size) % size
}

/** Where to start: the chunk corner with the most triangles around it, in chunks. */
function busiestCorner(triangles: readonly number[], n: number): [number, number] {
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
                best = [cx, cz]
            }
        }
    }
    return best
}

export const exhibit = defineExhibit({
    meta: catalogueEntry('14-horizon'),
    shots: {
        // The view from the high point, on an instant network: the whole world to the horizon.
        hook: { query: 'lat=0', frames: 12 },
        // The same view with the Lens wiped half across: each tile in the colour of its level.
        lens: { query: 'lat=0&lens=wipe&lx=0.5', frames: 12 },
        // From above: the tree of tiles, each labelled with its error.
        observer: { query: 'lat=0&obs=1&vd=1500', frames: 12 },
        // Down in the street: real chunks underfoot, stand-ins beyond.
        street: { query: 'lat=0&alt=3', frames: 12 },
        // A slow network caught mid-load: coarse tiles are drawn while their children are on the way.
        loading: { query: 'obs=1&alt=3&vd=1500&lat=250&settle=0', frames: 45 },
        // Break it: no stand-ins. A short view from where you stand; and from above, the budget spent on a
        // patch of chunks in the middle of a ring that should have been full.
        broken: { query: 'lat=0&tree=0&vd=500&alt=20', frames: 12 },
        brokenfar: { query: 'lat=0&tree=0&obs=1&alt=20&vd=1000', frames: 12 },
    },
    mount,
})
