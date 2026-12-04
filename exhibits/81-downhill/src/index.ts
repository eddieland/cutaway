import { PALETTE } from '@cutaway/core'
import { OrbitRig, screenRay } from '@cutaway/gfx'
import { catalogEntry, defineExhibit } from '@cutaway/kit'
import type { ExhibitContext, ExhibitInstance } from '@cutaway/kit'

import { createLesson } from './lesson.ts'
import { buildIslandScene, cellX, cellZ } from './scene.ts'
import {
    CELLS,
    DEFAULT_RIVER,
    DEFAULT_SEA_M,
    NONE,
    RIVER_STEPS,
    catchmentOf,
    countRiverCells,
    createDrainage,
    drain,
    fillHeights,
} from './technique.ts'

/** The arrows show when the camera is nearer than this. */
const ARROWS_WITHIN_M = 120

function mount(ctx: ExhibitContext): ExhibitInstance {
    const { gfx, panel, hud, intents } = ctx
    const scene = buildIslandScene(gfx)

    // ----- Controls: one break-it switch, two sliders to play with, and the seed -----
    const fill = panel.toggle({ id: 'fill', label: 'Fill hollows', value: true, primary: true, breakIt: true })
    panel.section('Island')
    const rain = panel.slider({
        id: 'rain',
        label: 'A river carries',
        min: 0,
        max: RIVER_STEPS.length - 1,
        step: 1,
        value: RIVER_STEPS.indexOf(DEFAULT_RIVER),
        format: (at) => `${RIVER_STEPS[at] ?? DEFAULT_RIVER} cells`,
    })
    const seaLevel = panel.slider({
        id: 'sea',
        label: 'Sea level',
        min: -8,
        max: 8,
        step: 0.5,
        value: DEFAULT_SEA_M,
        unit: ' m',
    })
    const seed = panel.slider({ id: 'seed', label: 'Seed', min: 0, max: 99, step: 1, value: 1 })
    // The cell the drop fell on. Not a control: a tap sets it, and the link carries it.
    ctx.params.register({ kind: 'number', id: 'drop', value: NONE, min: NONE, max: CELLS - 1, step: 1 })

    // ----- Camera: E51's -----
    const narrow = Math.max(1, 1.2 / gfx.aspect)
    const orbit = new OrbitRig()
    orbit.pitchRad = 0.62
    orbit.minDistanceM = 20
    orbit.maxDistanceM = 700
    orbit.autoRotateRadPerS = 0.07
    orbit.distanceM = 215 * narrow ** 0.55
    orbit.target.set(0, 2, 0)
    ctx.bindPose(
        'cam',
        6,
        () => orbit.getPose(),
        (pose) => {
            orbit.setPose(pose)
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
    const drainingHud = hud.headline('land draining to the sea')
    const lakesHud = hud.counter('lakes', 'cells raised into lakes')
    const riversHud = hud.counter('rivers', 'river cells')
    const workHud = hud.counter('work', 'the work', 'ms')
    const upstreamHud = hud.counter('upstream', 'upstream of the drop')
    const pathHud = hud.counter('path', "the drop's path", 'm')

    let tapped = false
    ctx.lesson.setSteps(
        createLesson({
            tapped: () => tapped,
            lensOn: () => ctx.lens.mode.value !== 'off',
            fill: () => fill.value,
        }),
    )

    const heights = new Float32Array(CELLS)
    const drainage = createDrainage()
    const catchment = new Uint8Array(CELLS)
    const sight = new Float32Array(6)
    let heightsSeed = -1
    let built = ''
    let shownDrop = -2
    let workMs = 0
    let upstream = 0
    let pathM = 0

    /** Work the island out again when a setting changed, and the drop when it or the island did. */
    const refresh = (): void => {
        const riverAt = RIVER_STEPS[rain.value] ?? DEFAULT_RIVER
        const settings = `${seed.value}/${seaLevel.value}/${fill.value}/${riverAt}`
        if (settings !== built) {
            built = settings
            if (seed.value !== heightsSeed) {
                heightsSeed = seed.value
                fillHeights(seed.value, heights)
            }
            // performance.now() only measures, for the HUD. Nothing is scheduled from it.
            const startMs = performance.now()
            drain(heights, seaLevel.value, fill.value, drainage)
            workMs = performance.now() - startMs
            scene.rebuild(heights, drainage, seaLevel.value, riverAt)
            riversHud.set(countRiverCells(drainage, riverAt))
            shownDrop = -2
        }
        let drop = ctx.params.number('drop')
        if (drop !== shownDrop) {
            // A drop that fell in what is now sea is no drop.
            drop = drop !== NONE && (heights[drop] ?? 0) < seaLevel.value ? NONE : drop
            shownDrop = ctx.params.number('drop')
            pathM = scene.setDrop(drainage, seaLevel.value, drop)
            upstream = drop === NONE ? 0 : catchmentOf(drainage, drop, catchment)
        }
    }

    return {
        update(dtS) {
            orbit.yawRad += orbit.autoRotateRadPerS * dtS
        },

        frame(dtS) {
            refresh()
            drainingHud.set(drainage.draining, drainage.land)
            lakesHud.set(drainage.raised)
            workHud.set(workMs)
            upstreamHud.set(upstream)
            pathHud.set(pathM)

            const spin = orbit.autoRotateRadPerS
            orbit.autoRotateRadPerS = 0
            orbit.update(intents, dtS)
            orbit.autoRotateRadPerS = spin
            orbit.apply(cull)
            gfx.cameras.update()

            if (intents.tapCount > 0 && ctx.mode === 'exhibit') {
                const canvas = gfx.renderer.domElement
                const ndcX = (intents.tapX / canvas.clientWidth) * 2 - 1
                const ndcY = 1 - (intents.tapY / canvas.clientHeight) * 2
                screenRay(gfx.cameras.view, ndcX, ndcY, sight)
                const cell = scene.pick(heights, seaLevel.value, sight)
                if (cell !== NONE) {
                    ctx.params.set('drop', cell)
                    tapped = true
                }
            }

            // ----- X-ray: the arrows, and what the drop's numbers are -----
            // An arrow is a meter long: from far off they are a haze, so they wait until the camera is close.
            scene.setLens(ctx.lens.mode.value !== 'off', orbit.distanceM < ARROWS_WITHIN_M)
            const drop = ctx.params.number('drop')
            if (drop !== NONE && upstream > 0) {
                const y = Math.max(drainage.filled[drop] ?? 0, seaLevel.value) + 3
                gfx.debug.label(
                    `${upstream.toLocaleString('en-US')} cells drain through here`,
                    cellX(drop),
                    y,
                    cellZ(drop),
                    PALETTE.ink.hex,
                )
            }
        },

        dispose() {
            scene.dispose()
        },
    }
}

export const exhibit = defineExhibit({
    meta: catalogEntry('81-downhill'),
    shots: {
        hook: { query: 'lens=off', frames: 12 },
        // The reveal: an arrow a cell, and one drop followed to the sea with its catchment lit.
        lens: { query: 'lens=wipe&lx=0.5&drop=15370', frames: 12 },
        drop: { query: 'lens=off&drop=15370&cam=-30_3_40_0.6_0.9_90', frames: 12 },
        // Close enough for the arrows: one a cell, each pointing at the neighbor its water goes to.
        arrows: { query: 'lens=wipe&lx=0.6&drop=15370&cam=-45_3_50_0.5_0.9_42', frames: 12 },
        // Break it: the hollows are left as they are, and the rivers stop in them.
        stranded: { query: 'lens=off&fill=0', frames: 12 },
        // Play: a higher sea, and less rain needed for a river.
        play: { query: 'lens=off&sea=1.5&rain=0', frames: 12 },
    },
    clip: {
        query: 'lens=off',
        beats: [
            { atS: 2.5, query: 'fill=0', label: 'Fill hollows off' },
            { atS: 5, query: 'fill=1&seed=2', label: 'Another island' },
        ],
        seconds: 7,
    },
    mount,
})
