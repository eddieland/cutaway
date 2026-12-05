import { ISLAND_CELLS, ISLAND_SIDE, PALETTE, createDrainage, drain, fillIslandHeights } from '@cutaway/core'
import { OrbitRig, screenRay } from '@cutaway/gfx'
import { catalogEntry, defineExhibit } from '@cutaway/kit'
import type { ExhibitContext, ExhibitInstance } from '@cutaway/kit'

import { createLesson } from './lesson.ts'
import { MAX_VILLAGES, RoadNetwork, markKinds, startingVillages } from './network.ts'
import { ISLAND_RADIUS_M, buildRoadScene, cellX, cellZ } from './scene.ts'
import { gradeGround } from './technique.ts'
import type { RoadPrices } from './technique.ts'

/** E6.11's island at its defaults: the sea, and how many cells' rain make a river. */
const SEA_M = -1
const RIVER_AT = 100
/** A ford costs what 30 m of level road does. */
const TOLL_M = 30
/** Cells the search may settle in one tick: a road takes a fraction of a second to find, and can be watched. */
const CELLS_PER_TICK = 400

function mount(ctx: ExhibitContext): ExhibitInstance {
    const { gfx, panel, hud, intents } = ctx
    const scene = buildRoadScene(gfx)
    const instant = ctx.mode === 'shot'

    // ----- Controls: two break-it switches, two sliders to play with, and the seed -----
    const slope = panel.toggle({ id: 'slope', label: 'Price on slope', value: true, primary: true, breakIt: true })
    panel.button('Start over', () => {
        startOver()
    })
    panel.section('Prices')
    const share = panel.toggle({ id: 'share', label: 'Share roads', value: true, breakIt: true })
    const price = panel.slider({ id: 'price', label: 'Price of slope', min: 1, max: 8, step: 1, value: 4 })
    const discount = panel.slider({
        id: 'discount',
        label: 'Built road costs',
        min: 0.1,
        max: 0.9,
        step: 0.1,
        value: 0.2,
        format: (share01) => `${Math.round(share01 * 100)}%`,
    })
    panel.section('Island')
    const seed = panel.slider({ id: 'seed', label: 'Seed', min: 0, max: 99, step: 1, value: 1 })

    // ----- Camera: E6.2's -----
    const narrow = Math.max(1, 1.2 / gfx.aspect)
    const orbit = new OrbitRig()
    orbit.pitchRad = 0.62
    orbit.minDistanceM = 20
    orbit.maxDistanceM = 700
    orbit.autoRotateRadPerS = 0.05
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
    const steepestHud = hud.headline('steepest stretch, %')
    const roadHud = hud.counter('road', 'road built', 'm')
    const villagesHud = hud.counter('villages', 'villages')
    const fordsHud = hud.counter('fords', 'river crossings')
    const searchedHud = hud.counter('searched', 'cells searched')

    let founded = false
    ctx.lesson.setSteps(
        createLesson({
            founded: () => founded,
            lensOn: () => ctx.lens.mode.value !== 'off',
            slope: () => slope.value,
            share: () => share.value,
        }),
    )

    const heights = new Float32Array(ISLAND_CELLS)
    const ground = new Float32Array(ISLAND_CELLS)
    const kinds = new Uint8Array(ISLAND_CELLS)
    const drainage = createDrainage()
    const network = new RoadNetwork(ISLAND_SIDE)
    const starting = new Int32Array(MAX_VILLAGES)
    const sight = new Float32Array(6)
    const prices: RoadPrices = { slope: 4, tollM: TOLL_M, roadShare: 0.2 }
    let islandSeed = -1
    let priced = ''
    /** What the picture last showed, to draw again only when the network moved on. */
    let shown = ''

    function startOver(): void {
        network.reset(false)
        const count = startingVillages(islandSeed, ground, kinds, ISLAND_SIDE, ISLAND_RADIUS_M * 0.85, starting)
        for (let n = 0; n < count; n++) {
            network.found(kinds, starting[n] ?? 0)
        }
    }

    /** What the controls changed since last tick: a new island, or new prices for the same villages. */
    const refresh = (): void => {
        if (seed.value !== islandSeed) {
            islandSeed = seed.value
            fillIslandHeights(islandSeed, heights)
            drain(heights, SEA_M, true, drainage)
            // Roads are graded: the search reads ground worn smooth over a cell each way.
            gradeGround(heights, ISLAND_SIDE, 1, ground)
            markKinds(heights, drainage, SEA_M, RIVER_AT, kinds)
            scene.setIsland(heights, drainage, SEA_M, RIVER_AT)
            startOver()
        }
        const settings = `${slope.value}/${share.value}/${price.value}/${discount.value}`
        if (settings !== priced) {
            prices.slope = slope.value ? price.value : 0
            prices.roadShare = share.value ? discount.value : 1
            if (priced !== '') {
                network.reset(true)
            }
            priced = settings
        }
    }

    return {
        update() {
            refresh()
            if (instant) {
                network.settle(ground, kinds, prices)
            } else {
                network.tick(ground, kinds, prices, CELLS_PER_TICK)
            }
            orbit.yawRad += instant ? 0 : orbit.autoRotateRadPerS / 60
        },

        frame(dtS) {
            refresh()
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
                const cell = scene.pick(heights, SEA_M, sight)
                founded ||= cell !== -1 && network.found(kinds, cell)
            }

            const { search } = network
            const state = `${network.villageCount}/${network.segmentCount}/${network.lastPathLength}/${search.searched}`
            if (state !== shown) {
                shown = state
                scene.setNetwork(network, heights)
                scene.setRipple(search)
            }

            steepestHud.set(network.steepest * 100)
            roadHud.set(Math.round(network.lengthM))
            villagesHud.set(network.villageCount)
            fordsHud.set(network.crossings)
            searchedHud.set(network.searched)

            // ----- X-ray: where the search under way started, and where it is going -----
            const goal = network.goalVillage
            if (goal !== -1) {
                const from = network.villages[network.villageCount - 1] ?? 0
                const to = network.villages[goal] ?? 0
                for (const cell of [from, to]) {
                    const y = (heights[cell] ?? 0) + 0.6
                    gfx.debugLens.circle(cellX(cell), y, cellZ(cell), 3.5, 1, 0, 0, 0, 0, 1, PALETTE.ink.hex)
                }
            }
        },

        dispose() {
            scene.dispose()
        },
    }
}

export const exhibit = defineExhibit({
    meta: catalogEntry('switchbacks'),
    shots: {
        hook: { query: 'lens=off', frames: 12 },
        // The reveal: the cost so far of the last search as bands, and the road it found, bold.
        lens: { query: 'lens=wipe&lx=0.55', frames: 12 },
        // Break it: slope is free, and every road is a straight line over whatever is in the way.
        straight: { query: 'lens=off&slope=0', frames: 12 },
        // Break it, second switch: no discount on built road, so every pair of villages has a road of its own.
        apart: { query: 'lens=off&share=0', frames: 12 },
        // Play: slope twice as dear, built road half price.
        play: { query: 'lens=off&price=8&discount=0.5', frames: 12 },
    },
    clip: {
        query: 'lens=off',
        beats: [
            { atS: 2.5, query: 'slope=0', label: 'Slope is free' },
            { atS: 4.5, query: 'slope=1&lens=full', label: 'The search, under the Lens' },
        ],
        seconds: 7,
    },
    mount,
})
