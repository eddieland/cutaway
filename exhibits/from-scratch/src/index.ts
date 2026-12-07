import { PALETTE } from '@cutaway/core'
import { OrbitRig } from '@cutaway/gfx'
import { CATALOG, catalogEntry, defineExhibit } from '@cutaway/kit'
import type { ExhibitContext, ExhibitInstance } from '@cutaway/kit'

import { Bay, CRATES_PER_BAY } from './bay.ts'
import { createBlocks } from './blocks.ts'
import { BoxField } from './diorama.ts'
import { createDioramaMaterial } from './diorama.tsl.ts'
import type { Game } from './game.ts'
import { buildHall } from './hall.ts'
import { createIsometric } from './isometric.ts'
import { BELT, GAMES, SCREEN, STAND, bayX } from './layout.ts'
import { createHallLesson, gameLesson } from './lesson.ts'
import { createPlatformer } from './platformer.ts'
import { createShooter } from './shooter.ts'
import { createSideOn } from './side-on.ts'

const HALL = 'hall'
/** Playing itself (the gallery's front page), the exhibit stays this long at the door and at each game. */
const TOUR_STOP_S = 9
/** The view camera's upright field of view, in degrees. */
const FOV_DEG = 40
/** From the door the camera looks along the row of screens, this far round from square on. */
const HALL_YAW_RAD = 0.8
const MAKERS: Readonly<Record<string, (seed: number) => Game>> = {
    platformer: createPlatformer,
    isometric: createIsometric,
    'side-on': createSideOn,
    blocks: createBlocks,
    shooter: createShooter,
}

function mount(ctx: ExhibitContext): ExhibitInstance {
    const { gfx, panel, hud } = ctx
    const { stage } = gfx

    // ----- The hall, and a bay for each game -----
    const hall = buildHall(gfx.scene, stage)
    const material = createDioramaMaterial(stage)
    const bays = GAMES.map((info, index) => {
        const make = MAKERS[info.id] ?? createPlatformer
        return new Bay(gfx.scene, stage, material, make(ctx.seed + index), index)
    })
    const crates = new BoxField('from-scratch-crates', CRATES_PER_BAY * bays.length, material)
    gfx.scene.add(crates.mesh)

    // ----- Controls: which game, and whether to take its frame apart slowly -----
    const where = panel.choice({
        id: 'game',
        label: 'Game',
        value: HALL,
        primary: true,
        options: [{ value: HALL, label: 'hall' }, ...GAMES.map((game) => ({ value: game.id, label: game.title }))],
    })
    const slow = panel.toggle({ id: 'slow', label: 'Slow motion', value: false, primary: true })
    // The front page walks the bays by itself. A film of the exhibit says where to be, and turns this off.
    ctx.params.register({ kind: 'bool', id: 'tour', value: true })
    const bayIndex = (): number => GAMES.findIndex((game) => game.id === where.value)

    // ----- HUD: what the visited game's engine decided this frame -----
    const drawnHud = hud.headline('things drawn')
    const offHud = hud.counter('offScreen', 'off screen')
    const hiddenHud = hud.counter('hidden', 'hidden')
    const farHud = hud.counter('tooFar', 'too far')
    const callsHud = hud.counter('requests', 'requests to the card')
    const bytesHud = hud.counter('bytes', 'bytes to the card')

    // ----- The camera: one rig, sent to the door or to a bay -----
    const cull = gfx.cameras.cull
    cull.fov = FOV_DEG
    cull.near = 0.3
    cull.far = 400
    cull.updateProjectionMatrix()
    const rig = new OrbitRig()
    rig.minDistanceM = 3
    rig.maxDistanceM = 80
    rig.minPitchRad = 0.02
    rig.maxPitchRad = 1.3
    let fogNearM = 40
    let fogFarM = 90
    let shownIndex = -2
    /**
     * Point the rig at a bay, or down the whole hall for -1, far enough back that the screen and the plinth both
     * fit this screen's shape. On a wide screen the controls cover the right, so the subject sits left of middle.
     */
    const aim = (index: number): void => {
        const halfFov = Math.tan((FOV_DEG * Math.PI) / 360)
        const wide = gfx.aspect > 1.2
        if (index === -1) {
            rig.distanceM = wide ? 21 : 36
            rig.pitchRad = 0.2
            rig.yawRad = HALL_YAW_RAD
            rig.target.set(bayX(1) + 1, wide ? 0.6 : 2.2, 0)
        } else {
            rig.distanceM = Math.max(10.5, 2.9 / (halfFov * gfx.aspect))
            rig.pitchRad = 0.3
            rig.yawRad = wide ? 0.16 : 0
            const halfHeightM = rig.distanceM * halfFov
            rig.target.set(bayX(index) + (wide ? halfHeightM * gfx.aspect * 0.24 : 0), wide ? 2.2 : 2.3, 0.6)
        }
        fogNearM = rig.distanceM + (index === -1 ? 14 : 5)
        fogFarM = rig.distanceM + (index === -1 ? 70 : 26)
    }
    const arrive = (index: number, first: boolean): void => {
        shownIndex = index
        aim(index)
        if (first || ctx.mode === 'shot') {
            rig.settle()
            gfx.view.fogNearM = fogNearM
            gfx.view.fogFarM = fogFarM
        } else {
            rig.glideFrom(cull, 1.4)
        }
        const info = GAMES[index]
        ctx.lesson.setSteps(
            info === undefined
                ? createHallLesson({ inBay: () => where.value !== HALL })
                : gameLesson(info.id, () => slow.value),
        )
    }
    arrive(bayIndex(), true)
    ctx.bindPose(
        'cam',
        6,
        () => rig.getPose(),
        (pose) => rig.setPose(pose),
    )

    const deeperLabels = GAMES.map((info) => {
        const deeper = CATALOG.find((meta) => meta.id === info.deeper)
        return deeper === undefined ? '' : `further: ${deeper.number} ${deeper.title}`
    })

    let frames = 0
    let touched = false
    return {
        update(dtS) {
            for (const bay of bays) {
                bay.step(dtS)
            }
        },

        frame(dtS) {
            const { intents } = ctx
            // The lesson is on the plinths, not under the Lens, so playing itself the exhibit puts it away. (Kit makes
            // the Lens after mount, so this waits for the first frame.)
            if (frames === 0 && ctx.mode === 'hero') {
                ctx.lens.mode.value = 'off'
            }
            touched ||= intents.touched
            if (ctx.mode === 'hero' && ctx.params.bool('tour')) {
                const stop = Math.floor(ctx.clock.timeS / TOUR_STOP_S) % (GAMES.length + 1)
                where.value = stop === 0 ? HALL : (GAMES[stop - 1]?.id ?? HALL)
            }
            const index = bayIndex()
            if (index !== shownIndex) {
                arrive(index, false)
            }

            // ----- Camera and fog -----
            rig.autoRotateRadPerS = index === -1 && !touched && ctx.mode !== 'shot' ? 0.02 : 0
            rig.update(intents, dtS)
            // The wall has no back: keep the eye in front of it.
            rig.yawRad = Math.min(1.25, Math.max(-1.25, rig.yawRad))
            rig.apply(cull)
            gfx.cameras.update()
            const ease = Math.min(1, dtS * 2.5)
            gfx.view.fogNearM += (fogNearM - gfx.view.fogNearM) * ease
            gfx.view.fogFarM += (fogFarM - gfx.view.fogFarM) * ease

            // ----- The bays: the visited one every frame, and one other in turn, so no screen stands still -----
            frames += 1
            const turn = frames % bays.length
            let crateCount = 0
            for (const bay of bays) {
                const visited = bay.index === index
                bay.setSlow(visited && slow.value)
                if (visited || bay.index === turn || frames <= bays.length) {
                    bay.frame(visited ? dtS : dtS * bays.length)
                }
                crateCount += bay.writeCrates(crates, crateCount, dtS)
                showView(bay, visited)
                const titleY = SCREEN.centerY + SCREEN.heightM / 2 + 0.55
                const hex = visited ? PALETTE.frustum.hex : PALETTE.ink.hex
                gfx.debug.label(
                    `${bay.index + 1} ${GAMES[bay.index]?.title ?? ''}`,
                    bayX(bay.index),
                    titleY,
                    SCREEN.z,
                    hex,
                )
                if (visited) {
                    gfx.debug.label(deeperLabels[bay.index] ?? '', bayX(bay.index), 0.1, 4.6, PALETTE.ink.hex)
                    gfx.debug.label('graphics card', bayX(bay.index) + 0.9, BELT.toY + 0.1, BELT.toZ, PALETTE.ink.hex)
                }
            }
            crates.commit(crateCount)

            // ----- HUD: the visited game's numbers, or every game's added up from the door -----
            let things = 0
            let drawn = 0
            let off = 0
            let hidden = 0
            let far = 0
            let calls = 0
            let bytes = 0
            for (const bay of bays) {
                if (index !== -1 && bay.index !== index) {
                    continue
                }
                const { report } = bay.game
                things += report.things
                drawn += report.drawn
                off += report.offScreen
                hidden += report.hidden
                far += report.tooFar
                calls += report.drawCalls
                bytes += report.bytes
            }
            drawnHud.set(drawn, things)
            offHud.set(off)
            hiddenHud.set(hidden)
            farHud.set(far)
            callsHud.set(calls)
            bytesHud.set(bytes)
        },

        dispose() {
            for (const bay of bays) {
                bay.dispose()
            }
            crates.dispose()
            material.dispose()
            hall.dispose()
        },
    }

    /** What the game's camera sees, drawn over its world on the plinth. */
    function showView(bay: Bay, visited: boolean): void {
        const { view, viewLength, fit } = bay.game
        const ox = bayX(bay.index) - fit.x * fit.scale
        const oy = STAND.heightM - fit.y * fit.scale
        const oz = STAND.z - fit.z * fit.scale
        const hex = visited ? PALETTE.frustum.hex : PALETTE.ink.hex
        for (let at = 0; at + 5 < viewLength; at += 6) {
            gfx.debug.line(
                ox + (view[at] ?? 0) * fit.scale,
                oy + (view[at + 1] ?? 0) * fit.scale,
                oz + (view[at + 2] ?? 0) * fit.scale,
                ox + (view[at + 3] ?? 0) * fit.scale,
                oy + (view[at + 4] ?? 0) * fit.scale,
                oz + (view[at + 5] ?? 0) * fit.scale,
                hex,
            )
        }
    }
}

export const exhibit = defineExhibit({
    meta: catalogEntry('from-scratch'),
    shots: {
        // The hook: the hall from the door, five games playing.
        hall: { query: 'game=hall', frames: 12 },
        platformer: { query: 'game=platformer', frames: 12 },
        isometric: { query: 'game=isometric', frames: 12 },
        sideOn: { query: 'game=side-on', frames: 12 },
        blocks: { query: 'game=blocks', frames: 12 },
        shooter: { query: 'game=shooter', frames: 12 },
        // Slow motion: the frame half drawn, in the engine's order.
        isometricSlow: { query: 'game=isometric&slow=1', frames: 120 },
        shooterSlow: { query: 'game=shooter&slow=1', frames: 120 },
    },
    clip: {
        query: 'game=hall&tour=0',
        beats: [
            { atS: 2, query: 'game=isometric&slow=1', label: 'Farthest first' },
            { atS: 5.5, query: 'game=shooter', label: 'Behind the wall' },
        ],
        seconds: 8,
    },
    mount,
})
