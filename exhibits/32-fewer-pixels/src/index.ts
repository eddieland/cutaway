import { RingBuffer } from '@cutaway/core'
import { OrbitRig } from '@cutaway/gfx'
import { catalogueEntry, defineExhibit } from '@cutaway/kit'
import type { ExhibitContext, ExhibitInstance } from '@cutaway/kit'

import { createLesson } from './lesson.ts'
import { buildFogScene } from './scene.ts'
import {
    DEFAULT_FLOOR,
    FLOOR_STEPS,
    HISTORY_FRAMES,
    LoadPilot,
    MAX_LAYERS,
    applySettings,
    overBudgetShare,
    pixelsDrawn,
} from './technique.ts'
import { drawResolutionPlot } from './xray.ts'

/** "Frames over budget" looks at the last two seconds. */
const OVER_WINDOW = 120

function mount(ctx: ExhibitContext): ExhibitInstance {
    const { gfx, panel, hud } = ctx
    const { governor } = gfx.resolution
    ctx.params.register({ kind: 'number', id: 'n', value: 20_000, min: 1000, max: 50_000, step: 1000 })
    const scene = buildFogScene(gfx, ctx.seed, ctx.params.number('n'))
    // The Lens compares resolutions here, so it needs its own side of the screen drawn at native.
    gfx.resolution.compareInLens = true

    // ----- Controls -----
    const governed = panel.toggle({ id: 'gov', label: 'Governor', value: true, primary: true, breakIt: true })
    ctx.params.register({ kind: 'bool', id: 'auto', value: ctx.mode !== 'shot' })
    let auto = ctx.params.bool('auto')
    panel.button(
        'Auto fog',
        () => {
            auto = true
        },
        { primary: true },
    )
    panel.section('Load')
    const fog = panel.slider({ id: 'fog', label: 'Fog', min: 0, max: MAX_LAYERS, step: 1, value: 12, unit: ' layers' })
    panel.section('Governor')
    const floor = panel.choice({
        id: 'floor',
        label: 'Lowest pixel ratio',
        value: String(DEFAULT_FLOOR),
        options: FLOOR_STEPS.map((step) => ({ value: String(step), label: `${step}×` })),
    })
    // A capture has no frame times worth steering by: it names the pixel ratio it wants photographed.
    ctx.params.register({ kind: 'number', id: 'px', value: 0, min: 0, max: 2, step: 0.25 })
    const forcedRatio = ctx.mode === 'shot' ? ctx.params.number('px') : 0

    // ----- Camera: a slow turn around the town, a little above it -----
    const narrow = Math.max(1, 1.2 / gfx.aspect)
    const orbit = new OrbitRig()
    orbit.target.set(0, 4, 0)
    orbit.distanceM = scene.radiusM * 1.25 * narrow ** 0.6
    orbit.pitchRad = 0.42
    orbit.minPitchRad = 0.12
    orbit.minDistanceM = 12
    orbit.maxDistanceM = scene.radiusM * 4
    orbit.panEnabled = false
    orbit.autoRotateRadPerS = ctx.mode === 'shot' ? 0 : 0.04
    ctx.bindPose(
        'cam',
        6,
        () => orbit.getPose(),
        (pose) => orbit.setPose(pose),
    )
    const cull = gfx.cameras.cull
    cull.fov = 50
    cull.near = 0.5
    cull.far = scene.radiusM * 8
    cull.updateProjectionMatrix()
    gfx.view.fogNearM = scene.radiusM * 3
    gfx.view.fogFarM = scene.radiusM * 7

    // ----- HUD -----
    const pixelsHud = hud.headline('pixels drawn')
    const ratioHud = hud.counter('ratio', 'pixel ratio', '×')
    const layersHud = hud.counter('layers', 'layers of fog')
    const changesHud = hud.counter('changes', 'resolution changes')
    const overHud = hud.counter('overBudget', 'frames over budget, %')

    const pilot = new LoadPilot()
    const ratios = new RingBuffer(HISTORY_FRAMES)
    const frameTimes = new RingBuffer(HISTORY_FRAMES)
    const recentFrameMs = (age: number): number => frameTimes.recent(age)
    let lastFog = fog.value
    let lastRatio = governor.ratio
    let changes = 0
    ctx.lesson.setSteps(
        createLesson({
            lensOn: () => ctx.lens.mode.value !== 'off',
            governed: () => governed.value,
            layers: () => fog.value,
        }),
    )

    return {
        update(dtS) {
            // The fog rolls in and out on the simulation clock: pause, and the weather stops.
            if (auto) {
                pilot.step(dtS, governor.ratio, governor.minRatio, governor.maxRatio, governed.value)
            }
        },

        frame(dtS) {
            // ----- The technique: two settings on the governor the kit already runs -----
            applySettings(governor, { governed: governed.value, floorRatio: Number(floor.value) })
            if (ctx.mode === 'shot') {
                // A capture's frame times mean nothing, so it never steers: it photographs the ratio it names.
                governor.enabled = false
                governor.ratio = forcedRatio > 0 ? forcedRatio : governor.maxRatio
            }

            // ----- The load -----
            if (fog.value !== lastFog) {
                // The slider was moved: it owns the fog until Auto is pressed again.
                auto = false
            } else if (auto) {
                fog.value = pilot.layers
            }
            lastFog = fog.value
            scene.setLayers(fog.value)

            // ----- Camera -----
            orbit.update(ctx.intents, dtS)
            orbit.apply(cull)
            gfx.cameras.update()

            // ----- X-ray: the plot stands in the sky over the town -----
            if (governor.ratio !== lastRatio) {
                changes += 1
                lastRatio = governor.ratio
            }
            ratios.push(governor.ratio)
            frameTimes.push(gfx.lastFrame.frameMs)
            drawResolutionPlot(
                gfx.debug,
                cull,
                0,
                // Low in the sky, clear of the frame-time strip at the top of the screen.
                orbit.distanceM * 0.13,
                0,
                orbit.distanceM * Math.min(1, gfx.aspect * 1.1),
                ratios,
                frameTimes,
                governor.minRatio,
                governor.maxRatio,
                governor.budgetMs,
            )

            // ----- HUD -----
            const widthPx = gfx.heightPx * gfx.aspect
            pixelsHud.set(
                pixelsDrawn(widthPx, gfx.heightPx, governor.ratio),
                pixelsDrawn(widthPx, gfx.heightPx, governor.maxRatio),
            )
            ratioHud.set(governor.ratio)
            layersHud.set(fog.value)
            changesHud.set(changes)
            const window = Math.min(OVER_WINDOW, frameTimes.length)
            overHud.set(Math.round(overBudgetShare(recentFrameMs, window, governor.budgetMs) * 100))
        },

        dispose() {
            scene.dispose()
        },
    }
}

export const exhibit = defineExhibit({
    meta: catalogueEntry('32-fewer-pixels'),
    shots: {
        // The town under a dozen layers of fog, at the screen's own resolution.
        hook: { query: 'px=1', frames: 12 },
        // The same frame at half the pixel ratio: a quarter of the pixels, scaled up by the browser.
        scaled: { query: 'px=0.5', frames: 12 },
        // The Lens as a wipe: native on its side of the line, half resolution on the other.
        lens: { query: 'px=0.5&lens=wipe&lx=0.5', frames: 12 },
        // Break it: the governor off and the fog at its thickest. Native resolution, whatever it costs.
        locked: { query: 'gov=0&fog=96', frames: 12 },
    },
    clip: {
        query: 'fog=24&lens=off',
        beats: [{ atS: 3, query: 'lens=wipe&lx=0.5', label: 'Lens: native and scaled' }],
        seconds: 6,
    },
    mount,
})
