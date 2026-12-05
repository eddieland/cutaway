import { AIR, GROUND_LEVEL, PALETTE, blockAt, cssHex, pickBlock, surfaceHeight } from '@cutaway/core'
import type { BlockHit } from '@cutaway/core'
import { OrbitRig, screenRay } from '@cutaway/gfx'
import { Traveler, catalogEntry, defineExhibit, drawLifecycle, drawRings, drawSeams } from '@cutaway/kit'
import type { ExhibitContext, ExhibitInstance } from '@cutaway/kit'
import { CHUNK_STATE, HitchLog, leanFor } from '@cutaway/stream'
import type { FrameCost } from '@cutaway/stream'

import { createLesson } from './lesson.ts'
import { createInfiniteWorld } from './scene.ts'
import type { WorldOrigin } from './scene.ts'
import { COLUMN_M, applySettings } from './technique.ts'

const FOG_NEAR_M = 34
const FOG_FAR_M = 72
/** How far above the ground the traveler's eye is, and how far ahead it looks for rising ground. */
const EYE_ABOVE_GROUND_M = 8
const LOOK_AHEAD_M = [0, 5, 10] as const
/** The observer's overlay is drawn level with the hilltops, so it lines up with the terrain. */
const OVERLAY_Y = GROUND_LEVEL + 14
const FLAG_HEIGHT_M = 12
/** A link whose traveler is further than this from the scene's origin is re-centered when it opens. */
const REBASE_M = 2048
const QUEUE_ROWS = 6
/** Spike SW3's test keeps this many dug blocks outlined; older ones drop off. */
const DIG_MARKS = 64
const DIG_REACH_M = 60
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
    // Spike SW3's test (ROADMAP, Track W2), which the device pass opens: a tap outlines the block it lands on, and
    // two counters say how many taps landed and how many of them while the stick was held. Nothing is dug: whether
    // one thumb can do both is a question about input, asked before E6.17 builds the digging.
    ctx.params.register({ kind: 'bool', id: 'dig', value: false })
    const digTest = ctx.params.bool('dig')

    // ----- Cameras -----
    const traveler = new Traveler(ctx, 16, 16, -0.6)
    const walk = traveler.walk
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
    /** The ground under the traveler and a little ahead, so the eye rises before a hill arrives. */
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
    // Compile the chunk pipeline before the first chunk needs it (E3.4's third habit).
    await meshes.warm(meshes.material === null ? [] : [meshes.material], gfx.scene, gfx.cameras.cull)

    // ----- HUD: the work, and the proof that none of it is a download -----
    const generatedHud = hud.headline('chunks generated')
    const downloadedHud = hud.counter('downloaded', 'bytes downloaded')
    const liveHud = hud.counter('live', 'chunks in memory')
    const holesHud = hud.counter('holes', 'holes ahead')
    const flightHud = hud.counter('inFlight', 'being generated')
    const queuedHud = hud.counter('queued', 'queued')
    const memoryHud = hud.counter('memoryMb', 'memory, MB')
    const traveledHud = hud.counter('traveledM', 'meters traveled')
    const generateMsHud = hud.counter('generateMs', 'last chunk took', 'ms')
    const hitchesHud = hud.counter('hitches', 'hitches flagged')
    const queueHud = hud.list('next up', QUEUE_ROWS)
    const digsHud = digTest ? hud.counter('digs', 'taps that dug') : null
    const digsWalkingHud = digTest ? hud.counter('digsWalking', 'dug with the stick held') : null
    const digMarks = new Int32Array(DIG_MARKS * 3)
    const sight = new Float32Array(6)
    const hit: BlockHit = { x: 0, y: 0, z: 0, beforeX: 0, beforeY: 0, beforeZ: 0 }
    let digs = 0
    let digsWalking = 0
    /** A block of the scene, asked of the terrain function about the real place. */
    const solidAt = (x: number, y: number, z: number): boolean =>
        blockAt(seed, x + origin.cx * COLUMN_M, y, z + origin.cz * COLUMN_M) !== AIR

    // ----- The instruments E3.4 built: a seismograph, and a flag where each hitch happened -----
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
    let traveledM = 0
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
        const meters = Math.round(streamer.score[slot] ?? 0)
        queueHud.set(
            row,
            `${where.padEnd(12)}${String(meters).padStart(4)} m  ${STATE_NAME[state] ?? ''}`,
            STATE_COLOR[state] ?? '',
        )
    }

    return {
        update(dtS) {
            traveler.step(dtS, speed.value)
            traveledM += traveler.speedMPerS * dtS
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
            traveler.frame(!watching)
            observer.target.set(walk.x, GROUND_LEVEL, walk.z)
            if (watching) {
                observer.apply(gfx.cameras.observer)
            }
            gfx.cameras.update()

            // ----- Spike SW3's test: a tap outlines the block under it -----
            const { intents } = ctx
            if (digTest && !watching && intents.tapCount > 0 && ctx.mode === 'exhibit') {
                const canvas = gfx.renderer.domElement
                const ndcX = (intents.tapX / canvas.clientWidth) * 2 - 1
                const ndcY = 1 - (intents.tapY / canvas.clientHeight) * 2
                screenRay(gfx.cameras.view, ndcX, ndcY, sight)
                const [ox = 0, oy = 0, oz = 0, dx = 0, dy = 0, dz = 0] = sight
                if (pickBlock(ox, oy, oz, dx, dy, dz, DIG_REACH_M, solidAt, hit)) {
                    digMarks.set([hit.x, hit.y, hit.z], (digs % DIG_MARKS) * 3)
                    digs += 1
                    digsWalking += intents.moveX !== 0 || intents.moveY !== 0 ? 1 : 0
                }
            }
            for (let mark = 0; mark < Math.min(digs, DIG_MARKS); mark++) {
                const x = digMarks[mark * 3] ?? 0
                const y = digMarks[mark * 3 + 1] ?? 0
                const z = digMarks[mark * 3 + 2] ?? 0
                // A dug block, as E6.3's Lens draws a face that is not there: a blue wire ghost.
                gfx.debug.box(x, y, z, x + 1, y + 1, z + 1, PALETTE.faceHidden.hex)
            }
            digsHud?.set(digs)
            digsWalkingHud?.set(digsWalking)

            // ----- The technique: one tick of E3.3's streamer, with a generator behind it -----
            const { faceX, faceZ, dirX, dirZ, speedMPerS } = traveler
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

            // ----- X-ray: E3.3's observer view, with one color changed -----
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
            traveledHud.set(traveledM)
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
    meta: catalogEntry('infinite'),
    shots: {
        // The world around the start, all generated: the counts are exact.
        hook: { query: '', frames: 12 },
        // The reveal: E3.3's observer view, caught while the first chunks are being made.
        observer: { query: 'obs=1&settle=0', frames: 14 },
        // The same view once everything has arrived: the two rings over a full world.
        settled: { query: 'obs=1', frames: 12 },
        // Break it: generate on the main thread. The world still arrives; the flags say what it cost.
        broken: { query: 'work=0&obs=1', frames: 12 },
        // No edge: three hundred kilometers from the start, the same code makes the same kind of world.
        far: { query: 'at=9375_-7813&cam=16_16_2.2_-0.2', frames: 12 },
    },
    clip: {
        query: 'lens=off',
        beats: [{ atS: 3, query: 'obs=1', label: 'Observer' }],
        seconds: 7,
    },
    mount,
})
