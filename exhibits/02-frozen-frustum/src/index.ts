import { PALETTE, extractPlanes } from '@cutaway/core'
import { OrbitRig, WalkRig } from '@cutaway/gfx'
import { catalogueEntry, defineExhibit } from '@cutaway/kit'
import type { ExhibitContext, ExhibitInstance } from '@cutaway/kit'

import { StreetWalker } from './autopilot.ts'
import { createLesson } from './lesson.ts'
import { buildTownScene } from './scene.ts'
import { cullRange, flagFalsePositives } from './technique.ts'
import { VOLUME_BUDGET, drawFrozenFrustum, drawTestedVolumes } from './xray.ts'

const BUILDING_RUNS = 8

function mount(ctx: ExhibitContext): ExhibitInstance {
    const { gfx, panel, hud } = ctx
    const hero = ctx.mode === 'hero'

    // ----- World -----
    ctx.params.register({
        kind: 'number',
        id: 'n',
        value: hero ? 20_000 : 50_000,
        min: 1000,
        max: 50_000,
        step: 1000,
    })
    const scene = buildTownScene(gfx, ctx.seed, ctx.params.number('n'))
    const { instances, bounds } = scene
    const total = instances.count
    const slots = instances.slots
    const planes = new Float32Array(24)

    // ----- Controls: one reveal, one break-it switch, two sliders and a toggle to play with -----
    const freeze = panel.toggle({ id: 'freeze', label: 'Freeze', value: hero, primary: true })
    const culling = panel.toggle({
        id: 'cull',
        label: 'Culling',
        value: true,
        primary: true,
        breakIt: true,
    })
    panel.section('Frustum')
    const fov = panel.slider({
        id: 'fov',
        label: 'Field of view',
        min: 20,
        max: 100,
        step: 1,
        value: 60,
        unit: '°',
    })
    const far = panel.slider({
        id: 'far',
        label: 'Far plane',
        min: 10,
        max: 150,
        step: 5,
        value: hero ? 45 : 60,
        unit: ' m',
    })
    const volumeKind = panel.choice({
        id: 'bounds',
        label: 'Test each object as a',
        value: 'sphere',
        options: [
            { value: 'sphere', label: 'sphere' },
            { value: 'box', label: 'box' },
        ],
    })

    // ----- Cameras -----
    const walk = new WalkRig()
    walk.limitX = scene.halfW
    walk.limitZ = scene.halfD
    const observer = new OrbitRig()
    observer.panEnabled = false
    observer.minDistanceM = 8
    observer.maxDistanceM = 400
    observer.minPitchRad = 0.2
    const walker = new StreetWalker(scene.town.layout, ctx.rng.fork('walker'))
    let autopilot = true
    let observerPlaced = false
    ctx.bindPose(
        'cam',
        4,
        () => walk.getPose(),
        (pose) => {
            walk.setPose(pose)
            autopilot = false
        },
    )
    ctx.bindPose(
        'obs',
        6,
        () => observer.getPose(),
        (pose) => {
            observer.setPose(pose)
            observerPlaced = true
        },
    )
    ctx.useStick()
    gfx.view.insetCaption = 'what the frozen camera draws'

    /** Put the observer above and behind the frozen camera, looking at its wedge. */
    const placeObserver = (): void => {
        const reach = far.value * 0.45
        observer.target.set(walk.x - Math.sin(walk.yawRad) * reach, 0, walk.z - Math.cos(walk.yawRad) * reach)
        observer.yawRad = walk.yawRad + 0.55
        observer.pitchRad = 0.7
        // A portrait screen sees a narrower slice, so the observer stands further back.
        observer.distanceM = Math.max(26, far.value * 1.55) / Math.min(1, gfx.aspect) ** 0.6
    }

    // ----- HUD -----
    const drawnHud = hud.headline('drawn')
    const testedHud = hud.counter('tested', 'tests / frame')
    const flaggedHud = hud.counter('falsePositives', 'false positives')
    const cullMsHud = hud.counter('cullMs', 'cull', 'ms')
    let cullMsSmoothed = 0

    // ----- Lesson -----
    let yawAtFreeze = 0
    ctx.lesson.setSteps(
        createLesson({
            frozen: () => freeze.value,
            turnedRad: () => Math.abs(walk.yawRad - yawAtFreeze),
            culling: () => culling.value,
        }),
    )

    let wasFrozen = false
    let wasCulling = true
    const runFirst = new Uint32Array(instances.runs.length)
    const runKept = new Uint32Array(instances.runs.length)

    return {
        update(dtS) {
            if (hero) {
                // The front page plays the reveal by itself: the frozen camera sweeps like a lighthouse.
                walk.x = walker.x
                walk.z = walker.z
                walk.yawRad += 0.2 * dtS
                return
            }
            if (!autopilot) {
                return
            }
            walker.step(dtS)
            walk.x = walker.x
            walk.z = walker.z
            // A slow glance from side to side keeps the hook alive without input.
            walk.yawRad = walker.yawRad + Math.sin(ctx.clock.timeS * 0.45) * 0.3
        },

        frame(dtS) {
            const { intents } = ctx
            const frozen = freeze.value
            const steering =
                intents.moveX !== 0 || intents.moveY !== 0 || intents.lookDxPx !== 0 || intents.panDxPx !== 0
            if (steering && !hero) {
                autopilot = false
            }

            // Freeze detaches the cameras. The stick always steers the culling camera; a drag
            // looks around from whichever camera you are currently seeing through.
            if (frozen && !wasFrozen) {
                if (!observerPlaced) {
                    placeObserver()
                }
                observerPlaced = false
                observer.glideFrom(gfx.cameras.cull)
                if (ctx.mode === 'shot') {
                    observer.settle()
                }
                yawAtFreeze = walk.yawRad
            }
            wasFrozen = frozen
            gfx.cameras.frozen = frozen
            if (frozen) {
                // The second finger (or right-drag) turns the frozen camera: the lighthouse beam.
                walk.update(intents.moveX + intents.panDxPx * -0.04, intents.moveY, 0, 0, dtS)
                observer.autoRotateRadPerS = hero ? 0.04 : 0
                observer.update(intents, dtS)
            } else if (!autopilot) {
                walk.update(intents.moveX, intents.moveY, intents.lookDxPx, intents.lookDyPx, dtS)
            }

            const cull = gfx.cameras.cull
            if (cull.fov !== fov.value || cull.far !== far.value) {
                cull.fov = fov.value
                cull.far = far.value
                cull.updateProjectionMatrix()
            }
            // Fog ends just inside the far plane, so objects fade out instead of popping.
            gfx.view.fogNearM = far.value * 0.5
            gfx.view.fogFarM = far.value * 0.97
            gfx.view.observerFogNearM = observer.distanceM * 1.8
            gfx.view.observerFogFarM = observer.distanceM * 5
            walk.apply(cull)
            if (frozen) {
                observer.apply(gfx.cameras.observer)
            }
            gfx.cameras.update()

            // ----- The technique -----
            const useBoxes = volumeKind.value === 'box'
            let drawn = total
            let flagged = 0
            if (culling.value) {
                // performance.now() here only feeds the HUD. Nothing is scheduled from it.
                const startMs = performance.now()
                extractPlanes(gfx.cameras.cullViewProjection.elements, gfx.clipZeroToOne, planes)
                let keepAt = 0
                let rejectEnd = total
                for (let r = 0; r < instances.runs.length; r++) {
                    const run = instances.runs[r]
                    if (run === undefined) {
                        continue
                    }
                    const end = run.start + run.count
                    const kept = cullRange(planes, bounds, useBoxes, run.start, end, slots, keepAt, rejectEnd)
                    instances.setDrawn(r, keepAt, kept)
                    runFirst[r] = keepAt
                    runKept[r] = kept
                    keepAt += kept
                    rejectEnd -= run.count - kept
                }
                if (!useBoxes) {
                    flagged = flagFalsePositives(planes, bounds, slots, 0, keepAt)
                }
                drawn = keepAt
                instances.setGhosts(frozen ? total - drawn : 0)
                instances.commit()
                cullMsSmoothed = cullMsSmoothed * 0.9 + (performance.now() - startMs) * 0.1
            } else if (wasCulling) {
                // Break it: every object, every frame. Written once; nothing to recompute.
                for (let i = 0; i < total; i++) {
                    slots[i] = i
                }
                instances.runs.forEach((run, r) => instances.setDrawn(r, run.start, run.count))
                instances.setGhosts(0)
                instances.commit()
                cullMsSmoothed = 0
            }
            wasCulling = culling.value

            drawnHud.set(drawn, total)
            testedHud.set(culling.value ? total : 0)
            flaggedHud.set(flagged)
            cullMsHud.set(cullMsSmoothed)

            // ----- X-ray -----
            scene.volume.object.visible = frozen
            if (frozen) {
                drawFrozenFrustum(gfx, scene)
            }
            if (ctx.lens.mode.value !== 'off' && culling.value && !frozen) {
                let budget = VOLUME_BUDGET
                for (let r = 0; r < BUILDING_RUNS && budget > 0; r++) {
                    budget -= drawTestedVolumes(
                        gfx.debugLens,
                        bounds,
                        slots,
                        runFirst[r] ?? 0,
                        runKept[r] ?? 0,
                        cull,
                        useBoxes,
                        budget,
                    )
                }
            }
            if (frozen && !culling.value) {
                gfx.debugObserver.label(
                    'culling is off: everything is submitted',
                    cull.position.x,
                    6,
                    cull.position.z,
                    PALETTE.rejectedFrustum.hex,
                )
            }
        },

        dispose() {
            scene.dispose()
        },
    }
}

export const exhibit = defineExhibit({
    meta: catalogueEntry('02-frozen-frustum'),
    shots: {
        hook: { query: '', frames: 12 },
        frozen: { query: 'freeze=1', frames: 12 },
        broken: { query: 'cull=0', frames: 6 },
        lens: { query: 'lens=circle&lensr=200&lx=0.5&ly=0.55', frames: 12 },
        box: { query: 'bounds=box', frames: 12 },
    },
    clip: {
        query: 'freeze=0&lens=off',
        beats: [
            { atS: 2.5, query: 'freeze=1', label: 'Freeze, fly out' },
            { atS: 5, query: 'cull=0', label: 'Culling off' },
        ],
        seconds: 7,
    },
    mount,
})
