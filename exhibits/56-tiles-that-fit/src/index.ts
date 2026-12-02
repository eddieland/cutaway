import { WFC_EVENT, WaveCollapse } from '@cutaway/core'
import { OrbitRig } from '@cutaway/gfx'
import { catalogueEntry, defineExhibit } from '@cutaway/kit'
import type { ExhibitContext, ExhibitInstance } from '@cutaway/kit'

import { createLesson } from './lesson.ts'
import { buildTown } from './scene.ts'
import { CELL_M, DEFAULT_SPEED, SPEED_STEPS, TOWN_CELLS, townTiles } from './technique.ts'
import { drawFlash, drawHoles, drawOptionLabels } from './xray.ts'

/** How long a contradiction's cross and the undone cells stay lit. */
const FLASH_S = 0.9
/** How long a finished town stands before the next one starts, when it plays by itself. */
const ADMIRE_S = 4

function mount(ctx: ExhibitContext): ExhibitInstance {
    const { gfx, panel, hud } = ctx
    const town = townTiles()
    const total = TOWN_CELLS * TOWN_CELLS

    // ----- Controls -----
    const backtracking = panel.toggle({ id: 'bt', label: 'Backtracking', value: true, primary: true, breakIt: true })
    ctx.params.register({ kind: 'number', id: 'town', value: 7, min: 1, max: 1e6, step: 1 })
    panel.button(
        'New town',
        () => {
            ctx.params.set('town', ctx.params.number('town') + 1)
            restart()
        },
        { primary: true },
    )
    panel.section('Solve')
    const pick = panel.choice({
        id: 'pick',
        label: 'Next cell',
        value: 'fewest',
        options: [
            { value: 'fewest', label: 'fewest options' },
            { value: 'random', label: 'at random' },
        ],
    })
    const speed = panel.slider({
        id: 'rate',
        label: 'Decisions a second',
        min: 0,
        max: SPEED_STEPS.length - 1,
        step: 1,
        value: SPEED_STEPS.indexOf(DEFAULT_SPEED),
        format: (at) => String(SPEED_STEPS[at] ?? DEFAULT_SPEED),
    })
    // Captures: run this many steps at once, stop at the first contradiction, and hold still.
    ctx.params.register({ kind: 'number', id: 'at', value: 0, min: 0, max: 100_000, step: 1 })
    ctx.params.register({ kind: 'bool', id: 'cx', value: false })
    ctx.params.register({ kind: 'bool', id: 'run', value: ctx.mode !== 'shot' })

    // ----- World -----
    const scene = buildTown(gfx, town, TOWN_CELLS, () => ctx.params.number('town'))
    const middle = (TOWN_CELLS * CELL_M) / 2

    let wave = new WaveCollapse(town.set, TOWN_CELLS, TOWN_CELLS, {
        seed: ctx.params.number('town'),
        backtracking: backtracking.value,
        pick: pick.value === 'random' ? 'random' : 'fewest',
    })
    let budget = 0
    let finishedAtS = -1
    let flashCell = -1
    let flashStep = 0
    let flashUntilS = -1

    /** One step of the solve, and a note of any contradiction for the flash. False once the town is finished. */
    const step = (): boolean => {
        const more = wave.step()
        if (wave.lastEvent === WFC_EVENT.contradiction) {
            flashCell = wave.lastCell
            flashStep = wave.stats.steps
            flashUntilS = ctx.clock.timeS + FLASH_S
        }
        if (!more && finishedAtS < 0) {
            finishedAtS = ctx.clock.timeS
        }
        return more
    }
    const restart = (): void => {
        wave = new WaveCollapse(town.set, TOWN_CELLS, TOWN_CELLS, {
            seed: ctx.params.number('town'),
            backtracking: backtracking.value,
            pick: pick.value === 'random' ? 'random' : 'fewest',
        })
        scene.reset()
        budget = 0
        finishedAtS = -1
        flashCell = -1
        flashUntilS = -1
    }
    backtracking.onChange(restart)
    pick.onChange(restart)
    // A capture jumps straight to its moment.
    const jumpTo = (): void => {
        const at = ctx.params.number('at')
        const toContradiction = ctx.params.bool('cx')
        const limit = toContradiction ? Infinity : at
        for (let n = 0; n < limit; n++) {
            if (!step() || (toContradiction && wave.lastEvent === WFC_EVENT.contradiction)) {
                break
            }
        }
    }
    jumpTo()

    // ----- Camera: looking down on the town, turning slowly -----
    const orbit = new OrbitRig()
    orbit.target.set(middle, 0, middle)
    orbit.distanceM = 100 / Math.min(1, gfx.aspect) ** 0.45
    orbit.pitchRad = 0.95
    orbit.yawRad = 0.5
    orbit.minDistanceM = 20
    orbit.maxDistanceM = 220
    orbit.minPitchRad = 0.3
    orbit.autoRotateRadPerS = ctx.mode === 'shot' ? 0 : 0.05
    ctx.bindPose(
        'cam',
        6,
        () => orbit.getPose(),
        (pose) => orbit.setPose(pose),
    )

    // ----- HUD -----
    const decidedHud = hud.headline('cells decided')
    const contradictionsHud = hud.counter('contradictions', 'contradictions met')
    const backtracksHud = hud.counter('backtracks', 'decisions undone')
    const holesHud = hud.counter('holes', 'holes left')
    const restartsHud = hud.counter('restarts', 'fresh starts')
    const decisionsHud = hud.counter('decisions', 'decisions')
    const optionsHud = hud.counter('optionsLeft', 'options left, all cells')
    const piecesHud = hud.counter('pieces', 'kit pieces')

    ctx.lesson.setSteps(
        createLesson({
            lensOn: () => ctx.lens.mode.value !== 'off',
            contradictions: () => wave.stats.contradictions,
            backtracking: () => backtracking.value,
            holes: () => wave.holes(),
            random: () => pick.value === 'random',
        }),
    )

    return {
        update(dtS) {
            if (!ctx.params.bool('run')) {
                return
            }
            if (wave.finished) {
                // Played by itself, a finished town stands for a while and then the next one starts.
                if (ctx.mode !== 'exhibit' && ctx.clock.timeS - finishedAtS > ADMIRE_S) {
                    ctx.params.set('town', ctx.params.number('town') + 1)
                    restart()
                }
                return
            }
            budget += (SPEED_STEPS[speed.value] ?? DEFAULT_SPEED) * dtS
            while (budget >= 1) {
                budget -= 1
                if (!step()) {
                    break
                }
            }
        },

        frame(dtS) {
            orbit.update(ctx.intents, dtS)
            const cull = gfx.cameras.cull
            orbit.apply(cull)
            // Planes and fog follow the distance: a portrait screen backs the camera off a long way.
            const far = orbit.distanceM * 3 + 200
            if (cull.far !== far) {
                cull.near = Math.max(0.5, orbit.distanceM * 0.02)
                cull.far = far
                cull.updateProjectionMatrix()
            }
            gfx.view.fogNearM = orbit.distanceM * 1.5
            gfx.view.fogFarM = orbit.distanceM * 2.8
            gfx.cameras.update()

            const pieces = scene.sync(wave, ctx.clock.timeS)

            // ----- X-ray -----
            drawHoles(gfx.debug, wave, TOWN_CELLS)
            // A capture that stops at a contradiction keeps it lit.
            if (flashCell >= 0 && (ctx.clock.timeS < flashUntilS || ctx.params.bool('cx'))) {
                drawFlash(gfx.debug, wave, TOWN_CELLS, flashCell, flashStep)
            }
            if (ctx.lens.mode.value !== 'off') {
                drawOptionLabels(gfx.debugLens, wave, TOWN_CELLS)
            }

            // ----- HUD -----
            let optionsLeft = 0
            for (const left of wave.options) {
                optionsLeft += left > 1 ? left : 0
            }
            decidedHud.set(wave.decided(), total)
            contradictionsHud.set(wave.stats.contradictions)
            backtracksHud.set(wave.stats.backtracks)
            holesHud.set(wave.holes())
            restartsHud.set(wave.stats.restarts)
            decisionsHud.set(wave.stats.decisions)
            optionsHud.set(optionsLeft)
            piecesHud.set(pieces)
        },

        dispose() {
            scene.dispose()
        },
    }
}

export const exhibit = defineExhibit({
    meta: catalogueEntry('56-tiles-that-fit'),
    shots: {
        // A finished town, every rule kept.
        hook: { query: 'at=100000', frames: 12 },
        // Part-way: under the Lens, the frontier cools toward blue and the rest is still red.
        lens: { query: 'at=60&lens=full', frames: 12 },
        // The first contradiction, caught: the red cross, and in magenta the cells the backtrack gave back.
        flash: { query: 'cx=1&lens=full', frames: 12 },
        // Break it: no backtracking. The same town, with holes where contradictions were left.
        broken: { query: 'at=100000&bt=0', frames: 12 },
        // And choosing cells at random: many more holes.
        random: { query: 'at=100000&bt=0&pick=random', frames: 12 },
    },
    clip: {
        query: 'lens=off',
        beats: [{ atS: 3.5, query: 'lens=full', label: 'Lens: what each cell may be' }],
        seconds: 7,
    },
    mount,
})
