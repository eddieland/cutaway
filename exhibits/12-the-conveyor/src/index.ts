import { PALETTE, cssHex } from '@cutaway/core'
import { OrbitRig } from '@cutaway/gfx'
import {
    Traveller,
    catalogueEntry,
    createWorldStream,
    defineExhibit,
    drawLifecycle,
    drawRings,
    drawSeams,
} from '@cutaway/kit'
import type { ExhibitContext, ExhibitInstance } from '@cutaway/kit'
import { CHUNK_STATE, leanFor } from '@cutaway/stream'

import { createLesson } from './lesson.ts'
import { applySettings, bandwidthBytesPerS } from './technique.ts'

/** Network presets as slider positions: [bandwidth step, latency in ms]. */
const PRESETS: Readonly<Record<string, readonly [number, number]>> = {
    '4g': [16, 165],
    '3g': [11, 560],
    slow3g: [7, 2000],
}
const FOG_NEAR_M = 28
const FOG_FAR_M = 60
const QUEUE_ROWS = 6
const STATE_NAME = ['', 'queued', 'fetching', 'decoding', 'uploading', 'live', 'failed']
const STATE_COLOR = [
    '',
    cssHex(PALETTE.chunkQueued.hex),
    cssHex(PALETTE.chunkFetching.hex),
    cssHex(PALETTE.chunkDecoding.hex),
    cssHex(PALETTE.chunkUploading.hex),
    cssHex(PALETTE.drawn.hex),
    cssHex(PALETTE.chunkFailed.hex),
]

async function mount(ctx: ExhibitContext): Promise<ExhibitInstance> {
    const { gfx, panel, hud } = ctx
    // Larger upload slices than the default: fewer, bigger meshes keep the observer's view
    // (every chunk at once, twice over with the inset) near the draw-call budget.
    const world = await createWorldStream(ctx, { maxPartVertices: 16_384 })
    const { streamer, policy, network, meshes, catalog } = world
    const size = policy.chunkSizeM
    const halfDiagonalM = size * Math.SQRT1_2

    // ----- Controls -----
    const observing = panel.toggle({ id: 'obs', label: 'Observer', value: false, primary: true })
    const fog = panel.toggle({ id: 'fog', label: 'Fog', value: true, primary: true })
    panel.section('Travel')
    const speed = panel.slider({
        id: 'v',
        label: 'Travel speed',
        min: 0,
        max: 40,
        step: 1,
        value: 8,
        unit: ' m/s',
    })
    panel.section('Network (simulated)')
    const preset = panel.choice({
        id: 'net',
        label: 'Preset',
        value: '4g',
        options: [
            { value: '4g', label: '4G' },
            { value: '3g', label: '3G' },
            { value: 'slow3g', label: 'slow 3G' },
            { value: 'custom', label: 'custom' },
        ],
    })
    const bandwidth = panel.slider({
        id: 'bw',
        label: 'Bandwidth',
        min: 0,
        max: 18,
        step: 1,
        value: 16,
        format: (step) => `${(bandwidthBytesPerS(step) / 1000).toLocaleString('en-US')} kB/s`,
    })
    const latency = panel.slider({
        id: 'lat',
        label: 'Latency',
        min: 0,
        max: 2000,
        step: 5,
        value: 165,
        unit: ' ms',
    })
    const failures = panel.slider({
        id: 'fail',
        label: 'Requests that fail',
        min: 0,
        max: 50,
        step: 5,
        value: 0,
        unit: '%',
    })
    panel.section('Memory')
    const memory = panel.slider({
        id: 'mem',
        label: 'Memory budget',
        min: 8,
        max: 128,
        step: 4,
        value: 64,
        unit: ' MB',
    })
    panel.section('Break it')
    const hysteresis = panel.toggle({ id: 'hyst', label: 'Hysteresis', value: true, breakIt: true })
    const heading = panel.toggle({
        id: 'head',
        label: 'Heading priority',
        value: true,
        breakIt: true,
    })
    const cap = panel.toggle({ id: 'cap', label: 'Concurrency cap', value: true, breakIt: true })
    // Captures set this to 0 to photograph a load in progress instead of a settled world.
    ctx.params.register({ kind: 'bool', id: 'settle', value: true })

    preset.onChange((id) => {
        const values = PRESETS[id]
        if (values === undefined) {
            return
        }
        bandwidth.value = values[0]
        latency.value = values[1]
    })
    const matchPreset = (): void => {
        const values = PRESETS[preset.value]
        if (values !== undefined && (values[0] !== bandwidth.value || values[1] !== latency.value)) {
            preset.value = 'custom'
        }
    }
    bandwidth.onChange(matchPreset)
    latency.onChange(matchPreset)
    matchPreset()

    // ----- Cameras -----
    // Start on a street corner in the busiest part of town, looking along the street.
    const [startX, startZ] = world.busiestCorner()
    const traveller = new Traveller(ctx, startX, startZ, -0.6)
    const walk = traveller.walk
    const observer = new OrbitRig()
    observer.panEnabled = false
    observer.minDistanceM = 60
    observer.maxDistanceM = 700
    observer.minPitchRad = 0.35
    observer.pitchRad = 1.05
    observer.yawRad = 0.5
    observer.distanceM = 250 / Math.min(1, gfx.aspect) ** 0.5
    ctx.bindPose(
        'over',
        6,
        () => observer.getPose(),
        (pose) => observer.setPose(pose),
    )
    gfx.view.insetCaption = 'your view'
    await meshes.warm(meshes.material === null ? [] : [meshes.material], gfx.scene, gfx.cameras.cull)

    // ----- HUD -----
    const liveHud = hud.headline('chunks in memory')
    const holesHud = hud.counter('holes', 'holes ahead')
    const flightHud = hud.counter('inFlight', 'requests in flight')
    const queuedHud = hud.counter('queued', 'queued')
    const reloadsHud = hud.counter('reloads', 'reloaded (thrash)')
    const memoryHud = hud.counter('memoryMb', 'memory, MB')
    const waitHud = hud.counter('waitMs', 'mean wait, ms')
    const queueHud = hud.list('next up', QUEUE_ROWS)
    const total = catalog.manifest.sizeChunks ** 2

    ctx.lesson.setSteps(
        createLesson({
            observing: () => observing.value,
            fog: () => fog.value,
            broken: () => !hysteresis.value || !heading.value || !cap.value,
        }),
    )

    // Simulated seconds that passed in fixed steps since the last display frame.
    let pendingS = 0
    let wasObserving = false
    let frames = 0
    let settledFrames = 0

    /** The HUD's queue: what is being worked on, then what waits, nearest first. */
    const refreshQueue = (): void => {
        let row = 0
        let waiting = 0
        for (let state: number = CHUNK_STATE.uploading; state >= CHUNK_STATE.fetching; state--) {
            for (let slot = 0; slot < streamer.highWater; slot++) {
                if (streamer.state[slot] !== state) {
                    continue
                }
                if (row < QUEUE_ROWS) {
                    writeRow(row++, slot)
                } else {
                    waiting += 1
                }
            }
        }
        for (let i = 0; i < streamer.queueLength; i++) {
            if (row < QUEUE_ROWS) {
                writeRow(row++, streamer.queue[i] ?? 0)
            } else {
                waiting += 1
            }
        }
        queueHud.setCount(row, waiting)
    }
    const writeRow = (row: number, slot: number): void => {
        const state = streamer.state[slot] ?? 0
        const where = `${streamer.cx[slot] ?? 0},${streamer.cz[slot] ?? 0}`
        const metres = Math.round(streamer.score[slot] ?? 0)
        queueHud.set(
            row,
            `${where.padEnd(8)}${String(metres).padStart(4)} m  ${STATE_NAME[state] ?? ''}`,
            STATE_COLOR[state] ?? '',
        )
    }

    return {
        update(dtS) {
            traveller.step(dtS, speed.value)
            // The simulated network runs on the simulation clock: pause, and requests hang in
            // the air; single-step, and you can watch one move.
            network.advance(dtS)
            pendingS += dtS
        },

        frame(dtS) {
            const watching = observing.value
            frames += 1

            // ----- Settings: sliders and break-it switches write straight into the policy -----
            applySettings(policy, {
                hysteresis: hysteresis.value,
                headingPriority: heading.value,
                concurrencyCap: cap.value,
                memoryBudgetMb: memory.value,
            })
            network.bandwidthBytesPerS = bandwidthBytesPerS(bandwidth.value)
            network.latencyMs = latency.value
            network.failureRate = failures.value / 100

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
            const farM = fog.value ? 140 : 420
            const cull = gfx.cameras.cull
            if (cull.far !== farM) {
                cull.far = farM
                cull.updateProjectionMatrix()
            }
            gfx.view.fogNearM = fog.value ? FOG_NEAR_M : 5000
            gfx.view.fogFarM = fog.value ? FOG_FAR_M : 6000
            gfx.view.observerFogNearM = observer.distanceM * 2.5
            gfx.view.observerFogFarM = observer.distanceM * 6
            traveller.frame(!watching)
            observer.target.set(walk.x, 0, walk.z)
            if (watching) {
                observer.apply(gfx.cameras.observer)
            }
            gfx.cameras.update()
            world.follow(walk.x, walk.z)

            // ----- The technique: one tick of the streamer -----
            const { faceX, faceZ, dirX, dirZ, speedMPerS } = traveller
            streamer.tick(pendingS, walk.x, walk.z, dirX, dirZ, speedMPerS)
            pendingS = 0

            // ----- Draw only the chunks in view (the observer sees them all) -----
            world.cull(walk.x, walk.z, faceX, faceZ, fog.value ? FOG_FAR_M : farM, watching)

            // ----- X-ray -----
            if (watching) {
                drawLifecycle(gfx.debugObserver, streamer, size, ctx.clock.timeS)
                const lean = leanFor(policy, speedMPerS)
                drawRings(gfx.debugObserver, walk.x, walk.z, dirX, dirZ, policy.loadRadiusM, policy.keepRadiusM, lean)
            } else if (ctx.lens.mode.value !== 'off') {
                drawSeams(gfx.debugLens, streamer, size, FOG_FAR_M)
            }

            // ----- HUD -----
            const stats = streamer.stats
            liveHud.set(streamer.liveCount, total)
            holesHud.set(
                streamer.countHolesAhead(walk.x, walk.z, faceX, faceZ, FOG_FAR_M + halfDiagonalM, world.viewCos),
            )
            flightHud.set(streamer.fetchingCount)
            queuedHud.set(streamer.queueLength)
            reloadsHud.set(stats.reloads)
            memoryHud.set(streamer.reservedBytes / 2 ** 20)
            waitHud.set(stats.arrivals === 0 ? 0 : (stats.waitSumS / stats.arrivals) * 1000)
            if (frames % 10 === 0) {
                refreshQueue()
            }

            const idle =
                streamer.queueLength + streamer.fetchingCount + streamer.decodingCount + streamer.uploadingCount
            settledFrames = idle === 0 && streamer.liveCount > 0 ? settledFrames + 1 : 0
        },

        shotReady() {
            // Two quiet frames: the last chunk is shown and the HUD has caught up.
            return !ctx.params.bool('settle') || settledFrames >= 2
        },

        dispose() {
            world.dispose()
        },
    }
}

export const exhibit = defineExhibit({
    meta: catalogueEntry('12-the-conveyor'),
    shots: {
        // A settled world on an instant network: the counts are exact.
        hook: { query: 'lat=0&bw=18', frames: 12 },
        nofog: { query: 'lat=0&bw=18&fog=0', frames: 12 },
        // A slow network caught mid-load from above: the lifecycle colours and both rings.
        observer: { query: 'obs=1&lat=600&bw=6&settle=0', frames: 60 },
        // Break it: with the cap off, everything wanted is in flight at once.
        nocap: { query: 'obs=1&cap=0&lat=2000&settle=0', frames: 20 },
    },
    clip: {
        query: 'lens=off',
        beats: [{ atS: 3, query: 'obs=1', label: 'Observer' }],
        seconds: 7,
    },
    mount,
})
