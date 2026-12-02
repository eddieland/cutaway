import { OrbitRig } from '@cutaway/gfx'
import { catalogueEntry, defineExhibit } from '@cutaway/kit'
import type { ExhibitContext, ExhibitInstance } from '@cutaway/kit'

import { createLesson } from './lesson.ts'
import { buildLand } from './scene.ts'
import { BLEND_STEPS, DEFAULT_BLEND, SIDE, SPACING_M, createTerrain, fillTerrain, worstSeamM } from './technique.ts'

function mount(ctx: ExhibitContext): ExhibitInstance {
    const { gfx, panel, hud } = ctx

    // ----- Controls -----
    const blending = panel.toggle({ id: 'blend', label: 'Blending', value: true, primary: true, breakIt: true })
    panel.button('New land', () => ctx.params.set('seed', ctx.params.number('seed') + 1), { primary: true })
    panel.section('Borders')
    const width = panel.slider({
        id: 'width',
        label: 'Blend width',
        min: 1,
        max: BLEND_STEPS.length - 1,
        step: 1,
        value: BLEND_STEPS.indexOf(DEFAULT_BLEND),
        format: (at) => (BLEND_STEPS[at] ?? DEFAULT_BLEND).toFixed(2),
    })
    let widthMoved = false
    width.onChange(() => {
        widthMoved = true
    })

    // ----- World -----
    const scene = buildLand(gfx)
    const terrain = createTerrain()
    const borders = { borders: 0 }
    let builtSeed = Number.NaN
    let builtBlend = Number.NaN
    let seam = 0
    let bushes = 0
    let biomes = 0
    let buildMs = 0
    const refresh = (): void => {
        const seed = ctx.params.number('seed')
        const blend = blending.value ? (BLEND_STEPS[width.value] ?? DEFAULT_BLEND) : 0
        if (seed === builtSeed && blend === builtBlend) {
            return
        }
        // performance.now() here only measures, for the HUD. Nothing is scheduled from it.
        const startMs = performance.now()
        fillTerrain(seed, blend, terrain)
        seam = worstSeamM(seed, terrain, borders)
        bushes = scene.update(terrain, seed)
        biomes = 0
        for (const share of terrain.share) {
            biomes += share > 0.01 ? 1 : 0
        }
        buildMs = performance.now() - startMs
        builtSeed = seed
        builtBlend = blend
    }
    refresh()

    // ----- Camera -----
    const middle = ((SIDE - 1) * SPACING_M) / 2
    const orbit = new OrbitRig()
    orbit.target.set(middle, 3, middle)
    orbit.distanceM = 150 / Math.min(1, gfx.aspect) ** 0.45
    orbit.pitchRad = 0.7
    orbit.yawRad = 0.6
    orbit.minDistanceM = 30
    orbit.maxDistanceM = 320
    orbit.autoRotateRadPerS = ctx.mode === 'shot' ? 0 : 0.05
    ctx.bindPose(
        'cam',
        6,
        () => orbit.getPose(),
        (pose) => orbit.setPose(pose),
    )

    // ----- HUD -----
    const seamHud = hud.headline('worst seam at a border, m')
    const bordersHud = hud.counter('borders', 'border crossings')
    const biomesHud = hud.counter('biomes', 'biomes here')
    const bushesHud = hud.counter('bushes', 'bushes')
    const buildHud = hud.counter('buildMs', 'last rebuild', 'ms')

    ctx.lesson.setSteps(
        createLesson({
            lensOn: () => ctx.lens.mode.value !== 'off',
            blending: () => blending.value,
            widthMoved: () => widthMoved,
        }),
    )

    return {
        update() {
            // Nothing moves: the land is a function of its seed and the blend.
        },

        frame(dtS) {
            refresh()
            orbit.update(ctx.intents, dtS)
            const cull = gfx.cameras.cull
            orbit.apply(cull)
            const far = orbit.distanceM * 3 + 300
            if (cull.far !== far) {
                cull.near = Math.max(0.5, orbit.distanceM * 0.02)
                cull.far = far
                cull.updateProjectionMatrix()
            }
            gfx.view.fogNearM = orbit.distanceM * 1.6
            gfx.view.fogFarM = orbit.distanceM * 3
            gfx.cameras.update()

            seamHud.set(seam)
            bordersHud.set(borders.borders)
            biomesHud.set(biomes)
            bushesHud.set(bushes)
            buildHud.set(buildMs)
        },

        dispose() {
            scene.dispose()
        },
    }
}

export const exhibit = defineExhibit({
    meta: catalogueEntry('58-biomes'),
    shots: {
        // Seed 1: four biomes, their borders blended.
        hook: { query: '', frames: 12 },
        // The Lens: each biome flat, the two fields as contours, the blended bands hatched.
        lens: { query: 'lens=full', frames: 12 },
        // Break it: no blending, and cliffs at every border.
        broken: { query: 'blend=0', frames: 12 },
        // The widest blend: the worst seam falls further.
        wide: { query: 'width=5', frames: 12 },
    },
    clip: {
        query: 'lens=off',
        beats: [
            { atS: 2.5, query: 'lens=full', label: 'Lens: biome weights' },
            { atS: 5, query: 'blend=0', label: 'Blending off' },
        ],
        seconds: 7,
    },
    mount,
})
