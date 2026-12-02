import { GROUND_LEVEL, PALETTE, cssHex, surfaceHeight } from '@cutaway/core'
import { OrbitRig } from '@cutaway/gfx'
import { Traveller, catalogueEntry, defineExhibit, drawLifecycle, drawRings, drawSeams } from '@cutaway/kit'
import type { ExhibitContext, ExhibitInstance } from '@cutaway/kit'
import { CHUNK_STATE, HitchLog, leanFor } from '@cutaway/stream'
import type { FrameCost } from '@cutaway/stream'

import { createLesson } from './lesson.ts'
import { createInfiniteWorld } from './scene.ts'
import type { WorldOrigin } from './scene.ts'
import { COLUMN_M, applySettings } from './technique.ts'

const FOG_NEAR_M = 34
const FOG_FAR_M = 72
/** How far above the ground the traveller's eye is, and how far ahead it looks for rising ground. */
const EYE_ABOVE_GROUND_M = 8
const LOOK_AHEAD_M = [0, 5, 10] as const
/** The observer's overlay is drawn level with the hilltops, so it lines up with the terrain. */
const OVERLAY_Y = GROUND_LEVEL + 14
const FLAG_HEIGHT_M = 12
/** A link whose traveller is further than this from the scene's origin is re-centred when it opens. */
const REBASE_M = 2048
const QUEUE_ROWS = 6
const STATE_NAME = ['', 'queued', 'generating', 'reading', 'uploading', 'live', 'failed']
const STATE_COLOR = [
    '',
    cssHex(PALETTE.chunkQueued.hex),
    cssHex(PALETTE.chunkGenerating.hex),
    cssHex(PALETTE.chunkDecoding.hex),
    cssHex(PALETTE.chunkUploading.hex),
    cssHex(PALETTE.drawn.hex),
    cssHex(PALETTE.chunkFailed.hex),
]

async function mount(ctx: ExhibitContext): Promise<ExhibitInstance> {
    const { gfx, panel, hud } = ctx
    const seed = ctx.seed
    // Where the scene's origin is in the world, in chunks. In the link, so that a place far away can be shared.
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
    const world = createInfiniteWorld(ctx, origin)
    const { streamer, policy, meshes, workers, mainThread } = world
    const halfDiagonalM = COLUMN_M * Math.SQRT1_2

    // ----- Controls -----
    const observing = panel.toggle({ id: 'obs', label: 'Observer', value: false, primary: true })
    const inWorkers = panel.toggle({
        id: 'work',
        label: 'Workers',
        value: true,
        primary: true,
        breakIt: true,
    })
    const fog = panel.toggle({ id: 'fog', label: 'Fog', value: true })
    panel.section('Travel')
    const speed = panel.slider({ id: 'v', label: 'Travel speed', min: 0, max: 40, step: 1, value: 8, unit: ' m/s' })
    panel.section('Memory')
    const memory = panel.slider({ id: 'mem', label: 'Memory budget', min: 2, max: 24, step: 1, value: 12, unit: ' MB' })
    // Captures set this to 0 to photograph generation in progress instead of a settled world.
    ctx.params.register({ kind: 'bool', id: 'settle', value: true })

    // ----- Cameras -----
    const traveller = new Traveller(ctx, 16, 16, -0.6)
    const walk = traveller.walk
    // A link from someone who walked a long way: fold the distance into the origin, before any chunk is asked
    // for, so the scene starts near its own (0, 0) again. The place is the same; only the bookkeeping moves.
    if (Math.abs(walk.x) > REBASE_M || Math.abs(walk.z) > REBASE_M) {
        const shiftCx = Math.round(walk.x / COLUMN_M)
        const shiftCz = Math.round(walk.z / COLUMN_M)
        origin.cx += shiftCx
        origin.cz += shiftCz
        walk.x -= shiftCx * COLUMN_M
        walk.z -= shiftCz * COLUMN_M
    }
    /** The ground at a point of the scene: the terrain function, asked about the real place. */
    const groundAt = (x: number, z: number): number =>
        surfaceHeight(seed, Math.floor(x) + origin.cx * COLUMN_M, Math.floor(z) + origin.cz * COLUMN_M)
    /** The ground under the traveller and a little ahead, so the eye rises before a hill arrives. */
    const groundAhead = (): number => {
        let highest = 0
        for (const aheadM of LOOK_AHEAD_M) {
            highest = Math.max(highest, groundAt(walk.x + traveller.dirX * aheadM, walk.z + traveller.dirZ * aheadM))
        }
        return highest
    }
    let eyeY = groundAhead() + EYE_ABOVE_GROUND_M
    const observer = new OrbitRig()
    observer.panEnabled = false
    observer.minDistanceM = 80
    observer.maxDistanceM = 900
    observer.minPitchRad = 0.35
    observer.pitchRad = 1.05
    observer.yawRad = 0.5
    observer.distanceM = 330 / Math.min(1, gfx.aspect) ** 0.5
    ctx.bindPose(
        'over',
        6,
        () => observer.getPose(),
        (pose) => observer.setPose(pose),
    )
    gfx.view.insetCaption = 'your view'
    // Compile the chunk pipeline before the first chunk needs it (E13's third habit).
    await meshes.warm(meshes.material === null ? [] : [meshes.material], gfx.scene, gfx.cameras.cull)

    // ----- HUD: the work, and the proof that none of it is a download -----
    const generatedHud = hud.headline('chunks generated')
    const downloadedHud = hud.counter('downloaded', 'bytes downloaded')
    const liveHud = hud.counter('live', 'chunks in memory')
    const holesHud = hud.counter('holes', 'holes ahead')
    const flightHud = hud.counter('inFlight', 'being generated')
    const queuedHud = hud.counter('queued', 'queued')
    const memoryHud = hud.counter('memoryMb', 'memory, MB')
    const travelledHud = hud.counter('travelledM', 'metres travelled')
    const generateMsHud = hud.counter('generateMs', 'last chunk took', 'ms')
    const hitchesHud = hud.counter('hitches', 'hitches flagged')
    const queueHud = hud.list('next up', QUEUE_ROWS)

    // ----- The instruments E13 built: a seismograph, and a flag where each hitch happened -----
    const log = new HitchLog()
    const seismo = ctx.widgets.seismograph({
        budgetMs: 1000 / 60,
        parts: [
            { label: 'generate (main thread)', color: cssHex(PALETTE.chunkGenerating.hex) },
            { label: 'upload', color: cssHex(PALETTE.chunkUploading.hex) },
        ],
    })
    panel.button('Clear flags', () => log.clear())

    ctx.lesson.setSteps(
        createLesson({
            observing: () => observing.value,
            workerGeneration: () => inWorkers.value,
        }),
    )

    // The frame being measured. Its render call happens after `frame` returns, so its books
    // are closed at the start of the next one.
    const cost: FrameCost = { frameMs: 0, decodeMs: 0, uploadMs: 0, compileMs: 0 }
    const stacked = new Float32Array(2)
    let measuredX = walk.x
    let measuredZ = walk.z
    // Simulated seconds that passed in fixed steps since the last display frame.
    let pendingS = 0
    let travelledM = 0
    let wasObserving = false
    let frames = 0
    let settledFrames = 0

    const closeFrame = (): void => {
        cost.frameMs = gfx.lastFrame.frameMs
        const number = log.record(cost, measuredX, measuredZ)
        stacked[0] = cost.decodeMs
        stacked[1] = cost.uploadMs
        seismo.push(cost.frameMs, stacked, number > 0)
    }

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
        // The chunk's place in the world, not in the scene.
        const where = `${(streamer.cx[slot] ?? 0) + origin.cx},${(streamer.cz[slot] ?? 0) + origin.cz}`
        const metres = Math.round(streamer.score[slot] ?? 0)
        queueHud.set(
            row,
            `${where.padEnd(12)}${String(metres).padStart(4)} m  ${STATE_NAME[state] ?? ''}`,
            STATE_COLOR[state] ?? '',
        )
    }

    return {
        update(dtS) {
            traveller.step(dtS, speed.value)
            travelledM += traveller.speedMPerS * dtS
            pendingS += dtS
        },

        frame(dtS) {
            if (frames > 0) {
                closeFrame()
            }
            frames += 1
            const watching = observing.value

            // ----- Settings: the break-it switch and the memory slider write into the policy -----
            world.generateOnMainThread = !inWorkers.value
            applySettings(policy, {
                workerGeneration: inWorkers.value,
                workers: workers.size,
                memoryBudgetMb: memory.value,
            })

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
            const farM = fog.value ? 160 : 420
            const cull = gfx.cameras.cull
            if (cull.far !== farM) {
                cull.far = farM
                cull.updateProjectionMatrix()
            }
            gfx.view.fogNearM = fog.value ? FOG_NEAR_M : 5000
            gfx.view.fogFarM = fog.value ? FOG_FAR_M : 6000
            gfx.view.observerFogNearM = observer.distanceM * 2.5
            gfx.view.observerFogFarM = observer.distanceM * 6
            // The eye follows the ground, eased so that single blocks do not jolt it. A capture snaps.
            const wantedY = groundAhead() + EYE_ABOVE_GROUND_M
            eyeY = ctx.mode === 'shot' ? wantedY : eyeY + (wantedY - eyeY) * Math.min(1, dtS * 4)
            walk.eyeHeightM = eyeY
            traveller.frame(!watching)
            observer.target.set(walk.x, GROUND_LEVEL, walk.z)
            if (watching) {
                observer.apply(gfx.cameras.observer)
            }
            gfx.cameras.update()

            // ----- The technique: one tick of E12's streamer, with a generator behind it -----
            const { faceX, faceZ, dirX, dirZ, speedMPerS } = traveller
            mainThread.frameMs = 0
            streamer.tick(pendingS, walk.x, walk.z, dirX, dirZ, speedMPerS)
            pendingS = 0
            // What it cost this frame. Generation only shows here when it ran on this thread.
            cost.decodeMs = mainThread.frameMs
            cost.uploadMs = streamer.lastUploadMs
            if (cost.decodeMs > 0) {
                measuredX = (mainThread.lastCx + 0.5) * COLUMN_M
                measuredZ = (mainThread.lastCz + 0.5) * COLUMN_M
            } else {
                measuredX = meshes.lastUploadX
                measuredZ = meshes.lastUploadZ
            }

            // ----- Draw only the chunks in view (the observer sees them all) -----
            world.cull(walk.x, walk.z, faceX, faceZ, fog.value ? FOG_FAR_M : farM, watching)

            // ----- X-ray: E12's observer view, with one colour changed -----
            if (watching) {
                drawLifecycle(gfx.debugObserver, streamer, COLUMN_M, ctx.clock.timeS, true, OVERLAY_Y)
                const lean = leanFor(policy, speedMPerS)
                drawRings(
                    gfx.debugObserver,
                    walk.x,
                    walk.z,
                    dirX,
                    dirZ,
                    policy.loadRadiusM,
                    policy.keepRadiusM,
                    lean,
                    OVERLAY_Y,
                )
            } else if (ctx.lens.mode.value !== 'off') {
                drawSeams(gfx.debugLens, streamer, COLUMN_M, FOG_FAR_M, eyeY - EYE_ABOVE_GROUND_M + 0.3)
            }
            // A flag where each hitch happened: on the chunk whose arrival cost the frame.
            for (let number = log.firstNumber; number <= log.total; number++) {
                const at = log.indexOf(number)
                const x = log.x[at] ?? 0
                const z = log.z[at] ?? 0
                const y = groundAt(x, z)
                const hex = PALETTE.chunkFailed.hex
                gfx.debug.line(x, y, z, x, y + FLAG_HEIGHT_M, z, hex)
                gfx.debug.line(x, y + FLAG_HEIGHT_M, z, x + 3, y + FLAG_HEIGHT_M - 1, z, hex)
                gfx.debug.line(x + 3, y + FLAG_HEIGHT_M - 1, z, x, y + FLAG_HEIGHT_M - 2, z, hex)
            }

            // ----- HUD -----
            const stats = streamer.stats
            generatedHud.set(stats.generatedChunks)
            downloadedHud.set(stats.downloadedBytes)
            liveHud.set(streamer.liveCount)
            holesHud.set(
                streamer.countHolesAhead(walk.x, walk.z, faceX, faceZ, FOG_FAR_M + halfDiagonalM, world.viewCos),
            )
            flightHud.set(streamer.fetchingCount)
            queuedHud.set(streamer.queueLength)
            memoryHud.set(streamer.reservedBytes / 2 ** 20)
            travelledHud.set(travelledM)
            generateMsHud.set(inWorkers.value ? workers.stats.lastGenerateMs : mainThread.stats.lastGenerateMs)
            hitchesHud.set(log.total)
            if (frames % 10 === 0) {
                refreshQueue()
            }
            const busy =
                streamer.queueLength + streamer.fetchingCount + streamer.decodingCount + streamer.uploadingCount
            settledFrames = busy === 0 && streamer.liveCount > 0 ? settledFrames + 1 : 0
        },

        shotReady() {
            // Twelve quiet frames: the last chunk is shown, and the HUD's text, which updates every tenth frame,
            // has caught up.
            return !ctx.params.bool('settle') || settledFrames >= 12
        },

        dispose() {
            world.dispose()
        },
    }
}

export const exhibit = defineExhibit({
    meta: catalogueEntry('15-infinite'),
    shots: {
        // The world around the start, all generated: the counts are exact.
        hook: { query: '', frames: 12 },
        // The reveal: E12's observer view, caught while the first chunks are being made.
        observer: { query: 'obs=1&settle=0', frames: 14 },
        // The same view once everything has arrived: the two rings over a full world.
        settled: { query: 'obs=1', frames: 12 },
        // Break it: generate on the main thread. The world still arrives; the flags say what it cost.
        broken: { query: 'work=0&obs=1', frames: 12 },
        // No edge: three hundred kilometres from the start, the same code makes the same kind of world.
        far: { query: 'at=9375_-7813&cam=16_16_2.2_-0.2', frames: 12 },
    },
    clip: {
        query: 'lens=off',
        beats: [{ atS: 3, query: 'obs=1', label: 'Observer' }],
        seconds: 7,
    },
    mount,
})
