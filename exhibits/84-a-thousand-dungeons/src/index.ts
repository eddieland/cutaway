import { PALETTE } from '@cutaway/core'
import { OrbitRig, screenRay } from '@cutaway/gfx'
import { catalogEntry, defineExhibit } from '@cutaway/kit'
import type { ExhibitContext, ExhibitInstance } from '@cutaway/kit'

import { createLesson } from './lesson.ts'
import { CARD_M, CHART_BASE_M, CHART_PITCH_M, buildFloorScene, chartX, chartY } from './scene.ts'
import { BINS_ACROSS, BINS_UP, Floor, PLANS, binUp, farthestOfBin, seedOf } from './technique.ts'

/** Plans made in one tick: the floor fills in a sixth of a second, and a dragged slider stays smooth. */
const PLANS_PER_TICK = 128
const DEFAULT_LOOPS = 0.25

function mount(ctx: ExhibitContext): ExhibitInstance {
    const { gfx, panel, hud, intents } = ctx
    const scene = buildFloorScene(gfx)
    const instant = ctx.mode === 'shot'

    // ----- Controls: the reveal, the break-it switch, E54's sliders and the test's line -----
    const sorted = panel.toggle({ id: 'sort', label: 'Sort', value: false, primary: true })
    const test = panel.toggle({ id: 'test', label: 'Test', value: true, primary: true, breakIt: true })
    panel.section('Generator')
    const loops = panel.slider({ id: 'loops', label: 'Loop chance', min: 0, max: 1, step: 0.05, value: DEFAULT_LOOPS })
    const roomSize = panel.slider({ id: 'room', label: 'Room size', min: 0, max: 1, step: 0.05, value: 0.7 })
    const depth = panel.slider({ id: 'depth', label: 'Split depth', min: 2, max: 5, step: 1, value: 4 })
    panel.section('Test')
    const minFar = panel.slider({ id: 'far', label: 'Far room at least', min: 0, max: 10, step: 1, value: 6 })
    // The plan a tap opened. Not a control: the link carries it.
    ctx.params.register({ kind: 'number', id: 'open', value: -1, min: -1, max: PLANS - 1, step: 1 })

    // ----- Camera: over the floor, and round to face the chart when it is sorted -----
    const narrow = Math.max(1, 1.2 / gfx.aspect)
    /** True once the viewer, or a link, has set the camera: then it is left where it was put. */
    let posed = false
    const orbit = new OrbitRig()
    orbit.minDistanceM = 10
    orbit.maxDistanceM = 600
    orbit.minPitchRad = 0.05
    orbit.distanceM = 185 * narrow ** 0.9
    orbit.pitchRad = 0.95
    ctx.bindPose(
        'cam',
        6,
        () => orbit.getPose(),
        (pose) => {
            orbit.setPose(pose)
            posed = true
        },
    )
    const cull = gfx.cameras.cull
    cull.fov = 40
    cull.near = 1
    cull.far = 1500
    cull.updateProjectionMatrix()
    gfx.view.fogNearM = 900
    gfx.view.fogFarM = 1400
    gfx.stage.islandRadiusM.value = 1e6

    // ----- HUD -----
    const unfitHud = hud.headline('unfit plans on the floor')
    const failedHud = hud.counter('failed', 'failed the test at first')
    const againHud = hud.counter('again', 'made again')
    const triesHud = hud.counter('tries', 'most tries for one plan')
    const madeHud = hud.counter('made', 'plans made')
    const workHud = hud.counter('work', 'to make them all', 'ms')

    ctx.lesson.setSteps(
        createLesson({
            sorted: () => sorted.value,
            loopsMoved: () => loops.value !== DEFAULT_LOOPS,
            test: () => test.value,
        }),
    )

    const floor = new Floor()
    const sight = new Float32Array(6)
    const at = new Float32Array(3)
    const labelAt = new Float32Array(3)
    let built = ''
    let workMs = 0
    let mostTries = 0
    /** 0 is the floor and 1 the chart: it glides, except in a capture. */
    let sort = sorted.value ? 1 : 0

    const drawPlan = scene.drawPlan

    /** Start the floor again when a setting changed, and make the next slice of it. */
    const make = (): void => {
        const settings = `${loops.value}/${roomSize.value}/${depth.value}/${minFar.value}/${test.value}`
        if (settings !== built) {
            built = settings
            floor.begin({
                depth: depth.value,
                roomSize: roomSize.value,
                loopChance: loops.value,
                minFarthest: minFar.value,
                test: test.value,
            })
            workMs = 0
        }
        if (floor.made === PLANS) {
            return
        }
        // performance.now() only measures, for the HUD. Nothing is scheduled from it.
        const startMs = performance.now()
        floor.step(instant ? PLANS : PLANS_PER_TICK, drawPlan)
        workMs += performance.now() - startMs
        scene.commit(floor)
        mostTries = floor.made === PLANS ? Math.max(...floor.tries) : mostTries
    }

    return {
        update(dtS) {
            make()
            const target = sorted.value ? 1 : 0
            sort = instant ? target : sort + (target - sort) * Math.min(1, dtS * 3)
        },

        frame(dtS) {
            make()
            unfitHud.set(floor.unfitCount, floor.made)
            failedHud.set(floor.failedFirst)
            againHud.set(floor.madeAgain)
            triesHud.set(mostTries)
            madeHud.set(floor.made)
            workHud.set(Math.round(workMs))
            scene.setSort(sort)

            // ----- Camera -----
            if (!posed) {
                // Down on the floor; level with the chart, and a little to one side so that its stacks show.
                orbit.target.set(sort * 8, sort * 24, -sort * 8)
                orbit.pitchRad = 0.95 - sort * 0.72
                orbit.yawRad = sort * 0.5
                orbit.distanceM = (185 - sort * 95) * narrow ** 0.9
            }
            if (intents.touched) {
                posed = true
            }
            orbit.update(intents, dtS)
            orbit.apply(cull)
            gfx.cameras.update()

            if (intents.tapCount > 0 && ctx.mode === 'exhibit') {
                const canvas = gfx.renderer.domElement
                const ndcX = (intents.tapX / canvas.clientWidth) * 2 - 1
                const ndcY = 1 - (intents.tapY / canvas.clientHeight) * 2
                screenRay(gfx.cameras.view, ndcX, ndcY, sight)
                ctx.params.set('open', scene.pick(sight, sort, floor.made))
            }

            // ----- X-ray: the chart's axes, the test's line, and the plan that is open -----
            const { debug } = gfx
            if (sort > 0.6) {
                const left = chartX(0) - CHART_PITCH_M
                for (let across = 0; across < BINS_ACROSS; across += 2) {
                    debug.label(`${across} dead ends`, chartX(across), CHART_BASE_M - 1.5, 1, PALETTE.ink.hex)
                }
                for (let up = 0; up < BINS_UP; up += 2) {
                    debug.label(`far room ${farthestOfBin(up)} away`, left, chartY(up), 1, PALETTE.ink.hex)
                }
                // The line the cloud is cut by: plans under it fail.
                const cut = chartY(binUp(minFar.value)) - CHART_PITCH_M / 2
                const hex = PALETTE.regionSealed.hex
                debug.line(left, cut, 0.5, chartX(BINS_ACROSS - 1) + CARD_M, cut, 0.5, hex, true)
                debug.label('the test', chartX(BINS_ACROSS - 1) + CARD_M, cut, 0.5, hex)
            }
            const open = floor.made === PLANS ? ctx.params.number('open') : -1
            scene.open(open, sort, labelAt)
            if (open !== -1) {
                scene.cardCenter(open, sort, at)
                const [x = 0, y = 0, z = 0] = at
                const [lx = 0, ly = 0, lz = 0] = labelAt
                debug.line(x, y, z, lx, ly - 1.5, lz, PALETTE.ink.hex)
                const seed = seedOf(open, floor.tries[open] ?? 0)
                const numbers = `${floor.deadEnds[open] ?? 0} dead ends · far room ${floor.farthest[open] ?? 0} away`
                debug.label(`seed ${seed} · ${numbers}`, lx, ly, lz, PALETTE.ink.hex)
            }
        },

        dispose() {
            scene.dispose()
        },
    }
}

export const exhibit = defineExhibit({
    meta: catalogEntry('84-a-thousand-dungeons'),
    shots: {
        hook: { query: 'lens=off', frames: 12 },
        // The reveal: sorted into the chart, with one of the odd ones opened.
        sorted: { query: 'lens=off&sort=1&open=5', frames: 12 },
        // Break it: no test. The plans whose far room is too near stay on the floor, hatched red.
        untested: { query: 'lens=off&test=0', frames: 12 },
        untestedSorted: { query: 'lens=off&test=0&sort=1', frames: 12 },
        // Play: every loop possible, and the whole cloud moves to few dead ends and short walks.
        loops: { query: 'lens=full&sort=1&loops=1&test=0', frames: 12 },
    },
    clip: {
        query: 'lens=off',
        beats: [
            { atS: 2, query: 'sort=1', label: 'Sort' },
            { atS: 4.5, query: 'sort=1&test=0', label: 'Test off' },
            { atS: 6.5, query: 'sort=1&test=0&loops=0.8', label: 'More loops' },
        ],
        seconds: 9,
    },
    mount,
})
