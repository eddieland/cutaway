import { PALETTE } from '@cutaway/core'

import { ERAS, drawEra, drawSprites } from './eras.ts'
import { SCREEN, STAND, bayX } from './layout.ts'
import { erasLesson } from './lesson.ts'
import { createProjected } from './mesh.ts'
import { TURN_RAD_PER_S, createStandModel, differing } from './rooms.ts'
import type { Room, RoomShared } from './rooms.ts'
import { createPicture, createTally, resetTally } from './technique.ts'
import type { Sprite } from './technique.ts'
import { PixelWall } from './wall.ts'

const BAY = 4
/** The timeline on the floor: this far each side of the bay's middle, in front of the stand. */
const TIMELINE = { halfM: 1.6, z: STAND.z + STAND.halfM + 0.9, y: 0.06 } as const
/** Playing itself, the room shows each era for this long. */
const ERA_S = 2.6

/**
 * Room five: fifty years in one model. The screen draws the model five ways (eras.ts), each with technique.ts and
 * each at a picture size of its day; the stand holds today's, drawn by the graphics card. The counters say what
 * moved: lines need no filling; sprites need no 3D; then the light sum is done once a triangle, once a vertex,
 * once a pixel.
 */
export function createErasRoom(shared: RoomShared): Room {
    const { ctx, model } = shared
    const { gfx, panel } = ctx
    panel.section('Eras')
    const era = panel.slider({
        id: 'era',
        label: 'Year',
        min: 0,
        max: ERAS.length - 1,
        step: 1,
        value: 0,
        format: (value) => `${ERAS[value]?.year ?? ''}: ${ERAS[value]?.name ?? ''}`,
    })

    const largest = ERAS.reduce((most, each) => (each.widthPx > most.widthPx ? each : most))
    const wall = new PixelWall(gfx.stage, {
        name: 'from-scratch-eras-screen',
        maxWidthPx: largest.widthPx,
        maxHeightPx: largest.heightPx,
        widthM: SCREEN.widthM,
        heightM: SCREEN.heightM,
    })
    wall.mesh.position.set(bayX(BAY), SCREEN.centerY, SCREEN.z)
    gfx.scene.add(wall.mesh)
    const stand = createStandModel(shared, BAY, 'from-scratch-eras-model')

    const pictures = ERAS.map((each) => createPicture(each.widthPx, each.heightPx))
    const projected = createProjected(model)
    const references = ERAS.map((each) => createPicture(each.widthPx, each.heightPx))
    const aside = createTally()
    const asideCount = { lit: 0 }
    const report = { tally: createTally(), lit: 0, bytes: 0, ofPx: 0, wrong: 0 }
    const inputs = {
        model,
        projected,
        camera: shared.camera,
        turnRad: 0,
        light: shared.light,
        toEye: shared.toEye,
        perspective: true,
    }
    let sprites: Sprite[] = []
    let visitedS = 0

    const years = ERAS.map((each) => String(each.year))
    const labels = ERAS.map((each) => `${each.year}: ${each.name}`)
    return {
        report,

        frame(dtS, visited) {
            inputs.turnRad = ctx.clock.timeS * TURN_RAD_PER_S
            inputs.perspective = shared.technique()
            stand.turn(inputs.turnRad)

            // The gallery's front page has nobody at the slider: there the years go by on their own.
            visitedS = visited ? visitedS + dtS : 0
            const playing = ctx.mode === 'hero' && visited
            const now = playing ? Math.floor(visitedS / ERA_S) % ERAS.length : era.value
            const picture = pictures[now]
            const info = ERAS[now]
            if (picture === undefined || info === undefined) {
                return
            }
            if (info.id === 'sprites' && sprites.length === 0) {
                // Drawn in advance, once: which is the whole idea of a sprite.
                sprites = drawSprites({ ...inputs, projected: createProjected(model) }, info.widthPx, info.heightPx)
            }
            resetTally(report.tally)
            report.lit = 0
            drawEra(now, picture, inputs, sprites, report.tally, report)
            report.wrong = 0
            const reference = references[now]
            if (!inputs.perspective && visited && reference !== undefined) {
                // The same era with textures blended correctly, drawn aside, to count the pixels that swim.
                inputs.perspective = true
                drawEra(now, reference, inputs, sprites, aside, asideCount)
                report.wrong = differing(picture, reference)
            }
            wall.show(picture)
            report.bytes = wall.bytes
            report.ofPx = info.widthPx * info.heightPx
            if (!visited) {
                return
            }

            // ----- X-ray: the timeline on the floor -----
            const x = bayX(BAY)
            const { halfM, y, z } = TIMELINE
            gfx.debug.line(x - halfM, y, z, x + halfM, y, z, PALETTE.ink.hex)
            for (const index of ERAS.keys()) {
                const tickX = x - halfM + (index / (ERAS.length - 1)) * halfM * 2
                const current = index === now
                const hex = current ? PALETTE.nodeSplit.hex : PALETTE.ink.hex
                gfx.debug.line(tickX, y, z - 0.25, tickX, y, z + 0.25, hex)
                if (current) {
                    gfx.debug.box(tickX - 0.3, y, z - 0.3, tickX + 0.3, y + 0.3, z + 0.3, hex)
                }
                // The current era's longer label sits a row higher, clear of its neighbors' years.
                gfx.debug.label(
                    current ? (labels[index] ?? '') : (years[index] ?? ''),
                    tickX,
                    y + (current ? 0.95 : 0.45),
                    z,
                    hex,
                )
            }
        },

        lesson: () => erasLesson({ reached: (index) => era.value >= index }),

        dispose() {
            gfx.scene.remove(wall.mesh)
            wall.dispose()
            stand.dispose()
        },
    }
}
