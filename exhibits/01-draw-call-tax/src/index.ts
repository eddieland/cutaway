import { OrbitRig } from '@cutaway/gfx'
import { catalogueEntry, defineExhibit } from '@cutaway/kit'
import type { ExhibitContext, ExhibitInstance } from '@cutaway/kit'

import { createLesson } from './lesson.ts'
import { buildParkScene } from './scene.ts'
import { PARK_TOTAL, PER_DRAW_STEPS, TaxPlot, fitTax, parkDraws } from './technique.ts'
import type { Tax } from './technique.ts'
import { drawTaxPlot } from './xray.ts'

const LAST_STEP = PER_DRAW_STEPS.length - 1
/** The most draw calls the slider can ask for: the right-hand end of the plot. */
const MOST_DRAWS = parkDraws(PER_DRAW_STEPS[LAST_STEP] ?? 1)
/** How long the sweep rests on each slider position, in frames: long enough for its average to settle a little. */
const SWEEP_FRAMES = 5

function mount(ctx: ExhibitContext): ExhibitInstance {
    const { gfx, panel, hud } = ctx
    const scene = buildParkScene(gfx, ctx.seed)
    const { instances } = scene

    // ----- Controls: the break-it switch, the slider that is the reveal, and a hand to move it -----
    const instancing = panel.toggle({ id: 'batch', label: 'Instancing', value: true, primary: true, breakIt: true })
    const step = panel.slider({
        id: 'per',
        label: 'Objects per draw call',
        min: 0,
        max: LAST_STEP,
        step: 1,
        value: 0,
        format: (at) => (PER_DRAW_STEPS[at] ?? 1).toLocaleString('en-US'),
    })
    // A capture sweeps the slider by itself, so the plot has more than one point in it.
    ctx.params.register({ kind: 'bool', id: 'sweep', value: false })
    let sweepAt = ctx.params.bool('sweep') ? 0 : -1
    panel.button(
        'Sweep',
        () => {
            sweepAt = 0
        },
        { primary: true },
    )

    // ----- Camera -----
    const narrow = Math.max(1, 1.2 / gfx.aspect)
    const orbit = new OrbitRig()
    orbit.target.set(0, 12, 0)
    orbit.distanceM = 92 * narrow ** 0.6
    orbit.pitchRad = 0.24
    orbit.minDistanceM = 20
    orbit.maxDistanceM = 400
    orbit.minPitchRad = 0.08
    orbit.panEnabled = false
    orbit.autoRotateRadPerS = ctx.mode === 'shot' ? 0 : 0.05
    ctx.bindPose(
        'cam',
        6,
        () => orbit.getPose(),
        (pose) => orbit.setPose(pose),
    )
    const cull = gfx.cameras.cull
    cull.fov = 42
    cull.near = 0.5
    cull.far = 900
    cull.updateProjectionMatrix()
    gfx.view.fogNearM = 300
    gfx.view.fogFarM = 700

    // ----- HUD -----
    const drawsHud = hud.headline('draw calls')
    const objectsHud = hud.counter('objects', 'objects drawn')
    const perDrawHud = hud.counter('perDraw', 'objects per draw call')
    const renderMsHud = hud.counter('renderMs', 'in the renderer', 'ms')
    const taxHud = hud.counter('taxUs', 'per draw call, µs')
    const pointsHud = hud.counter('points', 'points on the plot')

    const plot = new TaxPlot()
    const tax: Tax = { msPerDraw: 0, baseMs: 0 }
    ctx.lesson.setSteps(createLesson({ points: () => plot.count, instancing: () => instancing.value }))

    let frames = 0
    /** Draw calls of the frame whose cost `gfx.lastFrame` now reports. */
    let measuredDraws = 0
    let renderMsSmoothed = 0

    return {
        update(dtS) {
            orbit.yawRad += orbit.autoRotateRadPerS * dtS
        },

        frame(dtS) {
            frames += 1
            const spin = orbit.autoRotateRadPerS
            orbit.autoRotateRadPerS = 0
            orbit.update(ctx.intents, dtS)
            orbit.autoRotateRadPerS = spin
            orbit.apply(cull)
            gfx.cameras.update()

            // The sweep: walk the slider from one end to the other, a few frames at each stop.
            if (sweepAt >= 0) {
                step.value = Math.min(LAST_STEP, Math.floor(sweepAt / SWEEP_FRAMES))
                sweepAt = sweepAt >= (LAST_STEP + 1) * SWEEP_FRAMES ? -1 : sweepAt + 1
            }

            // ----- Measure: the frame just finished is a point on the plot -----
            // `lastFrame` is a measurement, for the plot only. Nothing is scheduled from it.
            if (frames > 2 && measuredDraws > 0) {
                plot.add(measuredDraws, gfx.lastFrame.renderMs)
                renderMsSmoothed = renderMsSmoothed * 0.9 + gfx.lastFrame.renderMs * 0.1
            }
            const fitted = fitTax(plot, tax)

            // ----- The technique: the same objects, cut into as many draw calls as the slider says -----
            // Break it: the far end of the slider, whatever the slider says.
            const perDraw = PER_DRAW_STEPS[instancing.value ? step.value : LAST_STEP] ?? PARK_TOTAL
            const draws = instances.setPerDraw(perDraw)
            measuredDraws = draws

            // ----- X-ray: the plot stands in the world -----
            drawTaxPlot(gfx.debug, gfx.cameras.view, plot, fitted ? tax : null, MOST_DRAWS, draws)

            drawsHud.set(draws)
            objectsHud.set(PARK_TOTAL)
            perDrawHud.set(perDraw)
            renderMsHud.set(renderMsSmoothed)
            taxHud.set(fitted ? tax.msPerDraw * 1000 : 0)
            pointsHud.set(plot.count)
        },

        // A sweep has to finish, and the HUD's text is refreshed every tenth frame.
        shotReady: () => sweepAt < 0 && frames >= 12 && frames % 10 === 2,

        dispose() {
            scene.dispose()
        },
    }
}

export const exhibit = defineExhibit({
    meta: catalogueEntry('01-draw-call-tax'),
    shots: {
        // The hook: 20,000 objects in three draw calls.
        hook: { query: '', frames: 12 },
        // Part-way along the slider: 500 objects per call.
        some: { query: 'per=5', frames: 12 },
        // Break it: instancing off. The cap: 2,000 draw calls for the same picture.
        broken: { query: 'batch=0', frames: 12 },
        // The reveal: the slider swept from end to end, and the plot it leaves.
        plot: { query: 'sweep=1', frames: 12 },
    },
    clip: {
        query: 'lens=off',
        beats: [{ atS: 3, query: 'batch=0', label: 'Instancing off' }],
        seconds: 6,
    },
    mount,
})
