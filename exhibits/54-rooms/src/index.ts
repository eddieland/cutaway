import { generateDungeon } from '@cutaway/core'
import type { Dungeon } from '@cutaway/core'
import { OrbitRig } from '@cutaway/gfx'
import { catalogueEntry, defineExhibit } from '@cutaway/kit'
import type { ExhibitContext, ExhibitInstance } from '@cutaway/kit'

import { createLesson } from './lesson.ts'
import { buildRoomsScene } from './scene.ts'
import { deadEnds, reachability } from './technique.ts'
import type { Reachability } from './technique.ts'
import { drawReachability, drawRoomGraph, drawSplitTree } from './xray.ts'

const WIDTH_TILES = 48
const HEIGHT_TILES = 48
/** Seconds a dungeon takes to assemble: cuts, then rooms, then corridors. */
const ASSEMBLE_S = 5

function mount(ctx: ExhibitContext): ExhibitInstance {
    const { gfx, panel, hud } = ctx
    const scene = buildRoomsScene(gfx, WIDTH_TILES, HEIGHT_TILES)

    // ----- Controls: the break-it switch, another dungeon, and three design choices -----
    const connect = panel.toggle({ id: 'connect', label: 'Connect', value: true, primary: true, breakIt: true })
    panel.section('Dungeon')
    const seed = panel.slider({ id: 'seed', label: 'Seed', min: 0, max: 99, step: 1, value: 1 })
    panel.button(
        'New',
        () => {
            seed.value = (seed.value + 1) % 100
        },
        { primary: true },
    )
    const depth = panel.slider({ id: 'depth', label: 'Split depth', min: 1, max: 5, step: 1, value: 4 })
    const roomSize = panel.slider({ id: 'room', label: 'Room size', min: 0, max: 1, step: 0.05, value: 0.7 })
    const loopChance = panel.slider({ id: 'loops', label: 'Loop chance', min: 0, max: 1, step: 0.05, value: 0.25 })

    // ----- Camera -----
    const narrow = Math.max(1, 1.15 / gfx.aspect)
    const orbit = new OrbitRig()
    orbit.distanceM = 98 * narrow ** 0.9
    orbit.pitchRad = 0.95
    orbit.minDistanceM = 8
    orbit.maxDistanceM = 320
    orbit.minPitchRad = 0.2
    orbit.autoRotateRadPerS = 0.06
    ctx.bindPose(
        'cam',
        6,
        () => orbit.getPose(),
        (pose) => orbit.setPose(pose),
    )
    const cull = gfx.cameras.cull
    cull.fov = 40
    cull.near = 0.5
    cull.far = 900
    cull.updateProjectionMatrix()
    gfx.view.fogNearM = 500
    gfx.view.fogFarM = 880
    gfx.stage.islandRadiusM.value = 1e6

    // ----- HUD -----
    const reachableHud = hud.headline('rooms reachable')
    const corridorsHud = hud.counter('corridors', 'corridors')
    const loopsHud = hud.counter('loops', 'of them loops')
    const deadEndsHud = hud.counter('deadEnds', 'dead ends')

    ctx.lesson.setSteps(
        createLesson({
            lensOn: () => ctx.lens.mode.value !== 'off',
            connecting: () => connect.value,
            loopChance: () => loopChance.value,
        }),
    )

    let dungeon: Dungeon | null = null
    let reach: Reachability | null = null
    let built = ''
    let shape = ''
    /** 0..1: how far the dungeon on show has assembled. */
    let progress = 1

    return {
        update(dtS) {
            orbit.yawRad += orbit.autoRotateRadPerS * dtS
            progress = Math.min(1, progress + dtS / ASSEMBLE_S)
        },

        frame(dtS) {
            const { intents } = ctx
            // A tap on the floor asks for another dungeon, as the New button does.
            if (intents.tapCount > 0) {
                seed.value = (seed.value + 1) % 100
            }

            // ----- The technique: generate again only when a setting changed -----
            const layout = `${seed.value}/${depth.value}`
            const settings = `${layout}/${roomSize.value}/${loopChance.value}/${connect.value}`
            if (settings !== built) {
                dungeon = generateDungeon({
                    seed: seed.value,
                    width: WIDTH_TILES,
                    height: HEIGHT_TILES,
                    depth: depth.value,
                    roomSize: roomSize.value,
                    loopChance: loopChance.value,
                    connect: connect.value,
                })
                reach = reachability(dungeon)
                // A room the flood never reached is sealed: the scene hatches its floor.
                scene.show(
                    dungeon,
                    reach.reachable.map((flag) => 1 - flag),
                    seed.value,
                )
                // A new seed or depth is a new dungeon and assembles from nothing. The other sliders reshape
                // the one that is there, so it stays standing while they are dragged.
                if (layout !== shape && ctx.mode !== 'shot' && built !== '') {
                    progress = 0
                }
                if (built === '' && ctx.mode !== 'shot') {
                    progress = 0
                }
                built = settings
                shape = layout
                reachableHud.set(reach.count, dungeon.rooms.length)
                corridorsHud.set(dungeon.corridors.length)
                loopsHud.set(dungeon.corridors.filter((corridor) => !corridor.tree).length)
                deadEndsHud.set(deadEnds(dungeon))
            }
            scene.setProgress(progress)

            // ----- Camera -----
            const spin = orbit.autoRotateRadPerS
            orbit.autoRotateRadPerS = 0
            orbit.update(intents, dtS)
            orbit.autoRotateRadPerS = spin
            orbit.apply(cull)
            gfx.cameras.update()

            // ----- X-ray -----
            if (dungeon === null || reach === null) {
                return
            }
            if (progress < 1) {
                // While it assembles the cuts are shown to everyone, one level of the tree at a time.
                drawSplitTree(gfx.debug, dungeon, (Math.min(progress, 0.3) / 0.3) * depth.value)
            } else {
                drawSplitTree(gfx.debugLens, dungeon, depth.value)
                drawRoomGraph(gfx.debugLens, dungeon, reach.reachable)
                drawReachability(gfx.debugLens, dungeon, reach.reachable, true)
                // Sealed rooms are the failure on show: marked in every view, Lens or no Lens.
                drawReachability(gfx.debug, dungeon, reach.reachable, false)
            }
        },

        dispose() {
            scene.dispose()
        },
    }
}

export const exhibit = defineExhibit({
    meta: catalogueEntry('54-rooms'),
    shots: {
        hook: { query: '', frames: 12 },
        // The reveal: the plan under the geometry, on the left of the wipe.
        plan: { query: 'lens=wipe&lx=0.5', frames: 12 },
        // Break it: no connection pass. Only the chance loops are carved.
        broken: { query: 'connect=0', frames: 12 },
        // Play: every possible loop, and so the fewest dead ends.
        loops: { query: 'loops=1&lens=full', frames: 12 },
        deep: { query: 'depth=5&room=0.4&seed=7', frames: 12 },
    },
    clip: {
        query: 'lens=off',
        beats: [{ atS: 3, query: 'lens=wipe&lx=0.5', label: 'Lens: the plan' }],
        seconds: 6,
    },
    mount,
})
