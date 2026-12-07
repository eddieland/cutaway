import { Vector3 } from 'three'

import { PALETTE } from '@cutaway/core'

import { EYE, PICTURE_ASPECT, SCREEN, STAND, bayX } from './layout.ts'
import { trianglesLesson } from './lesson.ts'
import { createProjected, fillModel, projectModel } from './mesh.ts'
import { createPrograms } from './programs.ts'
import { TURN_RAD_PER_S, createStandModel, differing, modelToWorld } from './rooms.ts'
import type { Room, RoomShared } from './rooms.ts'
import { clearPicture, createPicture, createTally, resetTally } from './technique.ts'
import { PixelWall } from './wall.ts'

const BAY = 1
const WIDTH_PX = 96
const HEIGHT_PX = WIDTH_PX / PICTURE_ASPECT
/** Left alone, the picture builds itself over this long, holds, and starts again. */
const BUILD_S = 7
const HOLD_S = 4
/** The film drawn in front of the eye, where the picture forms: this far from it, in the model's units. */
const FILM_M = 1.1

/**
 * Room two: 3D. The model on the stand is real; the screen behind it shows what an eye in front of it sees,
 * worked out by technique.ts one triangle at a time: land the three corners (`project`), fill between them
 * (`fillTriangle`), and keep whatever is nearest. The slider stops the frame partway, and the lines in the room
 * show the triangle being drawn travelling from the model, through the film, to the eye.
 */
export function createTrianglesRoom(shared: RoomShared): Room {
    const { ctx, model } = shared
    const { gfx, panel } = ctx
    panel.section('Triangles')
    const drawn = panel.slider({
        id: 'tris',
        label: 'Triangles drawn',
        min: 0,
        max: model.triangleCount,
        step: 1,
        value: 0,
        format: (value) => (value === 0 ? 'all' : String(value)),
    })

    const wall = new PixelWall(gfx.stage, {
        name: 'from-scratch-triangles-screen',
        maxWidthPx: WIDTH_PX,
        maxHeightPx: HEIGHT_PX,
        widthM: SCREEN.widthM,
        heightM: SCREEN.heightM,
        lensShowsDepth: true,
    })
    wall.mesh.position.set(bayX(BAY), SCREEN.centerY, SCREEN.z)
    gfx.scene.add(wall.mesh)
    const stand = createStandModel(shared, BAY, 'from-scratch-triangles-model')

    const picture = createPicture(WIDTH_PX, HEIGHT_PX)
    const projected = createProjected(model)
    const reference = createPicture(WIDTH_PX, HEIGHT_PX)
    const aside = createTally()
    const report = { tally: createTally(), lit: 0, bytes: 0, ofPx: WIDTH_PX * HEIGHT_PX, wrong: 0 }
    const program = createPrograms(shared.light, report).light
    const options = { depthTest: true, blend: true, perspective: true }
    let visitedS = 0

    // The eye and its film, in the world: fixed, since it is the model that turns.
    const eye = modelToWorld(BAY, 0, EYE.x, EYE.y, EYE.z, new Vector3())
    const target = modelToWorld(BAY, 0, 0, EYE.targetY, 0, new Vector3())
    const forward = target.clone().sub(eye).normalize()
    const right = new Vector3(1, 0, 0)
    const up = right.clone().cross(forward)
    const filmHalfH = Math.tan(EYE.fovRad / 2) * FILM_M * STAND.modelScale
    const filmHalfW = filmHalfH * PICTURE_ASPECT
    const filmCenter = eye.clone().addScaledVector(forward, FILM_M * STAND.modelScale)
    const a = new Vector3()
    const b = new Vector3()
    /** A place on the picture, in pixels, as the place on the film where it formed. */
    const onFilm = (xPx: number, yPx: number, out: Vector3): Vector3 =>
        out
            .copy(filmCenter)
            .addScaledVector(right, (xPx / WIDTH_PX - 0.5) * 2 * filmHalfW)
            .addScaledVector(up, (0.5 - yPx / HEIGHT_PX) * 2 * filmHalfH)
    const line = (from: Vector3, to: Vector3, hex: number, dashed = false): void => {
        gfx.debug.line(from.x, from.y, from.z, to.x, to.y, to.z, hex, dashed)
    }

    return {
        report,

        frame(dtS, visited) {
            const turnRad = ctx.clock.timeS * TURN_RAD_PER_S
            stand.turn(turnRad)

            // ----- How much of the frame to draw: all of it, the slider's share, or the build that plays itself -----
            visitedS = visited ? visitedS + dtS : 0
            let count = drawn.value === 0 ? model.triangleCount : drawn.value
            const building = drawn.value === 0 && visited && ctx.mode !== 'shot' && !shared.touched()
            if (building) {
                const phase = visitedS % (BUILD_S + HOLD_S)
                count = Math.min(model.triangleCount, Math.ceil((phase / BUILD_S) * model.triangleCount))
            }

            // ----- The frame: clear, land every corner, fill the triangles in the order the model lists them -----
            resetTally(report.tally)
            report.lit = 0
            clearPicture(picture, 0.012, 0.016, 0.03)
            projectModel(model, shared.camera, turnRad, picture, projected, report.tally)
            options.depthTest = shared.technique()
            fillModel(model, projected, picture, program, options, report.tally, 0, count)
            report.wrong = 0
            if (!options.depthTest && visited) {
                // What the test would have kept, drawn aside, to count the pixels that now show the wrong thing.
                const lit = report.lit
                options.depthTest = true
                clearPicture(reference, 0.012, 0.016, 0.03)
                fillModel(model, projected, reference, program, options, aside, 0, count)
                report.wrong = differing(picture, reference)
                report.lit = lit
            }
            wall.show(picture)
            report.bytes = wall.bytes

            if (!visited) {
                return
            }
            // ----- X-ray: the eye, its film, and the journey of the triangle drawn last -----
            for (let corner = 0; corner < 4; corner++) {
                const x = corner === 0 || corner === 3 ? 0 : WIDTH_PX
                const y = corner < 2 ? 0 : HEIGHT_PX
                const nextX = corner === 0 || corner === 1 ? WIDTH_PX : 0
                const nextY = corner === 1 || corner === 2 ? HEIGHT_PX : 0
                line(eye, onFilm(x, y, a), PALETTE.frustum.hex)
                line(onFilm(x, y, a), onFilm(nextX, nextY, b), PALETTE.frustum.hex)
            }
            gfx.debug.sphere(eye.x, eye.y, eye.z, 0.12, PALETTE.frustum.hex)
            gfx.debug.label('the eye', eye.x, eye.y + 0.3, eye.z, PALETTE.frustum.hex)
            if (count >= model.triangleCount && !building) {
                return
            }
            const last = Math.max(0, count - 1)
            for (let side = 0; side < 3; side++) {
                const from = model.indices[last * 3 + side] ?? 0
                const to = model.indices[last * 3 + ((side + 1) % 3)] ?? 0
                const p = model.positions
                modelToWorld(BAY, turnRad, p[from * 3] ?? 0, p[from * 3 + 1] ?? 0, p[from * 3 + 2] ?? 0, a)
                modelToWorld(BAY, turnRad, p[to * 3] ?? 0, p[to * 3 + 1] ?? 0, p[to * 3 + 2] ?? 0, b)
                // The triangle on the model, and each corner's line of sight to the eye.
                line(a, b, PALETTE.nodeSplit.hex)
                line(a, eye, PALETTE.ink.hex, true)
                // Where those lines cross the film is where `project` landed the corners.
                const landedFrom = projected.corners[from]
                const landedTo = projected.corners[to]
                if (landedFrom !== undefined && landedTo !== undefined) {
                    line(
                        onFilm(landedFrom.x, landedFrom.y, a),
                        onFilm(landedTo.x, landedTo.y, b),
                        PALETTE.nodeSplit.hex,
                    )
                }
            }
            gfx.debug.label(`triangle ${count} of ${model.triangleCount}`, a.x, a.y + 0.25, a.z, PALETTE.nodeSplit.hex)
        },

        lesson: () =>
            trianglesLesson({
                stepped: () => drawn.value !== 0,
                lensOn: () => ctx.lens.mode.value !== 'off',
                broken: () => !shared.technique(),
            }),

        dispose() {
            gfx.scene.remove(wall.mesh)
            wall.dispose()
            stand.dispose()
        },
    }
}
