import { OrbitRig } from '@cutaway/gfx'
import { catalogueEntry, defineExhibit } from '@cutaway/kit'
import type { ExhibitContext, ExhibitInstance } from '@cutaway/kit'

import { createLesson } from './lesson.ts'
import { buildCaves } from './scene.ts'
import {
    DEFAULT_SCALE,
    DEFAULT_THRESHOLD,
    SCALE_STEPS,
    THRESHOLD_STEPS,
    WORLD_X,
    WORLD_Y,
    WORLD_Z,
    countOverhangs,
    countSealedAir,
    fillBlocks,
    fillDensity,
} from './technique.ts'

const BLOCKS = WORLD_X * WORLD_Y * WORLD_Z

function mount(ctx: ExhibitContext): ExhibitInstance {
    const { gfx, panel, hud } = ctx

    // ----- Controls -----
    const volumetric = panel.toggle({ id: 'vol', label: '3D noise', value: true, primary: true, breakIt: true })
    panel.section('Density')
    const threshold = panel.slider({
        id: 'thr',
        label: 'Threshold',
        min: 0,
        max: THRESHOLD_STEPS.length - 1,
        step: 1,
        value: THRESHOLD_STEPS.indexOf(DEFAULT_THRESHOLD),
        format: (at) => (THRESHOLD_STEPS[at] ?? DEFAULT_THRESHOLD).toFixed(1),
    })
    const scale = panel.slider({
        id: 'scale',
        label: 'Noise scale',
        min: 0,
        max: SCALE_STEPS.length - 1,
        step: 1,
        value: SCALE_STEPS.indexOf(DEFAULT_SCALE),
        format: (at) => `${SCALE_STEPS[at] ?? DEFAULT_SCALE} blocks`,
    })
    const slice = panel.slider({ id: 'slice', label: 'Lens cuts at', min: 2, max: WORLD_Z - 3, step: 1, value: 30 })
    panel.button('New hill', () => ctx.params.set('seed', ctx.params.number('seed') + 1), { primary: true })

    // ----- World -----
    const scene = buildCaves(gfx)
    const density = new Float32Array(BLOCKS)
    const blocks = new Uint8Array(BLOCKS)
    const seen = new Uint8Array(BLOCKS)
    const stack = new Int32Array(BLOCKS)
    // What the density, the blocks and the slice were last built from. NaN: never.
    let fieldSeed = Number.NaN
    let fieldScale = Number.NaN
    let fieldVolumetric = false
    let blocksLevel = Number.NaN
    let sliceAt = Number.NaN
    let overhangs = 0
    let sealed = 0
    let solid = 0
    let quads = 0
    let buildMs = 0
    let touchedThreshold = false
    threshold.onChange(() => {
        touchedThreshold = true
    })

    /** Recompute what the controls changed: density for a new seed, scale or noise; blocks and meshes for any. */
    const refresh = (): void => {
        const seed = ctx.params.number('seed')
        const scaleBlocks = SCALE_STEPS[scale.value] ?? DEFAULT_SCALE
        const level = THRESHOLD_STEPS[threshold.value] ?? DEFAULT_THRESHOLD
        // performance.now() here only measures, for the HUD. Nothing is scheduled from it.
        const startMs = performance.now()
        const newField = seed !== fieldSeed || scaleBlocks !== fieldScale || volumetric.value !== fieldVolumetric
        if (newField) {
            fillDensity({ seed, volumetric: volumetric.value, scale: scaleBlocks }, density)
            fieldSeed = seed
            fieldScale = scaleBlocks
            fieldVolumetric = volumetric.value
        }
        if (newField || level !== blocksLevel) {
            solid = fillBlocks(density, level, blocks)
            overhangs = countOverhangs(blocks)
            sealed = countSealedAir(blocks, seen, stack)
            quads = scene.rebuild(blocks)
            blocksLevel = level
            buildMs = performance.now() - startMs
        }
        scene.cut.threshold.value = level
        if (newField || slice.value !== sliceAt) {
            scene.setSlice(density, slice.value)
            sliceAt = slice.value
        }
    }
    refresh()

    // ----- Camera: round the diorama, from the side the Lens cuts open -----
    const orbit = new OrbitRig()
    orbit.target.set(WORLD_X / 2, WORLD_Y * 0.3, WORLD_Z / 2)
    orbit.distanceM = 135 / Math.min(1, gfx.aspect) ** 0.45
    orbit.pitchRad = 0.55
    orbit.yawRad = 0.55
    orbit.minDistanceM = 30
    orbit.maxDistanceM = 260
    orbit.autoRotateRadPerS = ctx.mode === 'shot' ? 0 : 0.06
    ctx.bindPose(
        'cam',
        6,
        () => orbit.getPose(),
        (pose) => orbit.setPose(pose),
    )
    gfx.view.fogNearM = 400
    gfx.view.fogFarM = 700

    // ----- HUD -----
    const overhangHud = hud.headline('blocks over air')
    const sealedHud = hud.counter('sealed', 'sealed cave air, blocks')
    const solidHud = hud.counter('solid', 'solid blocks')
    const quadsHud = hud.counter('quads', 'quads')
    const buildHud = hud.counter('buildMs', 'last rebuild', 'ms')

    ctx.lesson.setSteps(
        createLesson({
            lensOn: () => ctx.lens.mode.value !== 'off',
            volumetric: () => volumetric.value,
            thresholdMoved: () => touchedThreshold,
        }),
    )

    return {
        update() {
            // Nothing moves: the hill is a function of its seed and the controls.
        },

        frame(dtS) {
            refresh()
            orbit.update(ctx.intents, dtS)
            const cull = gfx.cameras.cull
            orbit.apply(cull)
            const far = orbit.distanceM * 3 + 200
            if (cull.far !== far) {
                cull.near = Math.max(0.5, orbit.distanceM * 0.02)
                cull.far = far
                cull.updateProjectionMatrix()
            }
            gfx.cameras.update()

            overhangHud.set(overhangs)
            sealedHud.set(sealed)
            solidHud.set(solid)
            quadsHud.set(quads)
            buildHud.set(buildMs)
        },

        dispose() {
            scene.dispose()
        },
    }
}

export const exhibit = defineExhibit({
    meta: catalogueEntry('57-caves'),
    shots: {
        // The hill as it opens: ledges and arches, caves cut open at the diorama's sides.
        hook: { query: '', frames: 12 },
        // The Lens cuts it open: the density field on the slice, the threshold drawn bold.
        lens: { query: 'lens=full', frames: 12 },
        // Break it: a height field. Not one block over air.
        broken: { query: 'vol=0', frames: 12 },
        // A higher threshold: less rock, bigger caves.
        hollow: { query: 'thr=6', frames: 12 },
    },
    clip: {
        query: 'lens=off',
        beats: [{ atS: 3, query: 'lens=full', label: 'Lens: cut the field' }],
        seconds: 6,
    },
    mount,
})
