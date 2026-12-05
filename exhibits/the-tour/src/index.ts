import { Vector2, Vector3 } from 'three'

import { PALETTE, extractPlanes, pixelsPerRadian } from '@cutaway/core'
import type { HorizonSettings } from '@cutaway/core'
import { OrbitRig, ROUTE_DRAWN, ROUTE_OCCLUDED, ROUTE_OUTSIDE, ROUTE_TOO_SMALL, loadCrowdKit } from '@cutaway/gfx'
import { CATALOG, buildHorizonWorld, catalogEntry, defineExhibit } from '@cutaway/kit'
import type { ExhibitContext, ExhibitInstance, HorizonRefineOptions } from '@cutaway/kit'

import { createLesson } from './lesson.ts'
import { DRAW_BOX, DRAW_GHOST, DRAW_SKELETON, WALKER_HEIGHT_M, buildTourScene } from './scene.ts'
import { buildStreetMap } from './streets.ts'
import { CHAPTERS, TOUR_S, chapterAt, chapterStartS, createTourPose, tourAt } from './tour.ts'
import type { Instrument } from './tour.ts'
import { Walkers } from './walkers.ts'
import { drawFrameStack } from './xray.ts'

const CAPACITY = 10_000
/** The crowd's streets: 8 x 8 chunks (192 m) from this chunk, in a dense part of the world, clear of its wrap. */
const MAP_CHUNK_X = 10
const MAP_CHUNK_Z = 10
const MAP_CHUNKS = 8
const CELL_M = 1
const GOAL_RADIUS_M = 7
const FOV_DEG = 55
const VIEW_M = 2200
/** The simulated network: a fast phone connection. */
const BANDWIDTH_BYTES_PER_S = 6_000_000
const LATENCY_MS = 40
const MEMORY_BYTES = 96 * 2 ** 20
const EXPLODE_S = 0.8

const planes = new Float32Array(24)
const lastEye = new Vector3()
const look = new Vector3()
const size = new Vector2()

function mount(ctx: ExhibitContext): Promise<ExhibitInstance> {
    return build(ctx)
}

async function build(ctx: ExhibitContext): Promise<ExhibitInstance> {
    const { gfx, panel, hud } = ctx
    const { renderer, stage, passes } = gfx

    // ----- Controls: the tour, the instruments, and one switch for every system -----
    const playing = panel.toggle({ id: 'tour', label: 'Tour', value: true, primary: true })
    const observing = panel.toggle({ id: 'observer', label: 'Observer', value: false, primary: true })
    const exploding = panel.toggle({ id: 'explode', label: 'Explode', value: false, primary: true })
    panel.section('Systems')
    const streaming = panel.toggle({ id: 'stream', label: 'Streaming (E3.3)', value: true, breakIt: true })
    const standIns = panel.toggle({ id: 'tree', label: 'Stand-ins (E3.5)', value: true, breakIt: true })
    const frustum = panel.toggle({ id: 'frustum', label: 'Frustum, on the GPU (E2.4)', value: true, breakIt: true })
    const occlusion = panel.toggle({ id: 'occlusion', label: 'Occlusion (E2.5)', value: true, breakIt: true })
    const detail = panel.toggle({ id: 'detail', label: 'Level of detail (E2.6)', value: true, breakIt: true })
    const flow = panel.toggle({ id: 'flow', label: 'Flow field (E4.2)', value: true, breakIt: true })
    const poses = panel.toggle({ id: 'poses', label: 'Pose table (E4.3)', value: true, breakIt: true })
    panel.section('Play')
    const walkerCount = panel.slider({
        id: 'walkers',
        label: 'Walkers',
        min: 1000,
        max: CAPACITY,
        step: 1000,
        value: 8000,
    })
    const allowedPx = panel.slider({ id: 'px', label: 'Allowed error', min: 1, max: 8, step: 1, value: 1, unit: ' px' })

    // ----- The world: E3.5's tile tree over E3.3's streamed city, drawn into the capstone's own scene -----
    const crowdKit = await loadCrowdKit(ctx.assetsUrl, ctx.signal)
    const tour = buildTourScene(stage, crowdKit, CAPACITY, gfx.scene)
    const world = await buildHorizonWorld(ctx, { parent: tour.city })
    world.network.latencyMs = LATENCY_MS
    world.network.bandwidthBytesPerS = BANDWIDTH_BYTES_PER_S

    // ----- The crowd: E4.2's field over the streets, E4.3's walkers -----
    const map = buildStreetMap(MAP_CHUNK_X, MAP_CHUNK_Z, MAP_CHUNKS, CELL_M, GOAL_RADIUS_M)
    const walkers = new Walkers(map, CAPACITY, ctx.rng.fork('walkers'))
    const squareX = map.originXM + map.sizeM / 2
    const squareZ = map.originZM + map.sizeM / 2
    const walk = crowdKit.clip('Walking_A')
    const walkRatePerS = crowdKit.asset.manifest.fps / walk.frames
    const scale = WALKER_HEIGHT_M / crowdKit.asset.manifest.heightM
    const { culler, crowd } = tour
    const spheres = culler.buffers.spheres.array

    // ----- Cameras -----
    const cull = gfx.cameras.cull
    cull.fov = FOV_DEG
    cull.near = 0.5
    cull.far = VIEW_M * 1.25 + 300
    cull.updateProjectionMatrix()
    gfx.view.fogNearM = VIEW_M * 0.45
    gfx.view.fogFarM = VIEW_M
    gfx.view.observerFogNearM = VIEW_M
    gfx.view.observerFogFarM = VIEW_M * 3
    gfx.view.showInset = false
    gfx.view.passLabel = 'present'
    gfx.cameras.observer.far = 12_000
    gfx.cameras.observer.updateProjectionMatrix()
    stage.islandRadiusM.value = 1e6
    /** Paused, a drag turns round what the tour was looking at. */
    const orbit = new OrbitRig()
    orbit.minDistanceM = 4
    orbit.maxDistanceM = 900
    const observer = new OrbitRig()
    observer.distanceM = 420
    observer.pitchRad = 0.95
    observer.minDistanceM = 60
    observer.maxDistanceM = 3000
    const pose = createTourPose()
    let tourS = 0
    ctx.bindPose(
        'at',
        1,
        () => [tourS],
        (saved) => {
            tourS = Math.max(0, Math.min(TOUR_S - 0.01, saved[0] ?? 0))
        },
    )

    // ----- HUD -----
    const headline = hud.headline('walkers drawn')
    const outsideHud = hud.counter('outside', 'outside the view')
    const occludedHud = hud.counter('occluded', 'behind the city')
    const smallHud = hud.counter('tooSmall', 'too small to see')
    const boxesHud = hud.counter('boxes', 'drawn as boxes')
    const cityTrianglesHud = hud.counter('cityTriangles', 'city triangles')
    const liveHud = hud.counter('chunks', 'chunks live')
    const blockedHud = hud.counter('blocked', 'walkers blocked')
    const drawsHud = hud.counter('frameDraws', 'draws in the frame')
    const card = ctx.widgets.chapterCard({
        onStep(delta) {
            const { index } = chapterAt(tourS)
            const next = (index + delta + CHAPTERS.length) % CHAPTERS.length
            tourS = chapterStartS(next, tourS)
            shownChapter = -1
        },
    })

    const brokenCount = (): number =>
        [streaming, standIns, frustum, occlusion, detail, flow, poses].filter((control) => !control.value).length
    ctx.lesson.setSteps(
        createLesson({
            paused: () => !playing.value,
            lensOn: () => ctx.lens.mode.value !== 'off',
            broken: brokenCount,
        }),
    )

    // ----- Every walker's look: set once; only where it stands changes -----
    for (let i = 0; i < CAPACITY; i++) {
        crowd.set(i, 0, 0, 0, scale, walk, (i * 0.618_034) % 1, walkRatePerS * (0.85 + ((i * 0.37) % 0.3)))
    }

    const settings: HorizonSettings = { allowedPx: 4, hysteresis: 0.2, viewDistanceM: VIEW_M }
    const switches: HorizonRefineOptions = {
        standIns: true,
        stream: true,
        everything: false,
        memoryBudgetBytes: MEMORY_BYTES,
    }
    let pendingS = 0
    let shownChapter = -1
    // A link that opens paused still starts from the tour's pose: the orbit takes over from it on the first frame.
    let wasPlaying = true
    let wasObserving = false
    let explodeT = exploding.value ? 1 : 0
    let reading = false
    let settledFrames = 0
    let frames = 0
    const shown = { skeletons: 0, boxes: 0, ghosts: 0, outside: 0, occluded: 0, small: 0, drawn: 0 }

    const readBack = async (): Promise<void> => {
        reading = true
        try {
            const [counts, stats] = await Promise.all([culler.readCounts(renderer), culler.readStats(renderer)])
            shown.skeletons = counts[DRAW_SKELETON] ?? 0
            shown.boxes = counts[DRAW_BOX] ?? 0
            shown.ghosts = counts[DRAW_GHOST] ?? 0
            shown.outside = stats[ROUTE_OUTSIDE] ?? 0
            shown.occluded = stats[ROUTE_OCCLUDED] ?? 0
            shown.small = stats[ROUTE_TOO_SMALL] ?? 0
            shown.drawn = stats[ROUTE_DRAWN] ?? 0
        } catch {
            // A lost device leaves the last numbers in place.
        }
        reading = false
    }

    /** What a chapter's instrument means for the controls. The viewer can change them again afterwards. */
    const useInstrument = (instrument: Instrument): void => {
        const lens = instrument === 'circle' || instrument === 'wipe' || instrument === 'full' ? instrument : 'off'
        ctx.lens.mode.value = lens
        observing.value = instrument === 'observer'
        exploding.value = instrument === 'explode'
    }

    /** Where every walker stands, written for the culler (a bounding sphere) and the crowd (place and heading). */
    const syncWalkers = (count: number): void => {
        const { agents } = walkers
        const { data } = crowd
        for (let i = 0; i < count; i++) {
            const x = map.originXM + (agents.x[i] ?? 0)
            const z = map.originZM + (agents.y[i] ?? 0)
            const at = i * 8
            data[at] = x
            data[at + 1] = z
            data[at + 2] = Math.atan2(agents.vx[i] ?? 0, agents.vy[i] ?? 1)
            spheres[i * 4] = x
            spheres[i * 4 + 1] = WALKER_HEIGHT_M * 0.5
            spheres[i * 4 + 2] = z
            spheres[i * 4 + 3] = WALKER_HEIGHT_M * 0.55
        }
        crowd.commit()
        culler.buffers.spheres.needsUpdate = true
        culler.count = count
    }

    return {
        update(dtS) {
            if (playing.value) {
                tourS = (tourS + dtS) % TOUR_S
            }
            world.network.advance(dtS)
            pendingS += dtS
            walkers.step(dtS, walkerCount.value, flow.value)
        },

        frame(dtS) {
            frames += 1
            const { intents } = ctx
            // ----- The tour, or a look round where it stopped -----
            tourAt(tourS, pose)
            if (pose.chapter !== shownChapter) {
                const chapter = CHAPTERS[pose.chapter]
                if (chapter !== undefined) {
                    const meta = CATALOG.find((m) => m.id === chapter.exhibit)
                    card.show(
                        chapter.title,
                        `${pose.chapter + 1} of ${CHAPTERS.length}`,
                        chapter.line,
                        `?x=${chapter.exhibit}`,
                        meta === undefined ? chapter.exhibit : `Open ${meta.number} ${meta.title}`,
                    )
                    if (playing.value || shownChapter === -1) {
                        useInstrument(chapter.instrument)
                    }
                }
                shownChapter = pose.chapter
            }
            const eyeX = squareX + pose.eye[0]
            const eyeY = pose.eye[1]
            const eyeZ = squareZ + pose.eye[2]
            look.set(squareX + pose.look[0], pose.look[1], squareZ + pose.look[2])
            if (!playing.value && wasPlaying) {
                // Pausing hands the camera to an orbit round the point the tour was looking at.
                orbit.target.copy(look)
                const dx = eyeX - look.x
                const dy = eyeY - look.y
                const dz = eyeZ - look.z
                orbit.distanceM = Math.max(orbit.minDistanceM, Math.hypot(dx, dy, dz))
                orbit.yawRad = Math.atan2(dx, dz)
                orbit.pitchRad = Math.asin(Math.max(-1, Math.min(1, dy / orbit.distanceM)))
            }
            wasPlaying = playing.value
            lastEye.copy(cull.position)
            if (playing.value) {
                cull.position.set(eyeX, eyeY, eyeZ)
                cull.lookAt(look)
            } else {
                if (!observing.value && explodeT === 0) {
                    orbit.update(intents, dtS)
                }
                orbit.apply(cull)
            }
            // ----- The observer: above the culling camera, looking down on what it does -----
            const watching = observing.value
            if (watching && !wasObserving) {
                observer.yawRad = Math.atan2(cull.position.x - squareX, cull.position.z - squareZ) + 0.5
                observer.glideFrom(cull)
                if (ctx.mode !== 'exhibit') {
                    observer.settle()
                }
            }
            wasObserving = watching
            gfx.cameras.frozen = watching
            observer.target.set(cull.position.x, 0, cull.position.z)
            if (watching) {
                if (!playing.value) {
                    observer.update(intents, dtS)
                }
                observer.apply(gfx.cameras.observer)
            }
            gfx.cameras.update()

            // ----- 1, 2. Stream and refine the city (E3.3, E3.5) -----
            const moved = lastEye.distanceTo(cull.position)
            const speedMPerS = dtS > 0 ? Math.min(80, moved / dtS) : 0
            const dirX = moved > 1e-4 ? (cull.position.x - lastEye.x) / moved : 0
            const dirZ = moved > 1e-4 ? (cull.position.z - lastEye.z) / moved : 1
            look.set(0, 0, -1).applyQuaternion(cull.quaternion)
            const faceLength = Math.max(1e-4, Math.hypot(look.x, look.z))
            const pxPerRadian = pixelsPerRadian(gfx.heightPx, (FOV_DEG * Math.PI) / 180)
            switches.standIns = standIns.value
            switches.stream = streaming.value
            switches.everything = watching
            world.follow(cull.position.x, cull.position.z)
            world.refine(
                pendingS,
                cull.position.x,
                Math.max(2, cull.position.y),
                cull.position.z,
                dirX,
                dirZ,
                speedMPerS,
                look.x / faceLength,
                look.z / faceLength,
                pxPerRadian,
                settings,
                switches,
            )
            pendingS = 0

            // ----- 3. The walkers stepped in update(); here they are handed to the GPU -----
            const count = walkerCount.value
            syncWalkers(count)
            tour.switches.value.x = poses.value ? 1 : 0

            // ----- 4 to 7. The city, its depth pyramid, the cull, the crowd (E2.5's order, one phase) -----
            renderer.getDrawingBufferSize(size)
            tour.fit(Math.max(1, size.x), Math.max(1, size.y))
            extractPlanes(gfx.cameras.cullViewProjection.elements, gfx.clipZeroToOne, planes)
            culler.setPlanes(planes)
            const route = culler.route
            if (route !== null) {
                route.cameraPosition.value.copy(cull.position)
                route.viewProjection.value.copy(gfx.cameras.cullViewProjection)
                route.pxPerRadian.value = pxPerRadian
                route.allowedPx.value = allowedPx.value
                route.tests.value.set(frustum.value ? 1 : 0, occlusion.value ? 1 : 0, detail.value ? 1 : 0, 0)
            }
            const previous = renderer.getRenderTarget()
            const autoClear = renderer.autoClear
            const drawsBefore = renderer.info.render.drawCalls
            renderer.setRenderTarget(tour.target)
            renderer.autoClear = true
            passes.begin('city')
            renderer.render(tour.city, cull)
            passes.end()
            passes.begin('pyramid')
            void renderer.compute(tour.pyramid)
            passes.end()
            passes.begin('cull')
            culler.cull(renderer)
            passes.end()
            // The ghosts cost vertices: only when something can show them.
            const ghostsShown = watching || ctx.lens.mode.value !== 'off'
            const ghostDraw = tour.draws[DRAW_GHOST]
            if (ghostDraw !== undefined) {
                ghostDraw.visible = ghostsShown
            }
            if (watching) {
                // The observer sees the same world from outside: drawn again from there, after the cull.
                passes.begin('observer')
                renderer.render(tour.city, gfx.cameras.observer)
                passes.end()
            }
            renderer.autoClear = false
            passes.begin('crowd')
            renderer.render(tour.crowdScene, gfx.cameras.view)
            passes.end()
            renderer.autoClear = autoClear
            renderer.setRenderTarget(previous)
            // three leaves indirect draws out of its counters (D53): the crowd's are counted here.
            const frameDraws = renderer.info.render.drawCalls - drawsBefore + (ghostsShown ? 3 : 2) + 1
            if (!reading) {
                void readBack()
            }

            // ----- X-ray -----
            const goal = exploding.value ? 1 : 0
            explodeT =
                ctx.mode === 'shot'
                    ? goal
                    : goal > explodeT
                      ? Math.min(1, explodeT + dtS / EXPLODE_S)
                      : Math.max(0, explodeT - dtS / EXPLODE_S)
            if (explodeT > 0) {
                drawFrameStack(gfx.debug, gfx.cameras.view, passes.ledger, explodeT)
            }
            if (watching) {
                const { debugObserver } = gfx
                debugObserver.frustum(gfx.cameras.cullViewProjectionInverse, gfx.clipZeroToOne, PALETTE.frustum.hex)
                debugObserver.circle(squareX, 0.4, squareZ, map.sizeM / 2, 1, 0, 0, 0, 0, 1, PALETTE.drawn.hex)
            }

            // ----- HUD -----
            headline.set(shown.drawn, count)
            outsideHud.set(shown.outside)
            occludedHud.set(shown.occluded)
            smallHud.set(shown.small)
            boxesHud.set(shown.boxes)
            cityTrianglesHud.set(world.triangles)
            liveHud.set(world.streamers[0]?.liveCount ?? 0)
            blockedHud.set(walkers.agents.blockedCount)
            drawsHud.set(frameDraws)
            let busy = 0
            for (const streamer of world.streamers) {
                busy += streamer.fetchingCount + streamer.decodingCount + streamer.uploadingCount
                busy += streamer.queueLength - streamer.starvedCount
            }
            settledFrames = (busy === 0 || !streaming.value) && world.drawn > 0 ? settledFrames + 1 : 0
        },

        shotReady() {
            // The city has arrived, and the GPU's counts have come back at least once.
            return settledFrames >= 2 && frames > 4 && shown.drawn + shown.outside + shown.occluded + shown.small > 0
        },

        dispose() {
            card.dispose()
            world.dispose()
            tour.dispose()
            crowdKit.dispose()
        },
    }
}

export const exhibit = defineExhibit({
    meta: catalogEntry('the-tour'),
    shots: {
        // Chapters start at 0, 13, 25, 37, 48, 60, 72 and 84 s; each shot is paused late in one.
        hook: { query: 'at=8&tour=0&lens=off', frames: 16 },
        horizon: { query: 'at=23&tour=0&lens=off', frames: 16 },
        'no-stand-ins': { query: 'at=23&tour=0&lens=off&tree=0', frames: 16 },
        crowd: { query: 'at=45&tour=0&lens=off', frames: 16 },
        'no-frustum': { query: 'at=45&tour=0&lens=off&frustum=0', frames: 16 },
        'no-flow': { query: 'at=45&tour=0&lens=off&flow=0', frames: 120 },
        observer: { query: 'at=56&tour=0&lens=off&observer=1', frames: 16 },
        hidden: { query: 'at=70&tour=0&lens=full', frames: 16 },
        'no-occlusion': { query: 'at=70&tour=0&lens=off&occlusion=0', frames: 16 },
        far: { query: 'at=82&tour=0&lens=full', frames: 16 },
        'no-detail': { query: 'at=82&tour=0&lens=off&detail=0', frames: 16 },
        exploded: { query: 'at=94&tour=0&lens=off&explode=1', frames: 16 },
    },
    clip: {
        query: 'at=40&lens=off',
        beats: [{ atS: 3.5, query: 'observer=1', label: 'Observer' }],
        seconds: 7,
    },
    mount,
})
