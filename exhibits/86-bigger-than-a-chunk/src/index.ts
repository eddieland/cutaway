import { CHUNK, GROUND_LEVEL, PALETTE, surfaceHeight } from '@cutaway/core'
import { OrbitRig } from '@cutaway/gfx'
import { Traveler, catalogEntry, defineExhibit, drawLifecycle, drawSeams } from '@cutaway/kit'
import type { ExhibitContext, ExhibitInstance } from '@cutaway/kit'
import { CHUNK_STATE } from '@cutaway/stream'

import { WorkerGenerator } from './generators.ts'
import { createLesson } from './lesson.ts'
import { COLUMN_M, KEEP_RADIUS_M, createStructureWorld } from './scene.ts'
import type { WorldOrigin } from './scene.ts'
import {
    KIND_NAME,
    REGION_CHUNKS,
    REGION_M,
    anchorOf,
    createStructure,
    holdsAnchor,
    nearestViaduct,
    overlaps,
    ringFor,
} from './technique.ts'

const FOG_NEAR_M = 60
const FOG_FAR_M = 110
/** Under a viaduct's deck, so that it stands against the sky. */
const EYE_ABOVE_GROUND_M = 7
const LOOK_AHEAD_M = [0, 6, 12] as const
/** The observer's overlay is drawn above the tallest tower, so that it is never inside one. */
const OVERLAY_Y = GROUND_LEVEL + 32
/** Regions each way from the traveler's own that the count and the overlay cover: all that can hold a live chunk. */
const REGION_SPAN = Math.ceil(KEEP_RADIUS_M / REGION_M) + 1
const DEFAULT_LARGEST = 5

async function mount(ctx: ExhibitContext): Promise<ExhibitInstance> {
    const { gfx, panel, hud } = ctx
    const seed = ctx.seed
    const origin: WorldOrigin = { cx: 0, cz: 0 }
    ctx.bindPose(
        'at',
        2,
        () => [origin.cx, origin.cz],
        ([cx = 0, cz = 0]) => {
            origin.cx = Math.round(cx)
            origin.cz = Math.round(cz)
        },
    )

    // ----- Controls: the reveal, the break-it switch, and the play slider -----
    const observing = panel.toggle({ id: 'obs', label: 'Observer', value: false, primary: true })
    const asking = panel.toggle({ id: 'ask', label: 'Ask regions', value: true, primary: true, breakIt: true })
    panel.section('Structures')
    const largest = panel.slider({
        id: 'largest',
        label: 'Longest viaduct',
        min: 2,
        max: 10,
        step: 1,
        value: DEFAULT_LARGEST,
        unit: ' chunks',
    })
    panel.section('Travel')
    const speed = panel.slider({ id: 'v', label: 'Travel speed', min: 0, max: 40, step: 1, value: 8, unit: ' m/s' })
    // Captures set this to 0 to photograph generation in progress instead of a settled world.
    ctx.params.register({ kind: 'bool', id: 'settle', value: true })

    // ----- The world: E15's pipeline. Built again whenever a setting changes what a chunk holds -----
    const cores = globalThis.navigator.hardwareConcurrency || 4
    const workers = new WorkerGenerator(seed, Math.max(1, Math.min(3, cores - 2)), () => ({
        largestChunks: largest.value,
        onArrival: !asking.value,
    }))
    let world = createStructureWorld(ctx, origin, workers)
    let builtFor = `${largest.value}/${asking.value}`
    await world.meshes.warm(world.meshes.material === null ? [] : [world.meshes.material], gfx.scene, gfx.cameras.cull)

    // ----- Cameras -----
    // Open beside the nearest long viaduct, looking along it. A link's own pose replaces this.
    const s = createStructure()
    let startX = 16
    let startZ = 16
    let startYaw = -0.6
    if (nearestViaduct(seed, largest.value, s)) {
        const alongX = s.halfX > s.halfZ
        const half = Math.max(s.halfX, s.halfZ)
        // Stand off to one side near one end, and face a point past the middle.
        const fromX = alongX ? -0.55 * half : 58
        const fromZ = alongX ? 58 : -0.55 * half
        const toX = alongX ? 0.3 * half : 0
        const toZ = alongX ? 0 : 0.3 * half
        startX = s.anchorX + fromX - origin.cx * CHUNK
        startZ = s.anchorZ + fromZ - origin.cz * CHUNK
        // The walk rig faces (-sin yaw, -cos yaw).
        startYaw = Math.atan2(fromX - toX, fromZ - toZ)
    }
    const traveler = new Traveler(ctx, startX, startZ, startYaw)
    const walk = traveler.walk
    walk.pitchRad = 0.04
    const groundAt = (x: number, z: number): number =>
        surfaceHeight(seed, Math.floor(x) + origin.cx * COLUMN_M, Math.floor(z) + origin.cz * COLUMN_M)
    const groundAhead = (): number => {
        let highest = 0
        for (const aheadM of LOOK_AHEAD_M) {
            highest = Math.max(highest, groundAt(walk.x + traveler.dirX * aheadM, walk.z + traveler.dirZ * aheadM))
        }
        return highest
    }
    let eyeY = groundAhead() + EYE_ABOVE_GROUND_M
    const observer = new OrbitRig()
    observer.panEnabled = false
    observer.minDistanceM = 80
    observer.maxDistanceM = 1200
    observer.minPitchRad = 0.35
    observer.pitchRad = 1.05
    observer.yawRad = 0.5
    observer.distanceM = 430 / Math.min(1, gfx.aspect) ** 0.5
    ctx.bindPose(
        'over',
        6,
        () => observer.getPose(),
        (pose) => observer.setPose(pose),
    )
    gfx.view.insetCaption = 'your view'

    // ----- HUD -----
    const cutHud = hud.headline('structures cut at a chunk edge')
    const askedHud = hud.counter('asked', 'regions each chunk asks')
    const spanningHud = hud.counter('spanning', 'in more than one chunk')
    const generatedHud = hud.counter('generated', 'chunks generated')
    const liveHud = hud.counter('live', 'chunks in memory')
    const generateMsHud = hud.counter('generateMs', 'last chunk took', 'ms')

    ctx.lesson.setSteps(createLesson({ observing: () => observing.value, asking: () => asking.value }))

    let pendingS = 0
    let wasObserving = false
    let frames = 0
    let settledFrames = 0
    let generatedBefore = 0

    /** Is the chunk at world chunk (cx, cz) live in the scene? */
    const liveAt = (cx: number, cz: number): boolean => {
        const slot = world.streamer.slotAt(cx - origin.cx, cz - origin.cz)
        return slot !== -1 && world.streamer.state[slot] === CHUNK_STATE.live
    }

    /**
     * Look at structure `s` as the world now holds it. Returns 0 if none of its chunks is live, 1 if every live
     * chunk it is in built its part, and 2 if some live chunk did not: cut. With `spans` it says only whether
     * it has more than one live chunk.
     */
    const stateOf = (onArrival: boolean, spans: boolean): number => {
        let live = 0
        let unbuilt = 0
        const cx1 = Math.floor((s.anchorX + s.halfX) / CHUNK)
        const cz1 = Math.floor((s.anchorZ + s.halfZ) / CHUNK)
        for (let cz = Math.floor((s.anchorZ - s.halfZ) / CHUNK); cz <= cz1; cz++) {
            for (let cx = Math.floor((s.anchorX - s.halfX) / CHUNK); cx <= cx1; cx++) {
                if (liveAt(cx, cz)) {
                    live += 1
                    // The same rule the generator followed for that chunk.
                    unbuilt += onArrival && !holdsAnchor(s, cx, cz) ? 1 : 0
                }
            }
        }
        if (spans) {
            return live > 1 ? 1 : 0
        }
        return live === 0 ? 0 : unbuilt > 0 ? 2 : 1
    }

    /** Is a chunk being generated right now that this structure reaches? Its answer is on the way. */
    const answering = (): boolean => {
        const { streamer } = world
        for (let slot = 0; slot < streamer.highWater; slot++) {
            if (streamer.state[slot] !== CHUNK_STATE.fetching) {
                continue
            }
            const x0 = ((streamer.cx[slot] ?? 0) + origin.cx) * CHUNK
            const z0 = ((streamer.cz[slot] ?? 0) + origin.cz) * CHUNK
            if (overlaps(s, x0, z0, x0 + CHUNK - 1, z0 + CHUNK - 1)) {
                return true
            }
        }
        return false
    }

    return {
        update(dtS) {
            traveler.step(dtS, speed.value)
            pendingS += dtS
        },

        frame(dtS) {
            frames += 1
            const watching = observing.value
            const onArrival = !asking.value
            const ring = ringFor(largest.value)

            // A setting that changes what a chunk holds: throw the world away and let it be made again.
            const settings = `${largest.value}/${asking.value}`
            if (settings !== builtFor) {
                builtFor = settings
                generatedBefore += world.streamer.stats.generatedChunks
                world.dispose()
                world = createStructureWorld(ctx, origin, workers)
                settledFrames = 0
            }
            const { streamer } = world

            // ----- Cameras -----
            if (watching && !wasObserving) {
                observer.glideFrom(gfx.cameras.cull)
                if (ctx.mode !== 'exhibit') {
                    observer.settle()
                }
            }
            wasObserving = watching
            gfx.cameras.frozen = watching
            if (watching) {
                observer.update(ctx.intents, dtS)
            }
            const cull = gfx.cameras.cull
            if (cull.far !== 260) {
                cull.far = 260
                cull.updateProjectionMatrix()
            }
            gfx.view.fogNearM = FOG_NEAR_M
            gfx.view.fogFarM = FOG_FAR_M
            gfx.view.observerFogNearM = observer.distanceM * 2.5
            gfx.view.observerFogFarM = observer.distanceM * 6
            const wantedY = groundAhead() + EYE_ABOVE_GROUND_M
            eyeY = ctx.mode === 'shot' ? wantedY : eyeY + (wantedY - eyeY) * Math.min(1, dtS * 4)
            walk.eyeHeightM = eyeY
            traveler.frame(!watching)
            observer.target.set(walk.x, GROUND_LEVEL, walk.z)
            if (watching) {
                observer.apply(gfx.cameras.observer)
            }
            gfx.cameras.update()

            // ----- E12's streamer, E15's generator, and inside it this exhibit's structures -----
            const { faceX, faceZ, dirX, dirZ, speedMPerS } = traveler
            streamer.tick(pendingS, walk.x, walk.z, dirX, dirZ, speedMPerS)
            pendingS = 0
            world.cull(walk.x, walk.z, faceX, faceZ, FOG_FAR_M, watching)

            // ----- Count, and draw, every structure that has a live chunk -----
            const lensOn = ctx.lens.mode.value !== 'off'
            const draw = watching ? gfx.debugObserver : lensOn ? gfx.debugLens : null
            const offX = origin.cx * CHUNK
            const offZ = origin.cz * CHUNK
            const regionX = Math.floor((walk.x + offX) / REGION_M)
            const regionZ = Math.floor((walk.z + offZ) / REGION_M)
            let total = 0
            let cut = 0
            let spanning = 0
            for (let rz = regionZ - REGION_SPAN; rz <= regionZ + REGION_SPAN; rz++) {
                for (let rx = regionX - REGION_SPAN; rx <= regionX + REGION_SPAN; rx++) {
                    if (watching) {
                        // The coarse grid: two sides of each region.
                        const x = rx * REGION_M - offX
                        const z = rz * REGION_M - offZ
                        gfx.debugObserver.line(x, OVERLAY_Y, z, x + REGION_M, OVERLAY_Y, z, PALETTE.ink.hex, true)
                        gfx.debugObserver.line(x, OVERLAY_Y, z, x, OVERLAY_Y, z + REGION_M, PALETTE.ink.hex, true)
                    }
                    if (!anchorOf(seed, rx, rz, largest.value, s)) {
                        continue
                    }
                    const state = stateOf(onArrival, false)
                    const reached = watching && answering()
                    if (state === 0 && !reached) {
                        continue
                    }
                    total += state === 0 ? 0 : 1
                    cut += state === 2 ? 1 : 0
                    spanning += state !== 0 && stateOf(onArrival, true) === 1 ? 1 : 0
                    if (draw === null) {
                        continue
                    }
                    // Its box, and a mast at its anchor: green whole, red and dashed cut, lime while it answers.
                    const hex = reached
                        ? PALETTE.chunkGenerating.hex
                        : state === 2
                          ? PALETTE.chunkFailed.hex
                          : PALETTE.drawn.hex
                    const ax = s.anchorX - offX + 0.5
                    const az = s.anchorZ - offZ + 0.5
                    const top = s.baseY + s.height
                    draw.box(
                        ax - s.halfX - 0.5,
                        s.baseY,
                        az - s.halfZ - 0.5,
                        ax + s.halfX + 0.5,
                        top,
                        az + s.halfZ + 0.5,
                        hex,
                        state === 2,
                    )
                    draw.line(ax, s.baseY, az, ax, top + 8, az, hex)
                    draw.label(
                        state === 2 ? `${KIND_NAME[s.kind] ?? ''}, cut` : (KIND_NAME[s.kind] ?? ''),
                        ax,
                        top + 9,
                        az,
                        hex,
                    )
                }
            }

            // ----- X-ray -----
            if (watching) {
                drawLifecycle(gfx.debugObserver, streamer, COLUMN_M, ctx.clock.timeS, true, OVERLAY_Y)
                // The question: from each chunk being generated, a line to every region it asks.
                const asks = onArrival ? 0 : ring
                for (let slot = 0; slot < streamer.highWater; slot++) {
                    if (streamer.state[slot] !== CHUNK_STATE.fetching) {
                        continue
                    }
                    const cx = (streamer.cx[slot] ?? 0) + origin.cx
                    const cz = (streamer.cz[slot] ?? 0) + origin.cz
                    const x = (cx + 0.5) * CHUNK - offX
                    const z = (cz + 0.5) * CHUNK - offZ
                    const ownX = Math.floor(cx / REGION_CHUNKS)
                    const ownZ = Math.floor(cz / REGION_CHUNKS)
                    for (let rz = ownZ - asks; rz <= ownZ + asks; rz++) {
                        for (let rx = ownX - asks; rx <= ownX + asks; rx++) {
                            const tx = (rx + 0.5) * REGION_M - offX
                            const tz = (rz + 0.5) * REGION_M - offZ
                            gfx.debugObserver.line(x, OVERLAY_Y, z, tx, OVERLAY_Y, tz, PALETTE.chunkGenerating.hex)
                        }
                    }
                }
            } else if (lensOn) {
                drawSeams(gfx.debugLens, streamer, COLUMN_M, FOG_FAR_M, eyeY - EYE_ABOVE_GROUND_M + 0.3)
            }

            // ----- HUD -----
            cutHud.set(cut, total)
            askedHud.set(onArrival ? 1 : (2 * ring + 1) ** 2)
            spanningHud.set(spanning)
            generatedHud.set(generatedBefore + streamer.stats.generatedChunks)
            liveHud.set(streamer.liveCount)
            generateMsHud.set(workers.stats.lastGenerateMs)
            const busy =
                streamer.queueLength + streamer.fetchingCount + streamer.decodingCount + streamer.uploadingCount
            settledFrames = busy === 0 && streamer.liveCount > 0 ? settledFrames + 1 : 0
        },

        shotReady() {
            return !ctx.params.bool('settle') || settledFrames >= 12
        },

        dispose() {
            world.dispose()
            workers.dispose()
        },
    }
}

export const exhibit = defineExhibit({
    meta: catalogEntry('86-bigger-than-a-chunk'),
    shots: {
        // The world round the start, every structure whole.
        hook: { query: 'lens=off', frames: 12 },
        // The reveal: the coarse grid, the anchors and the boxes, caught while chunks are still asking.
        observer: { query: 'obs=1&settle=0', frames: 14 },
        settled: { query: 'obs=1', frames: 12 },
        // Break it: each chunk builds only what is anchored in it. Everything stops at a chunk edge.
        broken: { query: 'ask=0&lens=off', frames: 12 },
        brokenObserver: { query: 'ask=0&obs=1', frames: 12 },
        // Play: viaducts up to ten chunks long, and every chunk asks twenty-five regions.
        long: { query: 'largest=10&obs=1', frames: 12 },
    },
    clip: {
        query: 'lens=off',
        beats: [
            { atS: 3, query: 'ask=0', label: 'Ask regions off' },
            { atS: 6, query: 'obs=1', label: 'Observer' },
        ],
        seconds: 9,
    },
    mount,
})
