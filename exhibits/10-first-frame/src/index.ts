import { OrbitRig } from '@cutaway/gfx'
import { catalogueEntry, defineExhibit } from '@cutaway/kit'
import type { ExhibitContext, ExhibitInstance } from '@cutaway/kit'

import { createLesson } from './lesson.ts'
import { buildFirstFrameScene } from './scene.ts'
import { recordLoad, unlockedBy } from './simulate.ts'
import type { LoadRecord } from './simulate.ts'
import { bundledManifest, pictureFor, stageOf, stagedManifest } from './technique.ts'
import type { LoadSizes, Picture } from './technique.ts'
import { DOCK, LoadingDock } from './xray.ts'

/**
 * What this site sends before its first frame, gzipped as a host serves it: the HTML, the
 * stylesheet, the app's script and three. Measured from `npm run build` on 2026-11-30; see
 * the exhibit's NOTES.md. It is a constant because a page cannot weigh its own script.
 */
const PAGE_BYTES = 246_000
/** The decode worker's script, which bakes the occlusion that the light stage shows. Same build. */
const LIGHT_BYTES = 2200
/** How long a finished replay rests before it starts again. */
const REST_S = 3

async function mount(ctx: ExhibitContext): Promise<ExhibitInstance> {
    const { gfx, panel, hud } = ctx
    const scene = await buildFirstFrameScene(ctx)
    const sizes: LoadSizes = {
        pageBytes: PAGE_BYTES,
        layoutBytes: scene.layoutBytes,
        shapesBytes: gfx.artKit.bin.byteLength,
        colourBytes: gfx.artKit.textureBytes,
        lightBytes: LIGHT_BYTES,
    }
    // The dock stands in front of the town: its time axis as wide as the town and a little more.
    const dockX = scene.centreX - DOCK.lengthM / 2
    const dockZ = scene.centreZ + scene.halfM + 10
    const dock = new LoadingDock(gfx.stage, dockX, dockZ)
    gfx.scene.add(dock.object)

    // ----- Controls -----
    const atDock = panel.toggle({ id: 'obs', label: 'Dock', value: false, primary: true })
    const staged = panel.toggle({ id: 'staged', label: 'Staged', value: true, primary: true, breakIt: true })
    let clockS = 0
    panel.button(
        'Replay',
        () => {
            clockS = 0
        },
        { primary: true },
    )
    panel.section('Network (simulated)')
    const network = panel.choice({
        id: 'net',
        label: 'Replay at',
        value: '3g',
        options: [
            { value: '4g', label: '4G' },
            { value: '3g', label: '3G' },
            { value: 'slow3g', label: 'slow 3G' },
        ],
    })
    const parallel = panel.slider({ id: 'par', label: 'Requests at once', min: 1, max: 4, step: 1, value: 1 })
    // A capture stops the replay's clock at this many seconds. Negative: let it run.
    ctx.params.register({ kind: 'number', id: 't', value: -1, min: -1, max: 240, step: 0.01 })
    const heldAtS = ctx.params.number('t')

    // ----- The loads: both plans, run to the end on the simulated network, and written down -----
    let split: LoadRecord = await recordLoad(stagedManifest(sizes), parallel.value, network.value, ctx.seed)
    let whole: LoadRecord = await recordLoad(bundledManifest(sizes), 1, network.value, ctx.seed)
    let revision = 0
    const rerun = async (): Promise<void> => {
        const mine = ++revision
        const [nextSplit, nextWhole] = await Promise.all([
            recordLoad(stagedManifest(sizes), parallel.value, network.value, ctx.seed),
            recordLoad(bundledManifest(sizes), 1, network.value, ctx.seed),
        ])
        // A newer change overtook this one while it was being worked out.
        if (mine !== revision || ctx.signal.aborted) {
            return
        }
        split = nextSplit
        whole = nextWhole
        clockS = 0
    }
    network.onChange(() => void rerun())
    parallel.onChange(() => void rerun())
    staged.onChange(() => {
        clockS = 0
    })

    // ----- Cameras: the town, and the dock with the town as an inset -----
    const narrow = Math.max(1, 1.25 / gfx.aspect)
    const orbit = new OrbitRig()
    // A tall screen needs to stand further back, and look between the town and the dock, to see both.
    orbit.target.set(scene.centreX, 0, scene.centreZ + (gfx.aspect < 1 ? 26 : 14))
    orbit.distanceM = 70 * narrow ** 0.75
    orbit.pitchRad = 0.6
    // A tall screen looks along the dock, a wide one across it.
    orbit.yawRad = gfx.aspect < 1 ? 1.05 : 0.35
    orbit.minDistanceM = 20
    orbit.maxDistanceM = 260
    orbit.minPitchRad = 0.12
    orbit.panEnabled = false
    orbit.autoRotateRadPerS = ctx.mode === 'shot' ? 0 : 0.02
    ctx.bindPose(
        'cam',
        6,
        () => orbit.getPose(),
        (pose) => orbit.setPose(pose),
    )
    const observer = new OrbitRig()
    observer.target.set(scene.centreX, 0, dockZ + ((DOCK.lanes - 1) * DOCK.laneM) / 2)
    observer.distanceM = 66 * narrow ** 0.5
    observer.pitchRad = 0.8
    observer.yawRad = gfx.aspect < 1 ? 1.25 : 0.1
    observer.minDistanceM = 15
    observer.maxDistanceM = 200
    observer.minPitchRad = 0.2
    observer.panEnabled = false
    ctx.bindPose(
        'over',
        6,
        () => observer.getPose(),
        (pose) => observer.setPose(pose),
    )
    const cull = gfx.cameras.cull
    cull.fov = 42
    cull.near = 0.5
    cull.far = 900
    cull.updateProjectionMatrix()
    gfx.view.fogNearM = 260
    gfx.view.fogFarM = 520
    gfx.view.observerFogNearM = 260
    gfx.view.observerFogFarM = 520
    gfx.view.insetCaption = 'the page'

    // ----- HUD: the two first-frame times, side by side, whichever plan is playing -----
    const firstHud = hud.headline('ms to first frame')
    const splitFirstHud = hud.counter('stagedFirstMs', 'staged: first frame, ms')
    const wholeFirstHud = hud.counter('bundleFirstMs', 'one bundle: first frame, ms')
    const splitDoneHud = hud.counter('stagedDoneMs', 'staged: complete, ms')
    const wholeDoneHud = hud.counter('bundleDoneMs', 'one bundle: complete, ms')
    const clockHud = hud.counter('clockMs', 'replay clock, ms')
    const stageHud = hud.counter('stage', 'improvements on screen')
    const arrivedHud = hud.counter('arrivedKb', 'kB arrived')
    const filesHud = hud.list('arrivals', 5)

    ctx.lesson.setSteps(createLesson({ atDock: () => atDock.value, staged: () => staged.value }))

    const picture: Picture = { ground: false, blocks: false, shapes: false, colour: false, light: false }
    let wasAtDock = false
    let frames = 0

    return {
        update(dtS) {
            // The replay runs on the simulation clock: pause it, or step it a frame at a time.
            const record = staged.value ? split : whole
            clockS = heldAtS >= 0 ? heldAtS : clockS + dtS
            if (heldAtS < 0 && clockS > record.completeS + REST_S) {
                clockS = 0
            }
            orbit.yawRad += orbit.autoRotateRadPerS * dtS
        },

        frame(dtS) {
            frames += 1
            const record = staged.value ? split : whole
            const watching = atDock.value

            // ----- Cameras -----
            const spin = orbit.autoRotateRadPerS
            orbit.autoRotateRadPerS = 0
            if (watching && !wasAtDock) {
                observer.glideFrom(cull)
                if (ctx.mode !== 'exhibit') {
                    observer.settle()
                }
            }
            wasAtDock = watching
            gfx.cameras.frozen = watching
            if (watching) {
                observer.update(ctx.intents, dtS)
                observer.apply(gfx.cameras.observer)
            } else {
                orbit.update(ctx.intents, dtS)
            }
            orbit.autoRotateRadPerS = spin
            orbit.apply(cull)
            gfx.cameras.update()

            // ----- The technique: what has arrived decides what is drawn -----
            pictureFor((unlock) => unlockedBy(record, unlock, clockS), picture)
            scene.show(picture, dtS, ctx.mode === 'shot')

            // ----- X-ray: the loading dock -----
            dock.update(record, clockS, gfx.debug)

            // ----- HUD -----
            let arrivedBytes = 0
            record.files.forEach((file, i) => {
                const at = record.arrivedAtS[i] ?? -1
                arrivedBytes += at >= 0 && at <= clockS ? file.bytes : 0
            })
            firstHud.set(Math.round(record.firstFrameS * 1000))
            splitFirstHud.set(Math.round(split.firstFrameS * 1000))
            wholeFirstHud.set(Math.round(whole.firstFrameS * 1000))
            splitDoneHud.set(Math.round(split.completeS * 1000))
            wholeDoneHud.set(Math.round(whole.completeS * 1000))
            clockHud.set(Math.round(Math.min(clockS, record.completeS) * 1000))
            stageHud.set(stageOf(picture))
            arrivedHud.set(Math.round(arrivedBytes / 1000))
            if (frames % 10 === 1) {
                record.files.forEach((file, i) => {
                    const at = record.arrivedAtS[i] ?? -1
                    const landed = at >= 0 && at <= clockS
                    const when = landed ? `${at.toFixed(2)} s` : (record.startedAtS[i] ?? -1) <= clockS ? '...' : ''
                    filesHud.set(i, `${file.label.padEnd(15)}${when.padStart(8)}`, landed ? '#3ddc84' : '#8a93a6')
                })
                filesHud.setCount(record.files.length)
            }
        },

        // The HUD's text is refreshed every tenth frame; a capture waits for it.
        shotReady: () => frames >= 12,

        dispose() {
            revision += 1
            gfx.scene.remove(dock.object)
            dock.dispose()
            scene.dispose()
        },
    }
}

export const exhibit = defineExhibit({
    meta: catalogueEntry('10-first-frame'),
    shots: {
        // The hook, part-way: on 3G at three seconds the town is grey blocks and the models are still coming.
        hook: { query: 't=3', frames: 12 },
        // A little later: shapes, not yet coloured.
        shapes: { query: 't=6.4', frames: 12 },
        // Everything here.
        done: { query: 't=9', frames: 12 },
        // The reveal: the loading dock, with the page in the inset.
        dock: { query: 'obs=1&t=6.4', frames: 12 },
        // Break it: one big bundle. At three seconds, where the staged load shows a town of blocks, nothing.
        broken: { query: 'staged=0&t=3', frames: 12 },
        brokenDock: { query: 'staged=0&obs=1&t=3', frames: 12 },
        // 4G, with three requests side by side.
        fast: { query: 'net=4g&par=3&t=0.7', frames: 12 },
    },
    clip: {
        query: 'lens=off',
        beats: [{ atS: 3.5, query: 'obs=1', label: 'The loading dock' }],
        seconds: 7,
    },
    mount,
})
