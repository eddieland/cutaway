import { PALETTE } from '@cutaway/core'
import { OrbitRig } from '@cutaway/gfx'
import { catalogueEntry, defineExhibit } from '@cutaway/kit'
import type { ExhibitContext, ExhibitInstance } from '@cutaway/kit'

import { createLesson } from './lesson.ts'
import { ISLAND_RADIUS_M, SHEET_BASE_M, SHEET_GAP_M, buildTerrainScene } from './scene.ts'
import { MAX_OCTAVES, octaveAmplitudeM, octaveWavelengthM } from './technique.ts'

function mount(ctx: ExhibitContext): ExhibitInstance {
    const { gfx, panel, hud } = ctx
    const scene = buildTerrainScene(gfx)

    // ----- Controls: one reveal, two break-it switches, four sliders to play with -----
    const explode = panel.toggle({ id: 'explode', label: 'Explode', value: false, primary: true })
    const layering = panel.toggle({
        id: 'layers',
        label: 'Layering',
        value: true,
        primary: true,
        breakIt: true,
    })
    panel.section('Terrain')
    const seed = panel.slider({ id: 'seed', label: 'Seed', min: 0, max: 99, step: 1, value: 1 })
    const octaves = panel.slider({ id: 'octaves', label: 'Octaves', min: 1, max: MAX_OCTAVES, step: 1, value: 6 })
    const roughness = panel.slider({ id: 'rough', label: 'Roughness', min: 0.3, max: 0.7, step: 0.05, value: 0.5 })
    const seaLevel = panel.slider({ id: 'sea', label: 'Sea level', min: -8, max: 8, step: 0.5, value: -1, unit: ' m' })
    const smoothing = panel.toggle({ id: 'smooth', label: 'Smoothing', value: true, breakIt: true })

    // ----- Camera -----
    const narrow = Math.max(1, 1.2 / gfx.aspect)
    const orbit = new OrbitRig()
    orbit.pitchRad = 0.5
    orbit.minDistanceM = 20
    orbit.maxDistanceM = 700
    orbit.panEnabled = false
    orbit.autoRotateRadPerS = 0.07
    const baseDistanceM = 235 * narrow ** 0.55
    orbit.distanceM = baseDistanceM
    let zoom = 1
    ctx.bindPose(
        'cam',
        6,
        () => orbit.getPose(),
        (pose) => {
            orbit.setPose(pose)
            zoom = orbit.distanceM / baseDistanceM
        },
    )
    const cull = gfx.cameras.cull
    cull.fov = 38
    cull.near = 1
    cull.far = 1500
    cull.updateProjectionMatrix()
    gfx.view.fogNearM = 700
    gfx.view.fogFarM = 1400

    // ----- HUD -----
    const samplesHud = hud.headline('noise samples')
    const octavesHud = hud.counter('octaves', 'octaves summed')
    const slopeHud = hud.counter('slope', 'mean slope', '%')
    const landHud = hud.counter('land', 'above the sea', '%')
    const placedHud = hud.counter('placed', 'town pieces placed')

    ctx.lesson.setSteps(
        createLesson({
            exploded: () => explode.value,
            layering: () => layering.value,
            smoothing: () => smoothing.value,
        }),
    )

    /** 0 is one terrain, 1 is the stack. It glides, except in a capture. */
    let lift = explode.value ? 1 : 0
    let built = ''

    return {
        update(dtS) {
            orbit.yawRad += orbit.autoRotateRadPerS * dtS
            const target = explode.value ? 1 : 0
            lift = ctx.mode === 'shot' ? target : lift + (target - lift) * Math.min(1, dtS * 3.5)
        },

        frame(dtS) {
            // ----- The technique: rebuild only when a setting changed -----
            const used = layering.value ? octaves.value : 1
            const settings = `${seed.value}/${used}/${roughness.value}/${smoothing.value}/${seaLevel.value}`
            if (settings !== built) {
                built = settings
                scene.rebuild({
                    seed: seed.value,
                    octaves: used,
                    roughness: roughness.value,
                    smooth: smoothing.value,
                    seaLevelM: seaLevel.value,
                })
            }
            scene.setLift(lift, used)
            const { stats } = scene
            samplesHud.set(stats.samples)
            octavesHud.set(used)
            slopeHud.set(stats.meanSlope * 100)
            landHud.set(stats.landPct)
            placedHud.set(stats.placed)

            // ----- Camera: pull back and look higher as the stack rises -----
            const spin = orbit.autoRotateRadPerS
            orbit.autoRotateRadPerS = 0
            // The rig's distance carries the viewer's zoom; the stack's own pull-back is applied on top.
            orbit.distanceM = baseDistanceM * zoom
            orbit.update(ctx.intents, dtS)
            zoom = orbit.distanceM / baseDistanceM
            orbit.autoRotateRadPerS = spin
            const top = SHEET_BASE_M + (used - 1) * SHEET_GAP_M
            const pitch = orbit.pitchRad
            orbit.target.set(0, 2 + lift * top * 0.5, 0)
            orbit.distanceM = baseDistanceM * zoom * (1 + (lift * top) / 215)
            // Seen from lower down, the sheets of the stack overlap less.
            orbit.pitchRad = pitch * (1 - lift * 0.45)
            orbit.apply(cull)
            orbit.distanceM = baseDistanceM * zoom
            orbit.pitchRad = pitch
            gfx.cameras.update()

            // ----- X-ray: name each sheet, and tie the stack to the ground it sums to -----
            if (lift > 0.5) {
                const { debug } = gfx
                // Labels hang off the stack's left-hand edge as the camera sees it, wherever the orbit is.
                const labelX = -Math.cos(orbit.yawRad) * ISLAND_RADIUS_M * 0.8
                const labelZ = Math.sin(orbit.yawRad) * ISLAND_RADIUS_M * 0.8
                for (let octave = 0; octave < used; octave++) {
                    const y = lift * (SHEET_BASE_M + octave * SHEET_GAP_M)
                    const wide = octaveWavelengthM(octave)
                    const tall = octaveAmplitudeM(octave, roughness.value)
                    const text = `octave ${octave + 1} · ${wide} m wide · ±${tall.toFixed(1)} m`
                    debug.label(text, labelX, y, labelZ, PALETTE.ink.hex)
                }
                const sum = used === 1 ? 'the terrain: one octave' : `the terrain: all ${used} added together`
                debug.label(sum, labelX, 3, labelZ, PALETTE.drawn.hex)
                for (let corner = 0; corner < 4; corner++) {
                    const x = (corner % 2 === 0 ? -1 : 1) * 36
                    const z = (corner < 2 ? -1 : 1) * 36
                    debug.line(x, 0, z, x, lift * top, z, PALETTE.ink.hex, true)
                }
            }
        },

        dispose() {
            scene.dispose()
        },
    }
}

export const exhibit = defineExhibit({
    meta: catalogueEntry('51-octaves'),
    shots: {
        hook: { query: '', frames: 12 },
        // The reveal: every octave lifted into a stack above the terrain it sums to.
        exploded: { query: 'explode=1', frames: 12 },
        // Break it, first switch: one octave.
        blobs: { query: 'layers=0', frames: 12 },
        // Break it, second switch: no smoothing.
        static: { query: 'smooth=0', frames: 12 },
        lens: { query: 'lens=wipe&lx=0.5&octaves=3', frames: 12 },
    },
    clip: {
        query: 'lens=off',
        beats: [{ atS: 2.5, query: 'explode=1', label: 'Explode the octaves' }],
        seconds: 6,
    },
    mount,
})
