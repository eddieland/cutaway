import { OrbitRig } from '@cutaway/gfx'
import { catalogueEntry, defineExhibit } from '@cutaway/kit'
import type { ExhibitContext, ExhibitInstance } from '@cutaway/kit'

import { createLesson } from './lesson.ts'
import { buildSandScene } from './scene.ts'
import { CELL_M, createSandTable, moveBall, setRepose, tick, totalGrains } from './technique.ts'
import { TRACKS, advance, isTrack, trackPoint } from './tracks.ts'
import type { Track, TrackPoint } from './tracks.ts'
import { drawWork } from './xray.ts'

/** Ticks the ball runs before the first frame, so the hook opens on a pattern half drawn. */
const OPENING_TICKS = 2400
const REPOSE_DEFAULT_DEG = 34
/** Further than this from where the track says it should be, the ball drives straight there first. */
const ON_TRACK_CELLS = 1.5
const TRACK_LABELS: Readonly<Record<Track, string>> = { star: 'Star', rose: 'Rose', spiral: 'Spiral' }

function mount(ctx: ExhibitContext): ExhibitInstance {
    const { gfx, panel, hud } = ctx
    const hero = ctx.mode === 'hero'

    // ----- Controls: the break-it switch, the track, and two sliders -----
    const sleeping = panel.toggle({ id: 'sleep', label: 'Sleeping sand', value: true, primary: true, breakIt: true })
    const trackChoice = panel.choice({
        id: 'track',
        label: 'Track',
        value: 'star',
        options: TRACKS.map((value) => ({ value, label: TRACK_LABELS[value] })),
        primary: true,
    })
    panel.section('Sand')
    const repose = panel.slider({
        id: 'repose',
        label: 'Angle of repose',
        min: 15,
        max: 50,
        step: 1,
        value: REPOSE_DEFAULT_DEG,
        unit: '°',
    })
    const speed = panel.slider({ id: 'pace', label: 'Ball speed', min: 3, max: 30, step: 1, value: 15, unit: ' cm/s' })

    // ----- The table, with the ball already some way along its track -----
    // The opening runs at the usual angle; a different one from the link is applied on the first live tick, so
    // the link shows the slump happening instead of a table that settled before the first frame.
    const table = createSandTable(ctx.seed, REPOSE_DEFAULT_DEG)
    const point: TrackPoint = { x: 0, y: 0 }
    let track: Track = isTrack(trackChoice.value) ? trackChoice.value : 'star'
    let u = 0
    let reposeDeg = REPOSE_DEFAULT_DEG
    trackPoint(track, u, point)
    moveBall(table, point.x, point.y)
    /** Move the ball one tick's distance: along the track, or towards it after the track has changed. */
    const step = (cells: number): void => {
        trackPoint(track, u, point)
        const dx = point.x - table.ballX
        const dy = point.y - table.ballY
        const off = Math.hypot(dx, dy)
        if (off > ON_TRACK_CELLS) {
            const k = Math.min(1, cells / off)
            moveBall(table, table.ballX + dx * k, table.ballY + dy * k)
            return
        }
        u = advance(track, u, cells)
        trackPoint(track, u, point)
        moveBall(table, point.x, point.y)
    }
    const cellsPerTick = (): number => (speed.value / 100) * (ctx.clock.stepS / CELL_M)
    for (let i = 0; i < OPENING_TICKS; i++) {
        step(cellsPerTick())
        tick(table, true)
    }
    const scene = buildSandScene(gfx, table)
    scene.sync(table, !sleeping.value)
    let syncedTick = table.tick

    // ----- Camera: the whole table, a little from the front. A portrait screen stands further back; on a wide
    // one the panel covers the right, so the table sits left of the middle. -----
    const portrait = gfx.aspect < 1
    const orbit = new OrbitRig()
    orbit.yawRad = 0
    orbit.pitchRad = portrait ? 1.05 : 0.95
    orbit.distanceM = portrait ? 0.62 / (Math.tan((20 * Math.PI) / 180) * gfx.aspect) : 1.65
    orbit.target.set(portrait ? 0 : 0.26, 0, portrait ? 0 : 0.05)
    orbit.minDistanceM = 0.12
    orbit.maxDistanceM = 6
    orbit.minPitchRad = 0.2
    ctx.bindPose(
        'cam',
        6,
        () => orbit.getPose(),
        (pose) => orbit.setPose(pose),
    )
    const cull = gfx.cameras.cull
    cull.fov = 40
    cull.near = 0.01
    cull.far = 30
    cull.updateProjectionMatrix()
    gfx.view.fogNearM = 12
    gfx.view.fogFarM = 24
    gfx.view.observerFogNearM = 12
    gfx.view.observerFogFarM = 24
    gfx.stage.islandRadiusM.value = 1e6

    // ----- HUD -----
    const checkedHud = hud.headline('cells checked this tick')
    const slidingHud = hud.counter('sliding', 'cells sliding')
    const pushedHud = hud.counter('pushed', 'grains pushed by the ball')
    const simMsHud = hud.counter('simMs', 'simulation', 'ms')
    const grainsHud = hud.counter('grains', 'grains on the table')
    let simMsSmoothed = 0
    let frames = 0

    ctx.lesson.setSteps(
        createLesson({
            lensOn: () => ctx.lens.mode.value !== 'off',
            slumped: () => repose.value < REPOSE_DEFAULT_DEG,
            sleeping: () => sleeping.value,
        }),
    )

    return {
        update() {
            if (trackChoice.value !== track && isTrack(trackChoice.value)) {
                track = trackChoice.value
                u = 0
            }
            if (repose.value !== reposeDeg) {
                reposeDeg = repose.value
                setRepose(table, reposeDeg)
            }
            step(cellsPerTick())
            // performance.now() only feeds the HUD. Nothing is scheduled from it.
            const startMs = performance.now()
            tick(table, sleeping.value)
            simMsSmoothed = simMsSmoothed * 0.9 + (performance.now() - startMs) * 0.1
        },

        frame(dtS) {
            if (table.tick !== syncedTick) {
                syncedTick = table.tick
                scene.sync(table, !sleeping.value)
            }

            orbit.autoRotateRadPerS = hero ? 0.05 : 0
            orbit.update(ctx.intents, dtS)
            orbit.apply(cull)
            gfx.cameras.update()

            checkedHud.set(table.checked, table.tableCells)
            slidingHud.set(table.toppled)
            pushedHud.set(table.plowed)
            simMsHud.set(simMsSmoothed)
            // A walk over every cell: twice a second is plenty for a number that should never move.
            if (frames % 30 === 0) {
                grainsHud.set(totalGrains(table))
            }
            frames += 1

            drawWork(gfx, table, sleeping.value)
        },

        dispose() {
            scene.dispose()
        },
    }
}

export const exhibit = defineExhibit({
    meta: catalogueEntry('24-let-it-settle'),
    shots: {
        // The hook: a star half drawn, the ball ploughing on, a few hundred cells checked of over a hundred thousand.
        hook: { query: '', frames: 12 },
        // The reveal: the Lens over the whole table, a green band round the ball and nothing anywhere else.
        lens: { query: 'lens=full', frames: 12 },
        // A low angle of repose wakes every cell; the ridges are still slumping twelve ticks later.
        slump: { query: 'lens=full&repose=18', frames: 12 },
        // Break it: every cell checked every tick. The sand is the same, grain for grain.
        broken: { query: 'sleep=0', frames: 12 },
    },
    clip: {
        query: 'lens=off',
        beats: [{ atS: 3, query: 'lens=full', label: 'Lens: awake cells' }],
        seconds: 7,
    },
    mount,
})
