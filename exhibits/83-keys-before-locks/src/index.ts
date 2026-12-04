import { PALETTE, generateDungeon } from '@cutaway/core'
import type { Dungeon } from '@cutaway/core'
import { OrbitRig } from '@cutaway/gfx'
import { catalogEntry, defineExhibit } from '@cutaway/kit'
import type { ExhibitContext, ExhibitInstance } from '@cutaway/kit'

import { Explorer, roomTile } from './explorer.ts'
import { createLesson } from './lesson.ts'
import { buildLevelScene, tileX, tileZ } from './scene.ts'
import { ENTRANCE, MAX_LOCKS, designLevel, locksBefore, locksWalkedRound, solve } from './technique.ts'
import type { Level, Solution } from './technique.ts'
import { drawLevelGraph } from './xray.ts'

/** E54's dungeon at its defaults. */
const WIDTH_TILES = 48
const HEIGHT_TILES = 48
const DEPTH = 4
const ROOM_SIZE = 0.7
/** The headline counts this many dungeons, seeds 1 up, a slice of them a tick. */
const CENSUS = 1000
const CENSUS_PER_TICK = 50
const TILES_PER_S = 11
/** On the gallery's front page the next dungeon comes by itself, this long after the explorer stops. */
const REST_S = 2.5

function mount(ctx: ExhibitContext): ExhibitInstance {
    const { gfx, panel, hud, intents } = ctx
    const scene = buildLevelScene(gfx, WIDTH_TILES, HEIGHT_TILES)
    const instant = ctx.mode === 'shot'

    // ----- Controls: two break-it switches, another dungeon, and two design choices -----
    const inOrder = panel.toggle({ id: 'order', label: 'Keys in order', value: true, primary: true, breakIt: true })
    const seed = panel.slider({ id: 'seed', label: 'Seed', min: 0, max: 99, step: 1, value: 1 })
    panel.button(
        'New',
        () => {
            seed.value = (seed.value + 1) % 100
        },
        { primary: true },
    )
    panel.section('Level')
    const onBridges = panel.toggle({ id: 'bridges', label: 'Locks on bridges', value: true, breakIt: true })
    const locks = panel.slider({ id: 'locks', label: 'Locks', min: 1, max: MAX_LOCKS, step: 1, value: MAX_LOCKS })
    const loopChance = panel.slider({ id: 'loops', label: 'Loop chance', min: 0, max: 1, step: 0.05, value: 0.25 })

    // ----- Camera: E54's -----
    const narrow = Math.max(1, 1.15 / gfx.aspect)
    const orbit = new OrbitRig()
    orbit.distanceM = 98 * narrow ** 0.9
    orbit.pitchRad = 0.95
    orbit.minDistanceM = 8
    orbit.maxDistanceM = 320
    orbit.minPitchRad = 0.2
    orbit.autoRotateRadPerS = 0.05
    ctx.bindPose(
        'cam',
        6,
        () => orbit.getPose(),
        (pose) => {
            orbit.setPose(pose)
        },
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
    const finishedHud = hud.headline('dungeons that can be finished')
    const placedHud = hud.counter('placed', 'locks placed')
    const bridgesHud = hud.counter('bridges', 'corridors that can hold one')
    const roundHud = hud.counter('round', 'locks that can be walked round')
    const sealedHud = hud.counter('sealed', 'rooms out of reach')
    const statesHud = hud.counter('states', 'states the solver walked')

    ctx.lesson.setSteps(
        createLesson({
            lensOn: () => ctx.lens.mode.value !== 'off',
            keysInOrder: () => inOrder.value,
            locksOnBridges: () => onBridges.value,
        }),
    )

    const explorer = new Explorer(WIDTH_TILES, HEIGHT_TILES)
    const bands = new Int32Array(64)
    let dungeon: Dungeon | null = null
    let level: Level | null = null
    let solution: Solution | null = null
    let built = ''
    let rules = ''
    let censusDone = 0
    let censusFinished = 0
    let restedS = 0

    const dungeonOf = (dungeonSeed: number): Dungeon =>
        generateDungeon({
            seed: dungeonSeed,
            width: WIDTH_TILES,
            height: HEIGHT_TILES,
            depth: DEPTH,
            roomSize: ROOM_SIZE,
            loopChance: loopChance.value,
            connect: true,
        })
    const levelOf = (of: Dungeon, levelSeed: number): Level =>
        designLevel(of, {
            seed: levelSeed,
            locks: locks.value,
            keysInOrder: inOrder.value,
            locksOnBridges: onBridges.value,
        })

    /** The headline: the same rules over a thousand dungeons, a slice at a time. */
    const count = (many: number): void => {
        for (let n = 0; n < many && censusDone < CENSUS; n++) {
            censusDone += 1
            const one = dungeonOf(censusDone)
            censusFinished += solve(one, levelOf(one, censusDone)).finishable ? 1 : 0
        }
    }

    /** Design the level again when a setting changed. */
    const refresh = (): void => {
        const settings = `${loopChance.value}/${locks.value}/${inOrder.value}/${onBridges.value}`
        if (settings !== rules) {
            rules = settings
            censusDone = 0
            censusFinished = 0
        }
        if (`${seed.value}/${settings}` === built) {
            return
        }
        built = `${seed.value}/${settings}`
        dungeon = dungeonOf(seed.value)
        level = levelOf(dungeon, seed.value)
        solution = solve(dungeon, level)
        locksBefore(dungeon, level, bands)
        scene.show(
            dungeon,
            level,
            solution.reachable.map((flag) => 1 - flag),
        )
        explorer.enter(dungeon, level)
        restedS = 0
        placedHud.set(level.lockCount)
        bridgesHud.set(level.bridges)
        roundHud.set(locksWalkedRound(dungeon, level))
        sealedHud.set(dungeon.rooms.length - solution.reachable.reduce((sum, flag) => sum + flag, 0))
        statesHud.set(solution.states)
    }

    return {
        update(dtS) {
            refresh()
            count(instant ? CENSUS : CENSUS_PER_TICK)
            if (instant) {
                return
            }
            orbit.yawRad += orbit.autoRotateRadPerS * dtS
            explorer.walk(TILES_PER_S * dtS)
            restedS = explorer.resting ? restedS + dtS : 0
            if (ctx.mode === 'hero' && restedS > REST_S) {
                seed.value = (seed.value + 1) % 100
            }
        },

        frame(dtS) {
            // A tap on the floor asks for another dungeon, as the New button does.
            if (intents.tapCount > 0 && ctx.mode === 'exhibit') {
                seed.value = (seed.value + 1) % 100
            }
            refresh()
            finishedHud.set(censusFinished, censusDone)

            const spin = orbit.autoRotateRadPerS
            orbit.autoRotateRadPerS = 0
            orbit.update(intents, dtS)
            orbit.autoRotateRadPerS = spin
            orbit.apply(cull)
            gfx.cameras.update()

            if (dungeon === null || level === null || solution === null) {
                return
            }
            scene.place(dungeon, level, explorer, ctx.clock.timeS)

            // ----- X-ray: where the level starts and ends, for everyone; its graph, under the Lens -----
            const from = roomTile(dungeon, ENTRANCE, 0)
            const to = roomTile(dungeon, level.exit, 0)
            const ended = solution.finishable ? PALETTE.drawn.hex : PALETTE.regionSealed.hex
            gfx.debug.label('in', tileX(dungeon, from), 3.4, tileZ(dungeon, from), PALETTE.ink.hex)
            gfx.debug.label(
                solution.finishable ? 'out' : 'out: never reached',
                tileX(dungeon, to),
                3.4,
                tileZ(dungeon, to),
                ended,
            )
            if (explorer.errand.kind === 'stuck') {
                const x = tileX(dungeon, 0) + explorer.x
                const z = tileZ(dungeon, 0) + explorer.z
                gfx.debug.label('stuck: nothing left to fetch', x, 4.6, z, PALETTE.regionSealed.hex)
            }
            drawLevelGraph(gfx.debugLens, dungeon, level, bands, solution.reachable)
        },

        dispose() {
            scene.dispose()
        },
    }
}

export const exhibit = defineExhibit({
    meta: catalogEntry('83-keys-before-locks'),
    shots: {
        hook: { query: 'lens=off', frames: 12 },
        // The reveal: the level as its graph, rooms ringed by the doors before them.
        graph: { query: 'lens=full', frames: 12 },
        // Break it: keys in any room. Seed 2 has one behind its own door.
        anywhere: { query: 'lens=off&order=0&seed=2', frames: 12 },
        // Break it, second switch: locks on any corridor of the route, where loops let them be walked round.
        round: { query: 'lens=full&bridges=0&seed=3', frames: 12 },
        // Play: more loops, fewer corridors that can hold a lock.
        loops: { query: 'lens=full&loops=0.5', frames: 12 },
    },
    clip: {
        query: 'lens=off',
        beats: [
            { atS: 4, query: 'lens=full', label: 'Lens: the graph' },
            { atS: 6.5, query: 'lens=off&order=0&seed=2', label: 'Keys anywhere' },
        ],
        seconds: 9,
    },
    mount,
})
