import { OrbitRig } from '@cutaway/gfx'
import { catalogueEntry, defineExhibit } from '@cutaway/kit'
import type { ExhibitContext, ExhibitInstance } from '@cutaway/kit'

import { createLesson } from './lesson.ts'
import { LiveCells } from './live.ts'
import type { FillCell } from './live.ts'
import { CELL_M, buildSeedScene } from './scene.ts'
import { fillCell, fillCellFromStream } from './technique.ts'
import { cellUnderScreenPoint, crossChangedCells, labelCells } from './xray.ts'

/** The disc of live cells: about 25,400 of them, so 20,000 objects at the default density. */
const RADIUS_CELLS = 90
/** The audit covers this many cells each way; the focus is kept inside it. */
const LEDGER_SIDE = 1024
const ROAM_CELLS = LEDGER_SIDE / 2 - RADIUS_CELLS - 2
/** Cells made per frame while the island grows. The whole disc takes about two seconds. */
const CELLS_PER_FRAME = 220
/** The hook wanders out and back by itself, so cells are always being forgotten and made again. */
const SWAY_CELLS = 28
const SWAY_PERIOD_S = 24

function swayAt(timeS: number): number {
    return Math.sin((timeS / SWAY_PERIOD_S) * Math.PI * 2) * SWAY_CELLS * CELL_M
}

function mount(ctx: ExhibitContext): ExhibitInstance {
    const { gfx, panel, hud } = ctx
    const shot = ctx.mode === 'shot'

    const live = new LiveCells(RADIUS_CELLS, LEDGER_SIDE)
    const scene = buildSeedScene(gfx, live.discCells)

    // ----- Controls: one break-it switch, two sliders to play with -----
    const hashing = panel.toggle({
        id: 'hash',
        label: 'Position hash',
        value: true,
        primary: true,
        breakIt: true,
    })
    panel.section('World')
    const seed = panel.slider({ id: 'seed', label: 'Seed', min: 0, max: 99, step: 1, value: 1 })
    const density = panel.slider({ id: 'density', label: 'Density', min: 0.05, max: 1, step: 0.05, value: 0.8 })
    const seedAtMount = seed.value

    // ----- The two ways to fill a cell -----
    let stream = ctx.rng.fork('stream')
    const fromHash: FillCell = (x, z, out) => {
        fillCell(seed.value, x, z, density.value, out)
    }
    const fromStream: FillCell = (_x, _z, out) => {
        fillCellFromStream(stream.next, density.value, out)
    }
    let startAgain = false
    const restart = (): void => {
        startAgain = true
    }
    seed.onChange(restart)
    hashing.onChange(restart)

    // ----- Camera: an orbit whose target is the focus the world is made around -----
    const narrow = Math.max(1, 1.2 / gfx.aspect)
    const orbit = new OrbitRig()
    // Far enough back to see the island's edge: the empty stage around it is part of the picture.
    orbit.distanceM = 250 * narrow ** 0.6
    orbit.pitchRad = 0.62
    orbit.minDistanceM = 5
    orbit.maxDistanceM = 700
    orbit.minPitchRad = 0.12
    orbit.autoRotateRadPerS = 0.05
    // An object, because the pose callback below switches it off and the checker cannot see that happen.
    const pilot = { on: true }
    ctx.bindPose(
        'cam',
        6,
        () => orbit.getPose(),
        (pose) => {
            orbit.setPose(pose)
            pilot.on = false
        },
    )
    ctx.useStick()
    const cull = gfx.cameras.cull
    cull.fov = 40
    cull.near = 0.5
    cull.far = 1200
    cull.updateProjectionMatrix()
    gfx.view.fogNearM = 700
    gfx.view.fogFarM = 1150

    // ----- HUD -----
    const objectsHud = hud.headline('objects')
    const storedHud = hud.counter('stored', 'bytes stored')
    const cellsHud = hud.counter('cells', 'cells live')
    const againHud = hud.counter('seenAgain', 'cells made again')
    const matchesHud = hud.counter('matches', 'match first visit', '%')
    // Nothing about the world is kept: a cell that leaves the disc is gone.
    storedHud.set(0)

    ctx.lesson.setSteps(
        createLesson({
            lensOn: () => ctx.lens.mode.value !== 'off',
            seedChanged: () => seed.value !== seedAtMount,
            hashing: () => hashing.value,
        }),
    )

    let objects = 0
    let focusX = 0
    let focusZ = 0
    const underLens = new Int32Array(2)

    const visit = (budget: number): boolean => {
        focusX = Math.floor(orbit.target.x / CELL_M)
        focusZ = Math.floor(orbit.target.z / CELL_M)
        return live.visit(focusX, focusZ, budget, hashing.value ? fromHash : fromStream)
    }

    if (shot && pilot.on) {
        // A capture cannot wait 24 seconds for the hook's walk, so it is played here, before the first frame:
        // out, back, and out the other way. What the shot then shows has been left and returned to.
        for (let t = 0; t <= SWAY_PERIOD_S; t += 1 / 60) {
            orbit.target.x = swayAt(t)
            visit(Infinity)
        }
    }

    let lastDensity = density.value
    // The instances are written whenever the live cells or the density bar change, and once to begin with.
    let stale = true

    return {
        update(dtS) {
            if (pilot.on && !shot) {
                orbit.target.x = swayAt(ctx.clock.timeS)
            }
            orbit.yawRad += orbit.autoRotateRadPerS * dtS
        },

        frame(dtS) {
            const { intents } = ctx
            if (intents.touched && ctx.mode === 'exhibit') {
                pilot.on = false
            }
            const spin = orbit.autoRotateRadPerS
            orbit.autoRotateRadPerS = 0
            orbit.update(intents, dtS)
            orbit.autoRotateRadPerS = spin
            // The stick walks the focus across the ground, relative to where the camera looks from.
            if (intents.moveX !== 0 || intents.moveY !== 0) {
                const speed = orbit.distanceM * 0.5 * dtS
                const sin = Math.sin(orbit.yawRad)
                const cos = Math.cos(orbit.yawRad)
                orbit.target.x += (cos * intents.moveX - sin * intents.moveY) * speed
                orbit.target.z += (-sin * intents.moveX - cos * intents.moveY) * speed
            }
            const roamM = ROAM_CELLS * CELL_M
            orbit.target.x = Math.min(roamM, Math.max(-roamM, orbit.target.x))
            orbit.target.z = Math.min(roamM, Math.max(-roamM, orbit.target.z))
            orbit.target.y = 0
            orbit.apply(cull)
            gfx.cameras.update()

            // ----- The technique: make the cells the disc has reached, forget the ones it left -----
            if (startAgain) {
                startAgain = false
                live.reset()
                stream = ctx.rng.fork('stream')
            }
            const changed = visit(shot ? Infinity : CELLS_PER_FRAME)
            if (changed || stale || density.value !== lastDensity) {
                stale = false
                lastDensity = density.value
                objects = scene.sync(live, focusX, focusZ, density.value)
            }
            scene.setIsland((focusX + 0.5) * CELL_M, (focusZ + 0.5) * CELL_M, live.frontierCells * CELL_M)

            objectsHud.set(objects)
            cellsHud.set(live.liveCells)
            againHud.set(live.seenAgain)
            matchesHud.set(live.seenAgain === 0 ? 100 : (live.matching / live.seenAgain) * 100)

            // ----- X-ray -----
            crossChangedCells(gfx.debug, live, focusX, focusZ)
            if (ctx.lens.mode.value !== 'off') {
                const canvas = gfx.renderer.domElement
                const ndcX = (ctx.lens.xCss / canvas.clientWidth) * 2 - 1
                const ndcY = 1 - (ctx.lens.yCss / canvas.clientHeight) * 2
                if (cellUnderScreenPoint(cull, ndcX, ndcY, underLens)) {
                    labelCells(gfx.debugLens, live, underLens[0] ?? 0, underLens[1] ?? 0, density.value)
                }
            }
        },

        dispose() {
            scene.dispose()
        },
    }
}

export const exhibit = defineExhibit({
    meta: catalogueEntry('50-seed'),
    shots: {
        // The whole island, after the hook's walk out and back: every returning cell matches.
        hook: { query: '', frames: 12 },
        // Zoomed in with the Lens on: each cell's number over its square.
        lens: { query: 'lens=circle&lensr=200&lx=0.5&ly=0.55&cam=0_0_0_0.6_0.8_14', frames: 12 },
        // Break it: the same walk with one shared stream, and the cells that came back are different.
        broken: { query: 'hash=0', frames: 12 },
        sparse: { query: 'density=0.3', frames: 12 },
    },
    clip: {
        query: 'lens=off',
        beats: [{ atS: 3, query: 'lens=circle&lensr=150&lx=0.5&ly=0.55', label: 'Lens: cell numbers' }],
        seconds: 6,
    },
    mount,
})
