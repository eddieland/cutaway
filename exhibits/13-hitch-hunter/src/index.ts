import { Vector3 } from 'three'
import type { MeshBasicNodeMaterial } from 'three/webgpu'

import { PALETTE, cssHex } from '@cutaway/core'
import { createChunkMaterial } from '@cutaway/gfx'
import { Traveller, catalogueEntry, createWorldStream, defineExhibit } from '@cutaway/kit'
import type { ExhibitContext, ExhibitInstance } from '@cutaway/kit'

import { createLesson } from './lesson.ts'
import { HitchLog, STREAM_BUDGET_MS, compileShareMs, otherMs, streamMs } from './technique.ts'
import type { FrameCost } from './technique.ts'

/** A colour grade per district: park, residential, downtown, industrial. */
const GRADES: readonly (readonly [number, number, number])[] = [
    [0.93, 1.06, 0.93],
    [1.06, 1, 0.94],
    [0.98, 1, 1.07],
    [1.05, 0.97, 0.9],
]
const FOG_NEAR_M = 28
const FOG_FAR_M = 60
const FLAG_HEIGHT_M = 9
/** A tap within this many CSS pixels of a flag opens it. */
const TAP_REACH_PX = 48
/** What a capture pretends one cold pipeline costs, so its counts are repeatable. */
const SHOT_COMPILE_MS = 20
const COLOR = {
    decode: cssHex(PALETTE.chunkDecoding.hex),
    upload: cssHex(PALETTE.chunkUploading.hex),
    compile: cssHex(PALETTE.rejectedOcclusion.hex),
}
const projected = new Vector3()

async function mount(ctx: ExhibitContext): Promise<ExhibitInstance> {
    const { gfx, panel, hud } = ctx

    // ----- One material per district, so that each district needs its own pipeline -----
    // A district's slot stays empty until its first chunk needs a material.
    let materials: (MeshBasicNodeMaterial | undefined)[] = []
    const make = (district: number): MeshBasicNodeMaterial =>
        createChunkMaterial(gfx.stage, gfx.artKit.texture, GRADES[district])
    const world = await createWorldStream(ctx, {
        // Made on first use: whether that first use hitches is the third switch's business.
        materialFor: (district) => (materials[district] ??= make(district)),
    })
    const { streamer, policy, network, meshes, pool } = world

    // ----- Controls: one switch per cause -----
    const worker = panel.toggle({
        id: 'work',
        label: 'Worker decode',
        value: true,
        primary: true,
        breakIt: true,
    })
    const sliced = panel.toggle({
        id: 'slice',
        label: 'Sliced upload',
        value: true,
        primary: true,
        breakIt: true,
    })
    const warm = panel.toggle({
        id: 'warm',
        label: 'Warm-up',
        value: true,
        primary: true,
        breakIt: true,
    })
    panel.section('Travel')
    const speed = panel.slider({
        id: 'v',
        label: 'Travel speed',
        min: 0,
        max: 40,
        step: 1,
        value: 16,
        unit: ' m/s',
    })
    panel.section('Budget')
    const budget = panel.slider({
        id: 'up',
        label: 'Upload budget per frame',
        min: 0.5,
        max: 8,
        step: 0.5,
        value: 2,
        unit: ' ms',
    })
    const latency = panel.slider({
        id: 'lat',
        label: 'Network latency',
        min: 0,
        max: 1000,
        step: 5,
        value: 165,
        unit: ' ms',
    })
    ctx.params.register({ kind: 'bool', id: 'settle', value: true })

    const [startX, startZ] = world.busiestCorner()
    const traveller = new Traveller(ctx, startX, startZ, -0.6)
    const walk = traveller.walk
    gfx.cameras.cull.far = 140
    gfx.cameras.cull.updateProjectionMatrix()
    gfx.view.fogNearM = FOG_NEAR_M
    gfx.view.fogFarM = FOG_FAR_M

    /**
     * Replace every district's material. With warm-up, the new ones are compiled first and
     * only then put to use. Without it they are simply made, and the next frame that draws
     * one pays for its pipeline on the spot.
     */
    let generation = 0
    const rebuild = async (warmUp: boolean): Promise<void> => {
        const mine = ++generation
        const old = materials
        if (warmUp) {
            const fresh = GRADES.map((_, district) => make(district))
            await meshes.warm(fresh, gfx.scene, gfx.cameras.cull)
            if (mine !== generation) {
                for (const material of fresh) {
                    material.dispose()
                }
                return
            }
            materials = fresh
        } else {
            materials = []
        }
        meshes.rematerial()
        for (const material of old) {
            material?.dispose()
        }
    }
    if (warm.value) {
        await rebuild(true)
    }
    warm.onChange((on) => void rebuild(on))

    // ----- Instruments -----
    const log = new HitchLog()
    const seismo = ctx.widgets.seismograph({
        budgetMs: 1000 / 60,
        parts: [
            { label: 'decode', color: COLOR.decode },
            { label: 'upload', color: COLOR.upload },
            { label: 'compile', color: COLOR.compile },
        ],
    })
    let selected = 0
    let following = true
    let inspected = false
    const step = (delta: number): void => {
        if (log.count === 0) {
            return
        }
        const next = selected === 0 ? log.total : selected + delta
        selected = Math.min(log.total, Math.max(log.firstNumber, next))
        following = false
        inspected = true
    }
    const card = ctx.widgets.barCard({
        onStep: step,
        onClose() {
            selected = 0
            following = false
        },
    })
    const bars = [
        { label: 'decode', color: COLOR.decode, value: 0 },
        { label: 'upload', color: COLOR.upload, value: 0 },
        { label: 'compile', color: COLOR.compile, value: 0 },
        { label: 'everything else', color: '#3a4660', value: 0 },
    ]
    panel.button('Clear flags', () => {
        log.clear()
        selected = 0
        following = true
    })

    const hitchesHud = hud.headline('hitches')
    const worstHud = hud.counter('worstMs', 'worst', 'ms')
    const budgetHud = hud.counter('budgetMs', 'allowed', 'ms')
    const decodeHud = hud.counter('workerDecodeMs', 'worker decode', 'ms')
    const uploadHud = hud.counter('uploadMs', 'upload', 'ms')
    const liveHud = hud.counter('live', 'chunks in memory')
    budgetHud.set(STREAM_BUDGET_MS)

    ctx.lesson.setSteps(
        createLesson({
            workerDecode: () => worker.value,
            slicedUpload: () => sliced.value,
            warmUp: () => warm.value,
            inspected: () => inspected,
        }),
    )

    // The frame being measured. Its render call happens after `frame` returns, so its books
    // are closed at the start of the next one.
    const cost: FrameCost = { frameMs: 0, decodeMs: 0, uploadMs: 0, compileMs: 0 }
    const stacked = new Float32Array(3)
    let firstUses = 0
    let typicalRenderMs = -1
    let measuredX = walk.x
    let measuredZ = walk.z
    let pendingS = 0
    let frames = 0
    let settledFrames = 0
    let shownSelected = -1

    const closeFrame = (): void => {
        const { frameMs, renderMs } = gfx.lastFrame
        cost.frameMs = frameMs
        cost.compileMs =
            ctx.mode === 'shot' ? firstUses * SHOT_COMPILE_MS : compileShareMs(renderMs, typicalRenderMs, firstUses)
        if (firstUses === 0) {
            typicalRenderMs = typicalRenderMs < 0 ? renderMs : typicalRenderMs * 0.9 + renderMs * 0.1
        }
        const number = log.record(cost, measuredX, measuredZ)
        stacked[0] = cost.decodeMs
        stacked[1] = cost.uploadMs
        stacked[2] = cost.compileMs
        seismo.push(frameMs, stacked, number > 0)
        if (number > 0 && following) {
            selected = number
        }
    }

    return {
        update(dtS) {
            traveller.step(dtS, speed.value)
            network.advance(dtS)
            pendingS += dtS
        },

        frame() {
            if (frames > 0) {
                closeFrame()
            }
            frames += 1

            // ----- The three protections, each behind its switch -----
            world.decodeOnMainThread = !worker.value
            policy.uploadBudgetMs = sliced.value ? budget.value : Infinity
            network.latencyMs = latency.value

            traveller.frame(true)
            gfx.cameras.update()
            world.follow(walk.x, walk.z)

            // ----- Stream, and note what it cost this frame -----
            world.mainThread.frameMs = 0
            streamer.tick(pendingS, walk.x, walk.z, traveller.dirX, traveller.dirZ, traveller.speedMPerS)
            pendingS = 0
            cost.decodeMs = world.mainThread.frameMs
            cost.uploadMs = streamer.lastUploadMs
            world.cull(walk.x, walk.z, traveller.faceX, traveller.faceZ, FOG_FAR_M, false)
            // Counted after culling: a material is only compiled once something drawn uses it.
            firstUses = meshes.takeFirstUses()
            // Where it happened: the chunk whose arrival cost this frame, which is usually ahead
            // of you. Uploads and first draws belong to the last chunk uploaded; a decode to the
            // chunk decoded.
            if (cost.uploadMs > 0 || firstUses > 0) {
                measuredX = meshes.lastUploadX
                measuredZ = meshes.lastUploadZ
            } else if (cost.decodeMs > 0) {
                measuredX = (world.mainThread.lastCx + 0.5) * policy.chunkSizeM
                measuredZ = (world.mainThread.lastCz + 0.5) * policy.chunkSizeM
            } else {
                measuredX = walk.x
                measuredZ = walk.z
            }

            // ----- Flags: one where each hitch happened; tap one to open it -----
            const { intents } = ctx
            const width = gfx.renderer.domElement.clientWidth
            const height = gfx.renderer.domElement.clientHeight
            let tapped = 0
            let tappedAtPx = TAP_REACH_PX
            for (let number = log.firstNumber; number <= log.total; number++) {
                const at = log.indexOf(number)
                const x = log.x[at] ?? 0
                const z = log.z[at] ?? 0
                const chosen = number === selected
                const hex = chosen ? PALETTE.falsePositive.hex : PALETTE.chunkFailed.hex
                gfx.debug.line(x, 0, z, x, FLAG_HEIGHT_M, z, hex)
                gfx.debug.line(x, FLAG_HEIGHT_M, z, x + 2.4, FLAG_HEIGHT_M - 0.8, z, hex)
                gfx.debug.line(x + 2.4, FLAG_HEIGHT_M - 0.8, z, x, FLAG_HEIGHT_M - 1.6, z, hex)
                if (chosen) {
                    gfx.debug.label(`#${number}`, x, FLAG_HEIGHT_M + 0.6, z, hex)
                }
                if (intents.tapCount === 0) {
                    continue
                }
                projected.set(x, FLAG_HEIGHT_M - 0.8, z).project(gfx.cameras.cull)
                if (projected.z >= 1) {
                    continue
                }
                const px = (projected.x * 0.5 + 0.5) * width
                const py = (0.5 - projected.y * 0.5) * height
                const away = Math.hypot(px - intents.tapX, py - intents.tapY)
                if (away < tappedAtPx) {
                    tappedAtPx = away
                    tapped = number
                }
            }
            if (tapped > 0) {
                selected = tapped
                following = false
                inspected = true
            }

            // ----- The replay card: the selected frame as a stacked bar -----
            const at = log.indexOf(selected)
            if (at === -1) {
                if (shownSelected !== 0) {
                    card.hide()
                }
                shownSelected = 0
            } else if (shownSelected !== selected) {
                shownSelected = selected
                const flagged: FrameCost = {
                    frameMs: log.frameMs[at] ?? 0,
                    decodeMs: log.decodeMs[at] ?? 0,
                    uploadMs: log.uploadMs[at] ?? 0,
                    compileMs: log.compileMs[at] ?? 0,
                }
                const [decode, upload, compile, other] = bars
                if (decode !== undefined) {
                    decode.value = flagged.decodeMs
                }
                if (upload !== undefined) {
                    upload.value = flagged.uploadMs
                }
                if (compile !== undefined) {
                    compile.value = flagged.compileMs
                }
                if (other !== undefined) {
                    other.value = otherMs(flagged)
                }
                card.show(
                    `Flag ${selected}: ${streamMs(flagged).toFixed(1)} ms of streaming ` +
                        `in a ${flagged.frameMs.toFixed(0)} ms frame`,
                    `${selected - log.firstNumber + 1} of ${log.count}`,
                    bars,
                )
            }

            hitchesHud.set(log.total)
            worstHud.set(log.worstStreamMs)
            decodeHud.set(pool.stats.lastDecodeMs)
            uploadHud.set(cost.uploadMs)
            liveHud.set(streamer.liveCount)

            const busy =
                streamer.queueLength + streamer.fetchingCount + streamer.decodingCount + streamer.uploadingCount
            settledFrames = busy === 0 && streamer.liveCount > 0 ? settledFrames + 1 : 0
        },

        shotReady() {
            return !ctx.params.bool('settle') || settledFrames >= 2
        },

        dispose() {
            generation += 1
            world.dispose()
            for (const material of materials) {
                material?.dispose()
            }
        },
    }
}

export const exhibit = defineExhibit({
    meta: catalogueEntry('13-hitch-hunter'),
    shots: {
        // All three protections on: the world loads and no frame is flagged.
        calm: { query: 'lat=0', frames: 12 },
        // One switch each. The world still loads; the flags say what it cost.
        decode: { query: 'lat=0&work=0', frames: 12 },
        upload: { query: 'lat=0&slice=0', frames: 12 },
        compile: { query: 'lat=0&warm=0', frames: 12 },
    },
    clip: {
        query: 'lat=0&lens=off',
        beats: [{ atS: 3, query: 'work=0', label: 'Decode on the main thread' }],
        seconds: 6,
    },
    mount,
})
