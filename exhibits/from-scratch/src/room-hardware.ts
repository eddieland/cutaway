import { Mesh, PlaneGeometry, Vector3 } from 'three'

import { PALETTE } from '@cutaway/core'

import { createBallMaterial } from './ball.tsl.ts'
import { PICTURE_ASPECT, SCREEN, STAND, bayX } from './layout.ts'
import { hardwareLesson } from './lesson.ts'
import { ball } from './programs.ts'
import { TURN_RAD_PER_S, createStandModel } from './rooms.ts'
import type { Room, RoomShared } from './rooms.ts'
import { createPicture, createTally } from './technique.ts'
import { PixelWall } from './wall.ts'

const BAY = 2
const WIDTH_PX = 64
const HEIGHT_PX = WIDTH_PX / PICTURE_ASPECT
/** Two screens share the bay's wall: each this wide, with this gap between. */
const HALF_SCREEN_M = 2.12
const GAP_M = 0.16
/**
 * Pixels one script worker finishes in a simulation step. A real core does a few hundred thousand times more:
 * this one is slowed so that it can be watched, and the comparison it makes is of shape, not of speed. One thing
 * after another, however many workers, against everything at once.
 */
const PIXELS_PER_STEP = 6
const MAX_WORKERS = 16
/** Where the diagram on the floor puts script and the graphics card: this far each side of the bay's middle. */
const BOARD = { halfM: 2.7, z: STAND.z + STAND.halfM + 0.9, y: 0.06 } as const

/**
 * Room three: who does the work. Both screens run one program, `ball`. On the left script runs it, a few pixels
 * a step, and the picture is never finished before the light has moved on. On the right the graphics card runs
 * it for every pixel, every frame. On the floor: what crosses from one to the other. Normally that is a few
 * commands and the left screen's picture; the model's vertices crossed once and live in the card's own memory.
 * Switch that off and they cross every frame.
 */
export function createHardwareRoom(shared: RoomShared): Room {
    const { ctx } = shared
    const { gfx, panel } = ctx
    panel.section('Hardware')
    const workers = panel.slider({
        id: 'workers',
        label: 'Script workers',
        min: 1,
        max: MAX_WORKERS,
        step: 1,
        value: 1,
    })

    const screenH = HALF_SCREEN_M / PICTURE_ASPECT
    const offsetX = (HALF_SCREEN_M + GAP_M) / 2
    const wall = new PixelWall(gfx.stage, {
        name: 'from-scratch-hardware-script-screen',
        maxWidthPx: WIDTH_PX,
        maxHeightPx: HEIGHT_PX,
        widthM: HALF_SCREEN_M,
        heightM: screenH,
    })
    wall.mesh.position.set(bayX(BAY) - offsetX, SCREEN.centerY, SCREEN.z)
    const cardGeometry = new PlaneGeometry(HALF_SCREEN_M, screenH)
    const cardMaterial = createBallMaterial(gfx.stage)
    const cardScreen = new Mesh(cardGeometry, cardMaterial)
    cardScreen.name = 'from-scratch-hardware-card-screen'
    cardScreen.frustumCulled = false
    cardScreen.position.set(bayX(BAY) + offsetX, SCREEN.centerY, SCREEN.z)
    gfx.scene.add(wall.mesh, cardScreen)
    const stand = createStandModel(shared, BAY, 'from-scratch-hardware-model')

    const picture = createPicture(WIDTH_PX, HEIGHT_PX)
    const rgb = new Float32Array(3)
    const color = (x: number, y: number, timeS: number): void => {
        ball((x + 0.5) / WIDTH_PX, (y + 0.5) / HEIGHT_PX, timeS, rgb)
        picture.color.set(rgb, (y * WIDTH_PX + x) * 3)
    }
    // Start from a finished picture, so the room does not open on a black screen.
    for (let i = 0; i < WIDTH_PX * HEIGHT_PX; i++) {
        color(i % WIDTH_PX, Math.floor(i / WIDTH_PX), 0)
    }
    /** Where each worker is in its own band of rows, as a pixel count from the band's start. */
    const cursors = new Uint32Array(MAX_WORKERS)
    let coloredSinceFrame = 0
    let vertexBytes = 0
    for (const attribute of Object.values(shared.geometry.attributes)) {
        vertexBytes += attribute.array.byteLength
    }
    const report = { tally: createTally(), lit: 0, bytes: 0, ofPx: 0, wrong: 0 }
    const at = new Vector3()

    /** The first row of worker `w`'s band, when `count` workers share the picture. */
    const bandStart = (w: number, count: number): number => Math.floor((w * HEIGHT_PX) / count)

    return {
        report,

        step() {
            // Each worker colors the next few pixels of its band, with the light where it is now.
            const count = workers.value
            for (let w = 0; w < count; w++) {
                const first = bandStart(w, count)
                const rows = bandStart(w + 1, count) - first
                for (let n = 0; n < PIXELS_PER_STEP; n++) {
                    const cursor = (cursors[w] ?? 0) % (rows * WIDTH_PX)
                    color(cursor % WIDTH_PX, first + Math.floor(cursor / WIDTH_PX), ctx.clock.timeS)
                    cursors[w] = cursor + 1
                    coloredSinceFrame += 1
                }
            }
        },

        frame(_dtS, visited) {
            stand.turn(ctx.clock.timeS * TURN_RAD_PER_S)
            wall.show(picture)
            report.tally.colored = coloredSinceFrame
            coloredSinceFrame = 0
            const canvas = gfx.renderer.domElement
            report.ofPx = canvas.width * canvas.height

            // ----- Break it: hand the model's vertices to the card again, every frame -----
            const kept = shared.technique() || !visited
            if (!kept) {
                for (const attribute of Object.values(shared.geometry.attributes)) {
                    attribute.needsUpdate = true
                }
            }
            report.bytes = wall.bytes + (kept ? 0 : vertexBytes)
            if (!visited) {
                return
            }

            // ----- X-ray: each worker's place on the left screen -----
            const count = workers.value
            const half = wall.pixelM / 2
            for (let w = 0; w < count; w++) {
                const first = bandStart(w, count)
                const cursor = (cursors[w] ?? 0) % ((bandStart(w + 1, count) - first) * WIDTH_PX)
                wall.pixelCenter(cursor % WIDTH_PX, first + Math.floor(cursor / WIDTH_PX), at)
                gfx.debug.box(at.x - half, at.y - half, at.z, at.x + half, at.y + half, at.z + 0.03, 0xffffff)
            }

            // ----- X-ray: the diagram on the floor. Script on the left, the card on the right, the bus between -----
            const x = bayX(BAY)
            const { halfM, y, z } = BOARD
            const ink = PALETTE.ink.hex
            gfx.debug.box(x - halfM - 0.5, y, z - 0.35, x - halfM + 0.5, y + 0.3, z + 0.35, ink)
            gfx.debug.box(x + halfM - 0.5, y, z - 0.35, x + halfM + 0.5, y + 0.3, z + 0.35, ink)
            gfx.debug.line(x - halfM + 0.5, y + 0.15, z, x + halfM - 0.5, y + 0.15, z, ink)
            gfx.debug.label('script: decides what to draw', x - halfM, y + 0.6, z, ink)
            const keptText = `${Math.round(vertexBytes / 1024)} kB of vertices`
            gfx.debug.label(
                kept ? `graphics card: ${keptText}, kept here` : `graphics card: ${keptText}, sent again`,
                x + halfM,
                y + 0.6,
                z,
                kept ? ink : PALETTE.chunkFailed.hex,
            )
            // What crosses this frame, as boxes sliding along the bus: yellow, the gallery's color for an upload.
            const span = halfM * 2 - 1
            const packets = kept ? 2 : 12
            const size = kept ? 0.07 : 0.16
            for (let p = 0; p < packets; p++) {
                const along = (ctx.clock.timeS * 0.6 + p / packets) % 1
                const px = x - halfM + 0.5 + along * span
                const hex = PALETTE.chunkUploading.hex
                gfx.debug.box(px - size, y + 0.15 - size, z - size, px + size, y + 0.15 + size, z + size, hex)
            }
            gfx.debug.label(
                `${report.bytes.toLocaleString('en-US')} bytes cross this frame`,
                x,
                y + 0.45,
                z,
                PALETTE.chunkUploading.hex,
            )
        },

        lesson: () => hardwareLesson({ moreWorkers: () => workers.value > 1, broken: () => !shared.technique() }),

        dispose() {
            gfx.scene.remove(wall.mesh, cardScreen)
            wall.dispose()
            cardGeometry.dispose()
            cardMaterial.dispose()
            stand.dispose()
        },
    }
}
