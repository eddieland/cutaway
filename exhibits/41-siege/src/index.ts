import { Vector3 } from 'three'

import { PALETTE } from '@cutaway/core'
import { OrbitRig, loadCrowdKit } from '@cutaway/gfx'
import { catalogueEntry, createWorldStream, defineExhibit } from '@cutaway/kit'
import type { ExhibitContext, ExhibitInstance } from '@cutaway/kit'
import {
    FlowSolver,
    SIEGE_DEFAULT,
    autoBuild,
    createSiege,
    pathSteps,
    sendWave,
    setTowersBlock,
    tickSiege,
    towerPrice,
} from '@cutaway/sim'
import type { Siege } from '@cutaway/sim'

import { createLesson } from './lesson.ts'
import { buildSiegeScene } from './scene.ts'
import { AUTOPLAY_EVERY_TICKS, fastForward, refusalText, stepsUnderFire, tapCell, tracePath } from './technique.ts'
import { createFlashes, drawEnds, drawPath, drawRanges, drawShots, noteShots } from './xray.ts'

/** Seconds a refusal's reason, or a changed path, stays on screen. */
const NOTICE_S = 1.6
/** Seconds a finished game is left standing before a hands-free one starts again. */
const REPLAY_S = 5
/** Seconds a shot's line stays drawn. */
const FLASH_S = 0.12

async function mount(ctx: ExhibitContext): Promise<ExhibitInstance> {
    const { gfx, panel, hud } = ctx
    const handsFree = ctx.mode !== 'exhibit'
    const world = await createWorldStream(ctx)
    const crowdKit = await loadCrowdKit(ctx.assetsUrl, ctx.signal)

    // ----- Controls: the break-it switch, the wave, and a player that needs no hands -----
    const blocking = panel.toggle({ id: 'block', label: 'Towers block', value: true, primary: true, breakIt: true })
    panel.section('Game')
    const autoplay = panel.toggle({ id: 'auto', label: 'Play itself', value: handsFree })
    // A capture asks for a game already this many ticks old, played by the hands-free player.
    ctx.params.register({ kind: 'number', id: 'at', value: 0, min: 0, max: 20_000, step: 1 })

    // ----- The game: all of it is `siege`, and all of its rules are in packages/sim -----
    let siege: Siege = createSiege({ ...SIEGE_DEFAULT, seed: ctx.seed })
    let scratch = new FlowSolver(siege.grid)
    fastForward(siege, scratch, ctx.params.number('at'), ctx.clock.stepS)
    const scene = buildSiegeScene(gfx, world, crowdKit, siege)
    const path = new Int32Array(siege.grid.width * siege.grid.height)
    let pathCells = 0
    let underFire = 0
    let towersShown = -1
    let solvesShown = -1
    let pathShownUntilS = -1
    let lastPathSteps = pathSteps(siege)
    let notice = ''
    let noticeCell = 0
    let noticeUntilS = -1
    let overAtS = -1
    let worldSettled = false
    let pendingS = 0
    const flashes = createFlashes(96)

    const newGame = (): void => {
        siege = createSiege({ ...SIEGE_DEFAULT, seed: ctx.seed })
        scratch = new FlowSolver(siege.grid)
        towersShown = -1
        solvesShown = -1
        overAtS = -1
    }
    panel.button('Send the next wave now', () => sendWave(siege))
    panel.button('New game', newGame)

    // ----- Camera: the board fills the screen; on a portrait screen it is seen end on -----
    const portrait = gfx.aspect < 1
    const orbit = new OrbitRig()
    const centreX = scene.cornerX + scene.widthM / 2
    const centreZ = scene.cornerZ + scene.depthM / 2
    // The HUD covers the top of a portrait screen and the panel the right of a wide one: look past the middle.
    orbit.target.set(centreX + (portrait ? 10 : 11), 0, centreZ + (portrait ? 0 : 2))
    orbit.yawRad = portrait ? -Math.PI / 2 : 0
    orbit.pitchRad = portrait ? 0.98 : 0.92
    orbit.distanceM = portrait ? 74 / gfx.aspect ** 0.55 : Math.max(62, 138 / gfx.aspect)
    orbit.minDistanceM = 10
    orbit.maxDistanceM = 220
    orbit.minPitchRad = 0.3
    ctx.bindPose(
        'cam',
        6,
        () => orbit.getPose(),
        (pose) => orbit.setPose(pose),
    )
    const cull = gfx.cameras.cull
    cull.fov = 40
    cull.near = 0.5
    cull.far = 600
    cull.updateProjectionMatrix()
    // The city fades out a few blocks from the board: the dark stage, with the battle lit in the middle.
    gfx.view.fogNearM = orbit.distanceM + 8
    gfx.view.fogFarM = orbit.distanceM + 52
    gfx.stage.islandRadiusM.value = 1e6

    // ----- HUD -----
    const pathHud = hud.headline('steps from entrance to gate')
    const fireHud = hud.counter('underFire', 'of them under fire')
    const livesHud = hud.counter('lives', 'lives')
    const moneyHud = hud.counter('money', 'bones to spend')
    const waveHud = hud.counter('wave', 'wave, of 5')
    const aliveHud = hud.counter('alive', 'on the board')
    const killsHud = hud.counter('kills', 'kills')
    const towersHud = hud.counter('towers', 'towers built')

    ctx.lesson.setSteps(
        createLesson({
            towers: () => siege.towerCount,
            lensOn: () => ctx.lens.mode.value !== 'off',
            blocking: () => blocking.value,
        }),
    )

    const ray = new Vector3()
    /** The cell under a point of the canvas, or -1 when the ray misses the board. */
    const cellAt = (xCss: number, yCss: number): number => {
        const canvas = gfx.renderer.domElement
        const camera = gfx.cameras.view
        ray.set((xCss / canvas.clientWidth) * 2 - 1, 1 - (yCss / canvas.clientHeight) * 2, 0.5).unproject(camera)
        ray.sub(camera.position)
        if (ray.y >= -1e-6) {
            return -1
        }
        const t = -camera.position.y / ray.y
        const cx = Math.floor((camera.position.x + ray.x * t - scene.cornerX) / siege.grid.cellM)
        const cy = Math.floor((camera.position.z + ray.z * t - scene.cornerZ) / siege.grid.cellM)
        const onBoard = cx >= 0 && cy >= 0 && cx < siege.grid.width && cy < siege.grid.height
        return onBoard ? cy * siege.grid.width + cx : -1
    }

    return {
        update(dtS) {
            world.network.advance(dtS)
            pendingS += dtS
            setTowersBlock(siege, blocking.value)
            if (autoplay.value && siege.tick % AUTOPLAY_EVERY_TICKS === 0) {
                autoBuild(siege, scratch)
            }
            tickSiege(siege, dtS)
            // The shots and the fallen are only known for the tick they happened in.
            noteShots(flashes, siege, ctx.clock.timeS + FLASH_S)
            scene.syncCrowd(siege, ctx.clock.timeS)
        },

        frame(dtS) {
            const { intents } = ctx
            const timeS = ctx.clock.timeS

            // ----- A tap builds a tower, or sells the one that is there -----
            if (intents.tapCount > 0 && ctx.mode === 'exhibit') {
                const cell = cellAt(intents.tapX, intents.tapY)
                if (cell >= 0) {
                    const cx = cell % siege.grid.width
                    const result = tapCell(siege, scratch, cx, (cell - cx) / siege.grid.width)
                    if (result.action === 'refused') {
                        notice = refusalText(result.verdict, towerPrice(siege))
                        noticeCell = cell
                        noticeUntilS = timeS + NOTICE_S
                    }
                }
            }

            // ----- A finished game: stand a while, then play again if nobody is playing -----
            const over = siege.phase === 'won' || siege.phase === 'lost'
            if (over && overAtS < 0) {
                overAtS = timeS
            }
            if (over && autoplay.value && timeS - overAtS > REPLAY_S) {
                newGame()
            }

            // ----- The picture follows the game -----
            if (siege.towerCount !== towersShown) {
                towersShown = siege.towerCount
                scene.syncTowers(siege)
            }
            if (siege.solver.solves !== solvesShown) {
                solvesShown = siege.solver.solves
                scene.syncField(siege)
                pathCells = tracePath(siege, path)
                underFire = stepsUnderFire(siege, path, pathCells)
                if (pathSteps(siege) !== lastPathSteps) {
                    lastPathSteps = pathSteps(siege)
                    pathShownUntilS = timeS + NOTICE_S
                }
            }
            worldSettled = scene.streamWorld(pendingS)
            pendingS = 0

            orbit.autoRotateRadPerS = ctx.mode === 'hero' ? 0.03 : 0
            orbit.update(intents, dtS)
            orbit.apply(cull)
            gfx.cameras.update()

            // ----- HUD -----
            pathHud.set(lastPathSteps)
            fireHud.set(underFire)
            livesHud.set(siege.lives)
            moneyHud.set(Math.floor(siege.money))
            waveHud.set(siege.wave + 1)
            aliveHud.set(siege.alive)
            killsHud.set(siege.kills)
            towersHud.set(siege.towerCount)

            // ----- X-ray: the ends, the path, the towers' reach; and what the game has to say -----
            drawEnds(gfx, scene, siege)
            drawShots(gfx, scene, siege, flashes, timeS)
            const pathLabel = `${lastPathSteps} steps, ${underFire} under fire`
            drawPath(gfx.debugLens, scene, siege, path, pathCells, pathLabel)
            if (timeS < pathShownUntilS && ctx.lens.mode.value === 'off') {
                drawPath(gfx.debug, scene, siege, path, pathCells, pathLabel)
            }
            drawRanges(gfx, scene, siege)
            const labelX = scene.cornerX + scene.widthM / 2
            const labelZ = scene.cornerZ + scene.depthM / 2
            if (siege.phase === 'won') {
                gfx.debug.label(
                    `The gate held, with ${siege.lives} lives to spare`,
                    labelX,
                    4,
                    labelZ,
                    PALETTE.drawn.hex,
                )
            } else if (siege.phase === 'lost') {
                gfx.debug.label(
                    `The gate fell in wave ${siege.wave + 1}`,
                    labelX,
                    4,
                    labelZ,
                    PALETTE.rejectedFrustum.hex,
                )
            } else if (siege.phase === 'waiting') {
                const seconds = Math.ceil(siege.pauseTicks / 60)
                gfx.debug.label(
                    `Wave ${siege.wave + 1} in ${seconds} s. Tap the ground to build`,
                    labelX,
                    4,
                    labelZ,
                    PALETTE.ink.hex,
                )
            }
            if (!blocking.value) {
                gfx.debug.label(
                    'towers are not walls: they walk straight through',
                    labelX,
                    5.5,
                    labelZ,
                    PALETTE.rejectedFrustum.hex,
                )
            }
            if (timeS < noticeUntilS && notice !== '') {
                const x = scene.cornerX + ((noticeCell % siege.grid.width) + 0.5) * siege.grid.cellM
                const z = scene.cornerZ + (Math.floor(noticeCell / siege.grid.width) + 0.5) * siege.grid.cellM
                gfx.debug.label(notice, x, 1.5, z, PALETTE.rejectedFrustum.hex)
            }
        },

        shotReady() {
            // The city round the board arrives by stream; a capture waits until it has.
            return worldSettled
        },

        dispose() {
            scene.dispose()
            crowdKit.dispose()
            world.dispose()
        },
    }
}

export const exhibit = defineExhibit({
    meta: catalogueEntry('41-siege'),
    shots: {
        // The hook: the last wave, two minutes in, weaving through thirty towers.
        hook: { query: 'at=7500', frames: 12 },
        // A new game: no towers, a straight path, the first wave on its way.
        start: { query: 'at=0&auto=0', frames: 12 },
        // The reveal: the same battle under the Lens. The field, the path, every tower's reach.
        lens: { query: 'at=7500&lens=full', frames: 12 },
        // Break it: the same towers, no longer walls. The path is straight again.
        broken: { query: 'at=7500&block=0', frames: 12 },
    },
    clip: {
        query: 'at=7500&lens=off',
        beats: [
            { atS: 2.5, query: 'lens=full', label: 'Lens: field and path' },
            { atS: 5.5, query: 'block=0&lens=off', label: 'Towers stop blocking' },
        ],
        seconds: 8,
    },
    mount,
})
