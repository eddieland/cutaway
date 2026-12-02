import { PALETTE, cssHex, lodRampHex, pixelsPerRadian } from '@cutaway/core'
import type { LodSettings } from '@cutaway/core'
import { OrbitRig } from '@cutaway/gfx'
import { catalogueEntry, defineExhibit } from '@cutaway/kit'
import type { ExhibitContext, ExhibitInstance } from '@cutaway/kit'

import { createLesson } from './lesson.ts'
import { buildFarScene } from './scene.ts'
import {
    ALLOWED_PX_STEPS,
    DEFAULT_ALLOWED_PX,
    DISTANCE_STEPS,
    FAR_M,
    NEAR_M,
    SWAY,
    applySettings,
    distanceAtStep,
    flightDistanceM,
    stepAtDistance,
    swayFactor,
} from './technique.ts'
import { createLabelCache, drawLevelLabels, drawLevelRings } from './xray.ts'

/** Rows of the "objects at each level" list: levels 0 to 6, then what is too small to draw. */
const LEVEL_ROWS = 7
/** "Switches a second" counts the last this many frames. */
const SWITCH_WINDOW = 30
const FOV_DEG = 50

async function mount(ctx: ExhibitContext): Promise<ExhibitInstance> {
    const { gfx, panel, hud } = ctx
    const hero = ctx.mode === 'hero'

    ctx.params.register({ kind: 'number', id: 'n', value: hero ? 20_000 : 50_000, min: 1000, max: 50_000, step: 1000 })
    const scene = await buildFarScene(ctx, ctx.params.number('n'))
    const { instances, bounds } = scene

    // ----- Controls: the reveal is the Lens every exhibit has; here are the three break-it switches -----
    const lod = panel.toggle({ id: 'lod', label: 'LOD', value: true, primary: true, breakIt: true })
    panel.button(
        'Fly',
        () => {
            autopilot = true
            flightOffsetS = ctx.clock.timeS
        },
        { primary: true },
    )
    panel.section('Detail')
    const allowed = panel.slider({
        id: 'err',
        label: 'Allowed error',
        min: 0,
        max: ALLOWED_PX_STEPS.length - 1,
        step: 1,
        value: ALLOWED_PX_STEPS.indexOf(DEFAULT_ALLOWED_PX),
        format: (at) => `${ALLOWED_PX_STEPS[at] ?? DEFAULT_ALLOWED_PX} px`,
    })
    const distance = panel.slider({
        id: 'd',
        label: 'Distance',
        min: 0,
        max: DISTANCE_STEPS,
        step: 1,
        value: 0,
        format: (at) => `${Math.round(distanceAtStep(at)).toLocaleString('en-US')} m`,
    })
    panel.section('Break it')
    const hysteresis = panel.toggle({ id: 'hyst', label: 'Hysteresis', value: true, breakIt: true })
    const crossFade = panel.toggle({ id: 'fade', label: 'Cross-fade', value: true, breakIt: true })
    // A capture may ask for the flight, to photograph fades in progress; and may hold the camera dead still.
    ctx.params.register({ kind: 'bool', id: 'fly', value: ctx.mode !== 'shot' })
    ctx.params.register({ kind: 'bool', id: 'sway', value: true })
    ctx.params.register({ kind: 'number', id: 'at', value: 0, min: 0, max: 36, step: 0.5 })
    const sway = ctx.params.bool('sway')

    // ----- Camera: an orbit around the building the flight starts from -----
    const orbit = new OrbitRig()
    const fx = bounds.center[scene.focus * 3] ?? 0
    const fy = bounds.center[scene.focus * 3 + 1] ?? 0
    const fz = bounds.center[scene.focus * 3 + 2] ?? 0
    orbit.target.set(fx, fy, fz)
    orbit.yawRad = 0.18
    orbit.pitchRad = 0.2
    orbit.minPitchRad = 0.04
    orbit.maxPitchRad = 1.3
    orbit.minDistanceM = NEAR_M
    orbit.maxDistanceM = FAR_M
    orbit.panEnabled = false
    orbit.distanceM = distanceAtStep(distance.value)
    let autopilot = ctx.params.bool('fly')
    // A capture can join the flight part-way through.
    let flightOffsetS = -ctx.params.number('at')
    let lastStep = distance.value
    ctx.bindPose(
        'cam',
        6,
        () => orbit.getPose(),
        (pose) => {
            orbit.setPose(pose)
            autopilot = false
        },
    )
    ctx.useStick()
    const cull = gfx.cameras.cull
    cull.fov = FOV_DEG
    // No fog: the whole point is to see the far town as well as the near one.
    gfx.view.fogNearM = 1e5
    gfx.view.fogFarM = 2e5

    // ----- HUD -----
    const trianglesHud = hud.headline('triangles drawn')
    const distanceHud = hud.counter('distanceM', 'distance, m')
    const switchesHud = hud.counter('switches', 'switches a second')
    const fadingHud = hud.counter('fading', 'fading now')
    const droppedHud = hud.counter('dropped', 'too small to draw')
    const selectMsHud = hud.counter('selectMs', 'choosing levels', 'ms')
    let selectMsSmoothed = 0
    const levelsHud = hud.list('objects at each level', LEVEL_ROWS + 1)
    const rampCss = Array.from({ length: LEVEL_ROWS }, (_, level) => cssHex(lodRampHex(level)))
    const tooSmallCss = cssHex(PALETTE.rejectedDistance.hex)
    const levelName = ['full model', 'level 1', 'level 2', 'level 3', 'level 4', 'level 5', 'level 6']

    ctx.lesson.setSteps(
        createLesson({
            distanceM: () => orbit.distanceM,
            lensOn: () => ctx.lens.mode.value !== 'off',
            broken: () => !lod.value || !hysteresis.value || !crossFade.value,
            allowedPx: () => ALLOWED_PX_STEPS[allowed.value] ?? DEFAULT_ALLOWED_PX,
        }),
    )

    const settings: LodSettings = { allowedPx: DEFAULT_ALLOWED_PX, hysteresis: 0, fadeS: 0, enabled: true }
    const labels = createLabelCache(scene.samples.length)
    const recentSwitches = new Uint32Array(SWITCH_WINDOW)
    let frames = 0

    return {
        update() {
            // Nothing is simulated: the town stands still. The flight reads the clock in `frame`.
        },

        frame(dtS) {
            const { intents } = ctx
            frames += 1

            // ----- Camera -----
            const steering = intents.moveX !== 0 || intents.moveY !== 0 || intents.zoomSteps !== 0
            if (!hero && (steering || intents.lookDxPx !== 0 || distance.value !== lastStep)) {
                autopilot = false
            }
            if (distance.value !== lastStep) {
                // The slider was moved: it owns the distance.
                orbit.distanceM = distanceAtStep(distance.value)
            }
            if (autopilot) {
                orbit.distanceM = flightDistanceM(ctx.clock.timeS - flightOffsetS)
                // Rise as it backs away, so the far end looks down on the town and not along it.
                orbit.pitchRad = 0.2 + 0.28 * (stepAtDistance(orbit.distanceM) / DISTANCE_STEPS)
            } else {
                // One thumb: the stick's forward axis flies in and out, its sideways axis circles.
                orbit.distanceM = Math.min(
                    FAR_M,
                    Math.max(NEAR_M, orbit.distanceM * Math.exp(-intents.moveY * 1.4 * dtS)),
                )
                orbit.yawRad -= intents.moveX * 0.9 * dtS
                orbit.update(intents, dtS)
            }
            lastStep = stepAtDistance(orbit.distanceM)
            if (distance.value !== lastStep) {
                distance.value = lastStep
            }
            // The drift is applied to the camera, not to the rig: the slider and the link stay put.
            const restM = orbit.distanceM
            orbit.distanceM = restM * (sway ? swayFactor(ctx.clock.timeS) : 1)
            orbit.apply(cull)
            orbit.distanceM = restM
            // Near and far planes follow the distance, to keep depth precise at both ends of the flight.
            const near = Math.max(0.1, restM * 0.02)
            const far = restM * 2 + 800
            if (cull.near !== near || cull.far !== far) {
                cull.near = near
                cull.far = far
                cull.updateProjectionMatrix()
            }
            gfx.cameras.update()

            // ----- The technique: choose every object's level for this camera -----
            const allowedPx = ALLOWED_PX_STEPS[allowed.value] ?? DEFAULT_ALLOWED_PX
            applySettings(settings, {
                lod: lod.value,
                hysteresis: hysteresis.value,
                crossFade: crossFade.value,
                allowedPx,
            })
            const pxPerRadian = pixelsPerRadian(gfx.heightPx, (cull.fov * Math.PI) / 180)
            const { x: camX, y: camY, z: camZ } = cull.position
            if (frames === 1) {
                // The camera has been hovering here, so start as hovering leaves things: let the selector
                // see the far end and the near end of the sway, and take whatever levels that settles on.
                for (const lean of [SWAY, -SWAY]) {
                    const at = sway ? 1 + lean : 1
                    instances.update(
                        fx + (camX - fx) * at,
                        fy + (camY - fy) * at,
                        fz + (camZ - fz) * at,
                        pxPerRadian,
                        settings,
                        dtS,
                    )
                }
                instances.restart()
            }
            // performance.now() here only feeds the HUD. Nothing is scheduled from it.
            const startMs = performance.now()
            instances.update(camX, camY, camZ, pxPerRadian, settings, dtS)
            selectMsSmoothed = selectMsSmoothed * 0.9 + (performance.now() - startMs) * 0.1

            // ----- X-ray -----
            if (ctx.lens.mode.value !== 'off' && lod.value) {
                drawLevelRings(gfx.debugLens, scene, camX, camY, camZ, pxPerRadian, allowedPx)
                drawLevelLabels(gfx.debugLens, scene, labels, camX, camY, camZ, pxPerRadian)
            }

            // ----- HUD -----
            recentSwitches[frames % SWITCH_WINDOW] = instances.selector.lastSwitches
            let switches = 0
            for (let i = 0; i < SWITCH_WINDOW; i++) {
                switches += recentSwitches[i] ?? 0
            }
            trianglesHud.set(instances.triangles, instances.fullTriangles)
            distanceHud.set(Math.round(restM))
            switchesHud.set(Math.round((switches * 60) / SWITCH_WINDOW))
            fadingHud.set(instances.selector.fading)
            droppedHud.set(instances.dropped)
            selectMsHud.set(selectMsSmoothed)
            if (frames % 10 === 1) {
                let row = 0
                for (let level = 0; level < LEVEL_ROWS; level++) {
                    const count = instances.levelCounts[level] ?? 0
                    if (count > 0) {
                        const name = (levelName[level] ?? '').padEnd(11)
                        levelsHud.set(
                            row++,
                            `${name}${count.toLocaleString('en-US').padStart(7)}`,
                            rampCss[level] ?? '',
                        )
                    }
                }
                if (instances.dropped > 0) {
                    const count = instances.dropped.toLocaleString('en-US').padStart(7)
                    levelsHud.set(row++, `${'not drawn'.padEnd(11)}${count}`, tooSmallCss)
                }
                levelsHud.setCount(row)
            }
        },

        dispose() {
            scene.dispose()
        },
    }
}

export const exhibit = defineExhibit({
    meta: catalogueEntry('06-far-enough'),
    shots: {
        // The near end of the flight: a building's front, and most of the town behind it in full.
        hook: { query: '', frames: 12 },
        // Mid-flight with the Lens wiped half across: the heat ramp, the rings and the labels.
        lens: { query: 'd=62&lens=wipe&lx=0.55', frames: 12 },
        // The same view twice, with the technique and with everything drawn in full, at 70 m and at a
        // kilometre: the capture counts the pixels that differ.
        mid: { query: 'd=62', frames: 12 },
        midfull: { query: 'd=62&lod=0', frames: 12 },
        far: { query: 'd=120', frames: 12 },
        farfull: { query: 'd=120&lod=0', frames: 12 },
        // Break it 2: with one threshold the sway alone flips objects to and fro.
        steady: { query: 'd=70', frames: 36 },
        nohyst: { query: 'd=70&hyst=0', frames: 36 },
        // The flight itself, caught mid-fade; and break it 3, where nothing ever fades.
        fading: { query: 'fly=1&at=8', frames: 16 },
        nofade: { query: 'fly=1&at=8&fade=0', frames: 16 },
    },
    clip: {
        query: 'lens=off',
        beats: [{ atS: 3, query: 'lens=wipe&lx=0.55', label: 'Lens: level of detail' }],
        seconds: 7,
    },
    mount,
})
