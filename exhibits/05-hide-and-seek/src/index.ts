import { Vector2 } from 'three'

import { extractPlanes } from '@cutaway/core'
import { WalkRig } from '@cutaway/gfx'
import { catalogueEntry, defineExhibit } from '@cutaway/kit'
import type { ExhibitContext, ExhibitInstance } from '@cutaway/kit'

import { KINDS, STAT_IN_VIEW, STAT_LATE, STAT_OCCLUDED } from './hide.tsl.ts'
import { createLesson } from './lesson.ts'
import { buildHideScene } from './scene.ts'
import { scatterCity } from './technique.ts'

/** Seconds between the autopilot's glances to the side, and how long into each one it starts to turn. */
const WHIP_PERIOD_S = 4
const WHIP_START_S = 1.2
const WHIP_HOLD_S = 1.4
const NEAR_M = 0.3

function isFloat32(array: ArrayLike<number>): array is Float32Array {
    return array instanceof Float32Array
}

function mount(ctx: ExhibitContext): ExhibitInstance {
    const { gfx, panel, hud } = ctx
    const { renderer } = gfx

    // ----- Controls: two break-it switches, the panel, and two sliders -----
    const occlusion = panel.toggle({ id: 'occ', label: 'Occlusion', value: true, primary: true, breakIt: true })
    const twoPhase = panel.toggle({ id: 'two', label: 'Two-phase', value: true, primary: true, breakIt: true })
    panel.section('Camera')
    const whip = panel.slider({ id: 'whip', label: 'Head turn', min: 60, max: 900, step: 30, value: 420, unit: '°/s' })
    const far = panel.slider({ id: 'far', label: 'Far plane', min: 100, max: 900, step: 50, value: 600, unit: ' m' })
    panel.section('X-ray')
    const showPyramid = panel.toggle({ id: 'pyr', label: 'Depth pyramid panel', value: true })
    // A capture can start the autopilot just as it turns its head, to catch the pop-in.
    ctx.params.register({ kind: 'bool', id: 'whipnow', value: false })

    // ----- World -----
    const scene = buildHideScene(gfx)
    const { buffers } = scene
    const sphereData = buffers.spheres.array
    const transformData = buffers.transforms.array
    if (!isFloat32(sphereData) || !isFloat32(transformData)) {
        throw new Error('E05: unexpected buffer types')
    }
    const layout = scatterCity(ctx.seed, scene.props, sphereData, transformData)
    buffers.spheres.needsUpdate = true
    buffers.transforms.needsUpdate = true

    // ----- Camera: walking down the middle street, glancing sharply to each side in turn -----
    const walk = new WalkRig()
    walk.eyeHeightM = 1.7
    walk.speedMPerS = 6
    walk.limitX = layout.halfM
    walk.limitZ = layout.halfM
    walk.z = layout.halfM * 0.6
    walk.yawRad = 0
    let autopilot = true
    ctx.bindPose(
        'cam',
        4,
        () => walk.getPose(),
        (pose) => {
            walk.setPose(pose)
            autopilot = false
        },
    )
    ctx.useStick()
    let whipClockS = ctx.params.bool('whipnow') ? WHIP_START_S - 0.05 : 0
    let headRad = 0

    // ----- HUD -----
    const drawnHud = hud.headline('drawn, of those in view')
    const inViewHud = hud.counter('inView', 'in view')
    const occludedHud = hud.counter('occluded', 'hidden behind something')
    const lateHud = hud.counter('late', 'drawn a frame late')
    const secondHud = hud.counter('secondPhase', 'drawn by the second phase')
    const trianglesHud = hud.counter('drawnTriangles', 'triangles, indirect')
    const totalHud = hud.counter('objects', 'objects')

    ctx.lesson.setSteps(
        createLesson({
            lensOn: () => ctx.lens.mode.value !== 'off',
            occlusion: () => occlusion.value,
            twoPhase: () => twoPhase.value,
        }),
    )

    // ----- Read-back: counters and draw counts, a frame or two late, one request at a time -----
    let reading = false
    let reads = 0
    const shown = { inView: 0, occluded: 0, late: 0, first: 0, second: 0, triangles: 0 }
    const readBack = async (): Promise<void> => {
        reading = true
        const [stats, args] = await Promise.all([
            renderer.getArrayBufferAsync(buffers.stats),
            renderer.getArrayBufferAsync(buffers.args),
        ])
        if (ctx.signal.aborted) {
            return
        }
        const s = new Uint32Array(stats)
        const a = new Uint32Array(args)
        shown.inView = s[STAT_IN_VIEW] ?? 0
        shown.occluded = s[STAT_OCCLUDED] ?? 0
        shown.late = s[STAT_LATE] ?? 0
        shown.first = 0
        shown.second = 0
        shown.triangles = 0
        for (let region = 0; region < KINDS * 2; region++) {
            const n = a[region * 5 + 1] ?? 0
            if (region < KINDS) {
                shown.first += n
            } else {
                shown.second += n
            }
            shown.triangles += n * (scene.triangles[region % KINDS] ?? 0)
        }
        reads += 1
        reading = false
    }

    const size = new Vector2()
    const planes = new Float32Array(24)

    return {
        update(dtS) {
            if (!autopilot) {
                return
            }
            walk.z -= walk.speedMPerS * dtS
            if (walk.z < -layout.halfM * 0.6) {
                walk.z = layout.halfM * 0.6
            }
            // Ahead, then a sharp turn of the head to one side, held, and back; the other side next time.
            whipClockS += dtS
            const inPeriod = whipClockS % WHIP_PERIOD_S
            const side = Math.floor(whipClockS / WHIP_PERIOD_S) % 2 === 0 ? 1 : -1
            const looking = inPeriod >= WHIP_START_S && inPeriod < WHIP_START_S + WHIP_HOLD_S
            const wantRad = looking ? (side * Math.PI) / 2 : 0
            const stepRad = ((whip.value * Math.PI) / 180) * dtS
            headRad += Math.max(-stepRad, Math.min(stepRad, wantRad - headRad))
            walk.x = 0
            walk.yawRad = headRad
        },

        frame(dtS) {
            const { intents } = ctx
            if (intents.moveX !== 0 || intents.moveY !== 0 || intents.lookDxPx !== 0) {
                autopilot = false
            }
            if (!autopilot) {
                walk.update(intents.moveX, intents.moveY, intents.lookDxPx, intents.lookDyPx, dtS)
            }
            const cull = gfx.cameras.cull
            if (cull.far !== far.value || cull.near !== NEAR_M) {
                cull.near = NEAR_M
                cull.far = far.value
                cull.updateProjectionMatrix()
            }
            gfx.view.fogNearM = far.value * 0.35
            gfx.view.fogFarM = far.value * 0.95
            walk.apply(cull)
            gfx.cameras.update()

            // ----- The technique, pass by pass -----
            renderer.getDrawingBufferSize(size)
            scene.fit(Math.max(1, size.x), Math.max(1, size.y), NEAR_M, far.value)
            const { kernels, pyramid } = scene
            if (kernels === null || pyramid === null) {
                return
            }
            extractPlanes(gfx.cameras.cullViewProjection.elements, gfx.clipZeroToOne, planes)
            buffers.planes.forEach((plane, p) => {
                plane.value.set(
                    planes[p * 4] ?? 0,
                    planes[p * 4 + 1] ?? 0,
                    planes[p * 4 + 2] ?? 0,
                    planes[p * 4 + 3] ?? 0,
                )
            })
            buffers.vpNow.value.copy(gfx.cameras.cullViewProjection)
            const mode = occlusion.value ? (twoPhase.value ? 'two' : 'one') : 'off'
            const first =
                mode === 'two' ? kernels.firstTwoPhase : mode === 'one' ? kernels.firstOnePhase : kernels.firstNoTest
            gfx.passes.begin('first test')
            void renderer.compute([kernels.reset, first])
            gfx.passes.end()

            const previous = renderer.getRenderTarget()
            renderer.setRenderTarget(scene.target)
            // Phase 1: the first list, with the ground, into a cleared target.
            scene.draws.forEach((draw, d) => {
                draw.visible = d < KINDS
            })
            gfx.passes.begin('first draw')
            renderer.render(scene.city, cull)
            gfx.passes.end()
            // The pyramid of what is drawn so far.
            gfx.passes.begin('pyramid')
            void renderer.compute(pyramid.passes)
            gfx.passes.end()
            if (mode === 'two') {
                // Phase 2: test everything against it, and draw what passes and was not drawn yet, over phase 1.
                gfx.passes.begin('second test')
                void renderer.compute(kernels.second)
                gfx.passes.end()
                scene.draws.forEach((draw, d) => {
                    draw.visible = d >= KINDS
                })
                const background = scene.city.background
                const autoClear = renderer.autoClear
                // A colour background clears the target whatever autoClear says; phase 2 must keep phase 1.
                scene.city.background = null
                renderer.autoClear = false
                gfx.passes.begin('second draw')
                renderer.render(scene.city, cull)
                gfx.passes.end()
                renderer.autoClear = autoClear
                scene.city.background = background
            }
            renderer.setRenderTarget(previous)
            // Count what is visible now but was not drawn, and remember what is visible for the next frame.
            gfx.passes.begin('settle')
            void renderer.compute(kernels.settle)
            gfx.passes.end()
            buffers.vpLast.value.copy(buffers.vpNow.value)
            if (!reading) {
                void readBack()
            }

            // ----- HUD -----
            const drawn = shown.first + shown.second
            drawnHud.set(drawn, shown.inView)
            inViewHud.set(shown.inView)
            occludedHud.set(shown.occluded)
            lateHud.set(shown.late)
            secondHud.set(shown.second)
            trianglesHud.set(shown.triangles)
            totalHud.set(layout.total)

            // ----- The panel: in the gap below the HUD, as E04's strip -----
            const widthCss = gfx.heightPx * gfx.aspect
            const heightCss = gfx.heightPx
            const wide = widthCss >= 900 && heightCss > 480
            // Three levels across and two down, each cell the screen's shape.
            const panelW = wide ? 150 : 150
            const panelH = Math.round(((panelW * 2) / 3) * (heightCss / widthCss))
            const left = wide ? 20 : widthCss - panelW - 10
            const top = wide ? 314 : 304
            scene.setPanelVisible(showPyramid.value)
            scene
                .panelRect()
                ?.value.set(
                    (left / widthCss) * 2 - 1,
                    1 - ((top + panelH) / heightCss) * 2,
                    ((left + panelW) / widthCss) * 2 - 1,
                    1 - (top / heightCss) * 2,
                )
        },

        shotReady() {
            // The counters come from a read-back; a capture holds its frame once one has arrived.
            return reads >= 1
        },

        dispose() {
            scene.dispose()
        },
    }
}

export const exhibit = defineExhibit({
    meta: catalogueEntry('05-hide-and-seek'),
    shots: {
        // The hook: in view, and drawn, with both tests on.
        hook: { query: '', frames: 12 },
        // The reveal: the hidden, as orange ghosts, through the walls.
        lens: { query: 'lens=full', frames: 12 },
        // Break it: no occlusion test. Drawn equals in view.
        broken: { query: 'occ=0', frames: 12 },
        // The latency: one phase, caught as the head turns. Things arrive a frame late.
        popin: { query: 'two=0&whipnow=1', frames: 14 },
        // The same moment with two phases: nothing is late.
        fixed: { query: 'whipnow=1', frames: 14 },
    },
    clip: {
        query: 'lens=off',
        beats: [
            { atS: 2.5, query: 'lens=full', label: 'Lens: behind the walls' },
            { atS: 5, query: 'occ=0&lens=off', label: 'Occlusion off' },
        ],
        seconds: 7,
    },
    mount,
})
