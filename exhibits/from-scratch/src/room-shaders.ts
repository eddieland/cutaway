import { Vector3 } from 'three'

import { PALETTE } from '@cutaway/core'

import { PICTURE_ASPECT, SCREEN, bayX } from './layout.ts'
import { shadersLesson } from './lesson.ts'
import { createProjected, fillModel, projectModel } from './mesh.ts'
import type { VertexProgram } from './mesh.ts'
import { PROGRAM_NAMES, createPrograms, swayAt, toByte } from './programs.ts'
import type { ProgramName } from './programs.ts'
import { TURN_RAD_PER_S, createStandModel, differing, modelToWorld } from './rooms.ts'
import type { Room, RoomShared } from './rooms.ts'
import { clearPicture, createFragment, createPicture, createTally, resetTally } from './technique.ts'
import type { Program } from './technique.ts'
import { PixelWall } from './wall.ts'

const BAY = 3
const WIDTH_PX = 96
const HEIGHT_PX = WIDTH_PX / PICTURE_ASPECT

function isProgramName(value: string): value is ProgramName {
    return PROGRAM_NAMES.some((name) => name === value)
}

/**
 * Room four: shaders. The model on the stand is drawn by the graphics card with two small programs (specimen.tsl.ts):
 * one runs for each corner and may move it, the other runs for each pixel and gives it a color. The screen behind
 * runs the same two programs in script (programs.ts), on technique.ts, so that one pixel's run can be opened up:
 * tap the screen, and the room shows which triangle that pixel came from, its share of each corner, what it was
 * handed and what it returned.
 */
export function createShadersRoom(shared: RoomShared): Room {
    const { ctx, model } = shared
    const { gfx, panel } = ctx
    panel.section('Shaders')
    const chosen = panel.choice({
        id: 'program',
        label: 'Pixel program',
        value: 'light',
        options: [
            { value: 'color', label: 'color' },
            { value: 'normal', label: 'facing' },
            { value: 'light', label: 'light' },
            { value: 'bands', label: 'bands' },
        ],
    })
    const sway = panel.toggle({ id: 'sway', label: 'Corner program: sway', value: false })

    const wall = new PixelWall(gfx.stage, {
        name: 'from-scratch-shaders-screen',
        maxWidthPx: WIDTH_PX,
        maxHeightPx: HEIGHT_PX,
        widthM: SCREEN.widthM,
        heightM: SCREEN.heightM,
    })
    wall.mesh.position.set(bayX(BAY), SCREEN.centerY, SCREEN.z)
    gfx.scene.add(wall.mesh)
    const stand = createStandModel(shared, BAY, 'from-scratch-shaders-model')

    const picture = createPicture(WIDTH_PX, HEIGHT_PX)
    const projected = createProjected(model)
    const reference = createPicture(WIDTH_PX, HEIGHT_PX)
    const aside = createTally()
    const report = { tally: createTally(), lit: 0, bytes: 0, ofPx: WIDTH_PX * HEIGHT_PX, wrong: 0 }
    const programs = createPrograms(shared.light, report)
    const options = { depthTest: true, blend: true, perspective: true }

    // The pixel whose run is opened up: a place on the screen, across and down, each 0 to 1. In the link.
    const probe = [0.47, 0.42]
    let tapped = false
    ctx.bindPose(
        'probe',
        2,
        () => probe,
        ([acrossAt = 0.5, downAt = 0.5]) => {
            probe[0] = Math.min(0.999, Math.max(0, acrossAt))
            probe[1] = Math.min(0.999, Math.max(0, downAt))
        },
    )
    /** What the probed pixel's run was handed and returned, and the triangle it belongs to. -1: nothing there. */
    const seen = { triangle: -1, fragment: createFragment(), out: new Float32Array(3) }
    let fillingTriangle = 0
    let inner: Program = programs.light
    let probeX = 0
    let probeY = 0
    const watched: Program = (fragment, out) => {
        inner(fragment, out)
        if (fragment.x === probeX && fragment.y === probeY) {
            // The last run to color this pixel is the one that shows.
            seen.triangle = fillingTriangle
            Object.assign(seen.fragment, fragment)
            seen.out.set(out)
        }
    }
    const noteTriangle = (triangle: number): void => {
        fillingTriangle = triangle
    }
    let timeS = 0
    const swayProgram: VertexProgram = (_vertex, x, y, z, out) => {
        out[0] = x + swayAt(y, timeS)
        out[1] = y
        out[2] = z
    }
    const corners = [new Vector3(), new Vector3(), new Vector3()] as const
    const point = new Vector3()
    const onWall = new Vector3()
    const pixel: [number, number] = [0, 0]

    return {
        report,

        frame(_dtS, visited) {
            timeS = ctx.clock.timeS
            const turnRad = timeS * TURN_RAD_PER_S
            const name = isProgramName(chosen.value) ? chosen.value : 'light'
            const blending = shared.technique()
            stand.turn(turnRad)
            stand.shader.program.value = PROGRAM_NAMES.indexOf(name)
            stand.shader.blend.value = blending ? 1 : 0
            stand.shader.wave.value = sway.value ? 1 : 0

            // ----- A tap on the screen picks the pixel -----
            const { intents } = ctx
            if (visited && intents.tapCount > 0 && ctx.mode === 'exhibit') {
                const canvas = gfx.renderer.domElement
                const ndcX = (intents.tapX / canvas.clientWidth) * 2 - 1
                const ndcY = 1 - (intents.tapY / canvas.clientHeight) * 2
                if (wall.pixelAt(gfx.cameras.view, ndcX, ndcY, pixel)) {
                    probe[0] = (pixel[0] + 0.5) / WIDTH_PX
                    probe[1] = (pixel[1] + 0.5) / HEIGHT_PX
                    tapped = true
                }
            }
            probeX = Math.floor((probe[0] ?? 0) * WIDTH_PX)
            probeY = Math.floor((probe[1] ?? 0) * HEIGHT_PX)

            // ----- The same frame in script: the corner program, then the pixel program -----
            resetTally(report.tally)
            report.lit = 0
            seen.triangle = -1
            inner = programs[name]
            options.blend = blending
            clearPicture(picture, 0.012, 0.016, 0.03)
            const move = sway.value ? swayProgram : undefined
            projectModel(model, shared.camera, turnRad, picture, projected, report.tally, move)
            fillModel(model, projected, picture, watched, options, report.tally, 0, model.triangleCount, noteTriangle)
            report.wrong = 0
            if (!blending && visited) {
                // The blended picture, drawn aside, to count the pixels that going flat changed.
                const lit = report.lit
                options.blend = true
                clearPicture(reference, 0.012, 0.016, 0.03)
                fillModel(model, projected, reference, inner, options, aside)
                report.wrong = differing(picture, reference)
                report.lit = lit
            }
            wall.show(picture)
            report.bytes = wall.bytes
            if (!visited) {
                return
            }

            // ----- X-ray: one pixel's run, opened up -----
            wall.pixelCenter(probeX, probeY, onWall)
            const half = wall.pixelM / 2
            const yellow = PALETTE.nodeSplit.hex
            gfx.debug.box(
                onWall.x - half,
                onWall.y - half,
                onWall.z,
                onWall.x + half,
                onWall.y + half,
                onWall.z + 0.03,
                yellow,
            )
            if (seen.triangle === -1) {
                gfx.debug.label('nothing was drawn here', onWall.x, onWall.y + half * 3, onWall.z, yellow)
                return
            }
            const { fragment, out } = seen
            const weights = [fragment.wa, fragment.wb, fragment.wc] as const
            point.set(0, 0, 0)
            for (const [k, corner] of corners.entries()) {
                const v = model.indices[seen.triangle * 3 + k] ?? 0
                const y = model.positions[v * 3 + 1] ?? 0
                const x = (model.positions[v * 3] ?? 0) + (sway.value ? swayAt(y, timeS) : 0)
                modelToWorld(BAY, turnRad, x, y, model.positions[v * 3 + 2] ?? 0, corner)
                point.addScaledVector(corner, weights[k] ?? 0)
            }
            const ink = PALETTE.ink.hex
            for (const [k, corner] of corners.entries()) {
                const next = corners[(k + 1) % 3] ?? corner
                gfx.debug.line(corner.x, corner.y, corner.z, next.x, next.y, next.z, yellow)
                gfx.debug.line(point.x, point.y, point.z, corner.x, corner.y, corner.z, ink)
                gfx.debug.label((weights[k] ?? 0).toFixed(2), corner.x, corner.y, corner.z, ink)
            }
            // The pixel on the screen and the place on the model it shows.
            gfx.debug.line(onWall.x, onWall.y, onWall.z, point.x, point.y, point.z, yellow, true)
            const handed = [fragment.nx, fragment.ny, fragment.nz].map((n) => n.toFixed(2)).join(' ')
            const returned = [0, 1, 2].map((k) => toByte(out[k] ?? 0)).join(' ')
            gfx.debug.label(`handed: facing ${handed}`, onWall.x, onWall.y + half * 7, onWall.z, yellow)
            gfx.debug.label(`returned: ${returned}`, onWall.x, onWall.y + half * 3, onWall.z, yellow)
        },

        lesson: () =>
            shadersLesson({
                swapped: () => chosen.value !== 'light',
                swaying: () => sway.value,
                tapped: () => tapped,
                broken: () => !shared.technique(),
            }),

        dispose() {
            gfx.scene.remove(wall.mesh)
            wall.dispose()
            stand.dispose()
        },
    }
}
