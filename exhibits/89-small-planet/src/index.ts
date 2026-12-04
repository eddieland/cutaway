import { OrbitRig } from '@cutaway/gfx'
import { catalogEntry, defineExhibit } from '@cutaway/kit'
import type { ExhibitContext, ExhibitInstance } from '@cutaway/kit'

import { createLesson } from './lesson.ts'
import { buildPlanet } from './scene.ts'
import { seamStepM } from './technique.ts'

/** Radians a second the planet turns, and how fast it opens: one stage of the fold in a little over a second. */
const SPIN_RAD_PER_S = 0.22
const FOLD_PER_S = 0.85
/** On the gallery's front page nobody presses Unfold: the planet opens by itself every few seconds. */
const HERO_STAGE_S = 7

function mount(ctx: ExhibitContext): ExhibitInstance {
    const { gfx, panel, hud } = ctx

    // ----- Controls -----
    const cube = panel.toggle({ id: 'cube', label: 'Cube faces', value: true, primary: true, breakIt: true })
    const fold = panel.slider({
        id: 'fold',
        label: 'Unfold',
        min: 0,
        max: 2,
        step: 0.05,
        value: 0,
        format: (at) => (at < 0.5 ? 'planet' : at < 1.5 ? 'cube' : cube.value ? 'cross' : 'sheet'),
    })
    panel.button('Unfold', () => ctx.params.set('fold', fold.value >= 1.5 ? 0 : fold.value >= 0.5 ? 2 : 1), {
        primary: true,
    })
    const even = panel.toggle({ id: 'even', label: 'Even cells', value: true })
    panel.button('New planet', () => ctx.params.set('seed', ctx.params.number('seed') + 1))

    // ----- World -----
    const scene = buildPlanet(gfx)
    // What the planet was last built from. NaN: never.
    let builtSeed = Number.NaN
    let builtCube = true
    let builtEven = true
    let ratio = 1
    let cells = 0
    let buildings = 0
    let seamCm = 0
    const refresh = (): void => {
        const seed = ctx.params.number('seed')
        if (seed === builtSeed && cube.value === builtCube && even.value === builtEven) {
            return
        }
        const built = scene.rebuild(seed, cube.value, even.value)
        ratio = built.spread.ratio
        cells = built.spread.cells
        buildings = built.buildings
        seamCm = seamStepM(seed, cube.value, even.value) * 100
        builtSeed = seed
        builtCube = cube.value
        builtEven = even.value
    }
    refresh()

    // ----- Camera: round the planet; the planet does its own turning -----
    const orbit = new OrbitRig()
    orbit.target.set(0, 0, 0)
    orbit.distanceM = 78 / Math.min(1, gfx.aspect) ** 0.8
    orbit.pitchRad = 0.3
    orbit.yawRad = 0.4
    orbit.minDistanceM = 30
    orbit.maxDistanceM = 260
    orbit.panEnabled = false
    ctx.bindPose(
        'cam',
        6,
        () => orbit.getPose(),
        (pose) => orbit.setPose(pose),
    )
    gfx.view.fogNearM = 400
    gfx.view.fogFarM = 700

    // In a shot nothing glides: the fold is where the link says, and the planet is turned to a fixed side.
    const still = ctx.mode === 'shot'
    let shownFold = fold.value
    let spinRad = 0.9
    let heroS = 0

    // ----- HUD -----
    const ratioHud = hud.headline('largest cell, % of smallest')
    const seamHud = hud.counter('seam', 'step where edges meet', 'cm')
    const cellsHud = hud.counter('cells', 'cells')
    const buildingsHud = hud.counter('buildings', 'buildings standing')

    ctx.lesson.setSteps(
        createLesson({
            unfolded: () => fold.value >= 1.5,
            lensOn: () => ctx.lens.mode.value !== 'off',
            even: () => even.value,
            cube: () => cube.value,
        }),
    )

    return {
        update() {
            // Nothing is simulated: the planet is a function of its seed and the controls.
        },

        frame(dtS) {
            refresh()
            let target = fold.value
            if (ctx.mode === 'hero') {
                heroS += dtS
                const stage = Math.floor(heroS / HERO_STAGE_S) % 3
                target = stage === 0 ? target : stage
            }
            const step = FOLD_PER_S * dtS
            shownFold = still ? target : shownFold + Math.min(step, Math.max(-step, target - shownFold))

            orbit.update(ctx.intents, dtS)
            const cull = gfx.cameras.cull
            orbit.apply(cull)
            const far = orbit.distanceM + 120
            if (cull.far !== far) {
                cull.near = Math.max(0.5, orbit.distanceM * 0.05)
                cull.far = far
                cull.updateProjectionMatrix()
            }
            gfx.cameras.update()

            // The planet turns; opened, it comes round to face the camera, and the cube stops a little short of
            // square on, so that three of its faces show.
            const open = Math.min(1, shownFold)
            const flat = Math.min(1, Math.max(0, shownFold - 1))
            if (!still) {
                spinRad += SPIN_RAD_PER_S * dtS * (1 - open)
            }
            const facing = orbit.yawRad - 0.55 * (cube.value ? 1 - flat : 1 - shownFold / 2)
            // The short way round to the camera, however many turns the planet has made.
            const away = spinRad - facing
            const nearest = away - Math.round(away / (2 * Math.PI)) * 2 * Math.PI
            scene.setFold(shownFold, facing + nearest * (1 - open * open * (3 - 2 * open)))

            ratioHud.set(ratio * 100)
            seamHud.set(seamCm)
            cellsHud.set(cells)
            buildingsHud.set(buildings)
        },

        dispose() {
            scene.dispose()
        },
    }
}

export const exhibit = defineExhibit({
    meta: catalogEntry('89-small-planet'),
    shots: {
        // The planet: continents, seas, ice at the poles, towns upright all the way round.
        hook: { query: '', frames: 12 },
        // Half way: a cube, its faces still carrying the land.
        cube: { query: 'fold=1', frames: 12 },
        // Unfolded under the Lens: a cross of six squares, each cell colored by its area.
        cross: { query: 'fold=2&lens=full', frames: 12 },
        // Even cells off: the corners of every face are squeezed, five to one.
        uneven: { query: 'even=0&lens=full', frames: 12 },
        // Break it: a flat map rolled up. A seam, pinched poles, and cells squeezed forty-six to one.
        broken: { query: 'cube=0&lens=full', frames: 12 },
        // The flat map without the Lens: the cliff down the seam.
        seam: { query: 'cube=0&cam=0_0_0_4.05_0.3_85', frames: 12 },
    },
    clip: {
        query: 'lens=off',
        beats: [
            { atS: 1.5, query: 'fold=1', label: 'Unfold: a cube' },
            { atS: 3, query: 'fold=2', label: 'A cross of six squares' },
            { atS: 5.6, query: 'lens=full', label: 'Lens: each cell by its area' },
        ],
        seconds: 7,
    },
    mount,
})
