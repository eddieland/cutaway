import { Vector3 } from 'three'
import type { PerspectiveCamera } from 'three'

import { PALETTE } from '@cutaway/core'
import { OrbitRig } from '@cutaway/gfx'
import type { DebugDraw } from '@cutaway/gfx'
import { catalogEntry, defineExhibit } from '@cutaway/kit'
import type { ExhibitContext, ExhibitInstance } from '@cutaway/kit'

import { createLesson } from './lesson.ts'
import { LivePark } from './park.ts'
import type { MakeTile } from './park.ts'
import { buildParkScene } from './scene.ts'
import {
    CELL_M,
    MAX_PASSES,
    RADIUS_STEPS,
    TILE,
    TILE_CELLS,
    createTile,
    dartTile,
    keptShare,
    rankedTile,
    thresholdTile,
} from './technique.ts'
import type { ParkSettings } from './technique.ts'

const TILE_M = TILE * CELL_M
/** The disk of live tiles: 253 of them, 64,768 candidates, about 16,400 kept at the defaults. */
const RADIUS_TILES = 9
const MAX_OBJECTS = 40_000
/** How far the focus may go, in tiles each way. */
const ROAM_TILES = 200
/** Tiles made per frame while the park arrives. The whole disk takes about a second. */
const TILES_PER_FRAME = 5
/**
 * The hook walks a loop by itself, so tiles are always being forgotten and made again, and each lap reaches them
 * from another side than the one they were first made from. Out and back along one line would not do: darts
 * thrown in the same order land the same.
 */
const LOOP_RADIUS_M = 160
const LOOP_PERIOD_S = 45
/** Under the Lens, candidates this near its center get their disk drawn. */
const LENS_REACH_M = 9

/** Where the hook's walk is at a time: round a circle that starts and ends at the origin. */
function walkTo(timeS: number, target: Vector3): void {
    const angle = (timeS / LOOP_PERIOD_S) * Math.PI * 2
    target.x = LOOP_RADIUS_M * (1 - Math.cos(angle))
    target.z = LOOP_RADIUS_M * Math.sin(angle)
}

const ray = new Vector3()

/** Where a point on screen meets the ground, into `out` as (x, z) meters. False when the ray never comes down. */
function groundUnder(camera: PerspectiveCamera, ndcX: number, ndcY: number, out: Float32Array): boolean {
    ray.set(ndcX, ndcY, 0.5).unproject(camera).sub(camera.position)
    if (ray.y >= -1e-6) {
        return false
    }
    const t = -camera.position.y / ray.y
    out[0] = camera.position.x + ray.x * t
    out[1] = camera.position.z + ray.z * t
    return true
}

/**
 * Under the Lens: every candidate's disk, half the radius wide, so two disks overlap exactly when their points are
 * too close. Kept ones are green; one with a neighbor inside the radius is red. A candidate that lost is a violet
 * ghost with a line to the rival that outranked it.
 */
function drawDisks(debug: DebugDraw, park: LivePark, centerX: number, centerZ: number, radiusM: number): void {
    const half = radiusM / 2
    for (const { tile, tx, tz } of park.live.values()) {
        const middleX = (tx + 0.5) * TILE_M
        const middleZ = (tz + 0.5) * TILE_M
        if (
            Math.abs(middleX - centerX) > LENS_REACH_M + TILE_M ||
            Math.abs(middleZ - centerZ) > LENS_REACH_M + TILE_M
        ) {
            continue
        }
        for (let n = 0; n < TILE_CELLS; n++) {
            const x = tile.x[n] ?? 0
            const z = tile.z[n] ?? 0
            if ((x - centerX) ** 2 + (z - centerZ) ** 2 > LENS_REACH_M ** 2) {
                continue
            }
            if (tile.kept[n] === 1) {
                // Too close to another kept point, in this tile at least: the threshold park's failure.
                let crowded = false
                for (let m = 0; m < TILE_CELLS && !crowded; m++) {
                    const near = ((tile.x[m] ?? 0) - x) ** 2 + ((tile.z[m] ?? 0) - z) ** 2 < radiusM * radiusM
                    crowded = m !== n && tile.kept[m] === 1 && near
                }
                const hex = crowded ? PALETTE.regionSealed.hex : PALETTE.drawn.hex
                debug.circle(x, 0.06, z, half, 1, 0, 0, 0, 0, 1, hex, 20)
            } else if (!Number.isNaN(tile.rivalX[n] ?? Number.NaN)) {
                debug.circle(x, 0.05, z, half, 1, 0, 0, 0, 0, 1, PALETTE.rejectedDistance.hex, 10)
                debug.line(
                    x,
                    0.05,
                    z,
                    tile.rivalX[n] ?? x,
                    0.05,
                    tile.rivalZ[n] ?? z,
                    PALETTE.rejectedDistance.hex,
                    true,
                )
            }
        }
    }
}

function mount(ctx: ExhibitContext): ExhibitInstance {
    const { gfx, panel, hud } = ctx
    const shot = ctx.mode === 'shot'

    const park = new LivePark(RADIUS_TILES)
    const scene = buildParkScene(gfx, MAX_OBJECTS)
    const scratch = createTile()

    // ----- Controls: two break-it switches, two sliders to play with -----
    const spacing = panel.toggle({
        id: 'space',
        label: 'Keep their distance',
        value: true,
        primary: true,
        breakIt: true,
    })
    panel.section('Scatter')
    const ranked = panel.toggle({ id: 'ranked', label: 'Ranked by hash', value: true, breakIt: true })
    const radius = panel.slider({
        id: 'radius',
        label: 'Radius',
        min: 0,
        max: RADIUS_STEPS.length - 1,
        step: 1,
        value: RADIUS_STEPS.indexOf(2),
        format: (at) => `${RADIUS_STEPS[at] ?? 2} m`,
    })
    const passes = panel.slider({ id: 'passes', label: 'Passes', min: 1, max: MAX_PASSES, step: 1, value: MAX_PASSES })
    const seed = panel.slider({ id: 'seed', label: 'Seed', min: 0, max: 99, step: 1, value: 1 })
    const passesAtMount = passes.value

    // ----- The three ways to make a tile -----
    let settings: ParkSettings = { seed: 0, radiusM: 2, passes: 1 }
    let share = 0
    const make: MakeTile = (tx, tz, around, out) => {
        if (!spacing.value) {
            thresholdTile(settings, share, tx, tz, out)
        } else if (ranked.value) {
            rankedTile(settings, tx, tz, out)
        } else {
            dartTile(settings, tx, tz, around, out)
        }
    }
    let startAgain = true
    const restart = (): void => {
        startAgain = true
    }
    for (const control of [spacing, ranked]) {
        control.onChange(restart)
    }
    for (const control of [radius, passes, seed]) {
        control.onChange(restart)
    }

    // ----- Camera: an orbit whose target is the focus the park is made around -----
    const narrow = Math.max(1, 1.2 / gfx.aspect)
    const orbit = new OrbitRig()
    orbit.distanceM = 135 * narrow ** 0.6
    orbit.pitchRad = 0.5
    orbit.minDistanceM = 8
    orbit.maxDistanceM = 700
    orbit.minPitchRad = 0.12
    orbit.autoRotateRadPerS = 0.04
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
    cull.far = 1400
    cull.updateProjectionMatrix()
    gfx.view.fogNearM = 500
    gfx.view.fogFarM = 1100

    // ----- HUD -----
    const closestHud = hud.headline('closest pair, m')
    const objectsHud = hud.counter('objects', 'objects')
    const crowdedHud = hud.counter('crowded', 'with a neighbor inside the radius', '%')
    const againHud = hud.counter('seenAgain', 'tiles made again')
    const matchesHud = hud.counter('matches', 'match first visit', '%')
    const tileHud = hud.counter('tileMs', 'last tile', 'ms')

    ctx.lesson.setSteps(
        createLesson({
            lensOn: () => ctx.lens.mode.value !== 'off',
            spacing: () => spacing.value,
            ranked: () => ranked.value,
            passesMoved: () => passes.value !== passesAtMount,
        }),
    )

    let tileMs = 0
    const underLens = new Float32Array(2)

    const visit = (budget: number): boolean => {
        if (startAgain) {
            startAgain = false
            settings = { seed: seed.value, radiusM: RADIUS_STEPS[radius.value] ?? 2, passes: passes.value }
            // The threshold park keeps the same share of candidates as the ranked one would, so they can be compared.
            share = keptShare(settings, scratch)
            park.reset()
        }
        const focusX = Math.floor(orbit.target.x / TILE_M)
        const focusZ = Math.floor(orbit.target.z / TILE_M)
        // performance.now() only measures, for the HUD. Nothing is scheduled from it.
        const startMs = performance.now()
        const before = park.live.size
        const changed = park.visit(focusX, focusZ, budget, make)
        if (park.live.size > before) {
            tileMs = (performance.now() - startMs) / (park.live.size - before)
        }
        return changed
    }

    if (shot && pilot.on) {
        // A capture cannot wait for the hook's walk, so it is played here, before the first frame: once round
        // the loop. What the shot then shows has been left and returned to.
        for (let t = 0; t <= LOOP_PERIOD_S; t += 1 / 20) {
            walkTo(t, orbit.target)
            visit(Infinity)
        }
    }

    let stale = true

    return {
        update(dtS) {
            if (pilot.on && !shot) {
                walkTo(ctx.clock.timeS, orbit.target)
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
            const roamM = ROAM_TILES * TILE_M
            orbit.target.x = Math.min(roamM, Math.max(-roamM, orbit.target.x))
            orbit.target.z = Math.min(roamM, Math.max(-roamM, orbit.target.z))
            orbit.target.y = 0
            orbit.apply(cull)
            gfx.cameras.update()

            // ----- The technique: make the tiles the disk has reached, forget the ones it left -----
            if (visit(shot ? Infinity : TILES_PER_FRAME) || stale) {
                stale = false
                scene.sync(park)
            }
            const focusX = Math.floor(orbit.target.x / TILE_M)
            const focusZ = Math.floor(orbit.target.z / TILE_M)
            scene.setIsland((focusX + 0.5) * TILE_M, (focusZ + 0.5) * TILE_M, (park.frontierTiles + 0.5) * TILE_M)

            closestHud.set(Number.isFinite(park.closestM) ? park.closestM : 0)
            objectsHud.set(park.objects)
            crowdedHud.set(park.objects === 0 ? 0 : (park.crowded / park.objects) * 100)
            againHud.set(park.seenAgain)
            matchesHud.set(park.seenAgain === 0 ? 100 : (park.matching / park.seenAgain) * 100)
            tileHud.set(tileMs)

            // ----- X-ray: the contest, round the Lens's center -----
            if (ctx.lens.mode.value !== 'off') {
                const canvas = gfx.renderer.domElement
                const ndcX = (ctx.lens.xCss / canvas.clientWidth) * 2 - 1
                const ndcY = 1 - (ctx.lens.yCss / canvas.clientHeight) * 2
                if (groundUnder(cull, ndcX, ndcY, underLens)) {
                    drawDisks(gfx.debugLens, park, underLens[0] ?? 0, underLens[1] ?? 0, settings.radiusM)
                }
            }
        },

        dispose() {
            scene.dispose()
        },
    }
}

export const exhibit = defineExhibit({
    meta: catalogEntry('80-elbow-room'),
    shots: {
        // The park after the hook's walk out and back: no pair under the radius, and every returning tile matches.
        hook: { query: '', frames: 12 },
        // Close in with the Lens: every candidate's disk, the losers as ghosts with a line to their rival.
        lens: { query: 'lens=circle&lensr=230&lx=0.5&ly=0.5&cam=0_0_0_0.6_0.9_26', frames: 12 },
        // Break it: a plain threshold at the same count. Clumps, and a closest pair of centimeters.
        clumps: { query: 'space=0', frames: 12 },
        // Break it, the textbook cure: darts in arrival order. The spacing holds; the park moved while we were away.
        darts: { query: 'ranked=0', frames: 12 },
        // One pass: gaps where a loser's rival lost too.
        onepass: { query: 'passes=1', frames: 12 },
    },
    clip: {
        query: 'lens=off',
        beats: [{ atS: 4, query: 'lens=circle&lensr=150&lx=0.5&ly=0.55', label: 'Lens: who outranked whom' }],
        seconds: 7,
    },
    mount,
})
