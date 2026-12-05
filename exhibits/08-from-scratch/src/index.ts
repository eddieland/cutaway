import { PALETTE, lookAt, mat4, multiply, perspective } from '@cutaway/core'
import { OrbitRig } from '@cutaway/gfx'
import { CATALOG, catalogEntry, defineExhibit } from '@cutaway/kit'
import type { ExhibitContext, ExhibitInstance } from '@cutaway/kit'

import { buildHall } from './hall.ts'
import { EYE, PICTURE_ASPECT, ROOMS, SCREEN, bayX } from './layout.ts'
import { createHallLesson } from './lesson.ts'
import type { Light } from './programs.ts'
import { createErasRoom } from './room-eras.ts'
import { createHardwareRoom } from './room-hardware.ts'
import { createPixelsRoom } from './room-pixels.ts'
import { createShadersRoom } from './room-shaders.ts'
import { createTrianglesRoom } from './room-triangles.ts'
import type { Room, RoomShared } from './rooms.ts'
import { buildSpecimen, createSpecimenGeometry, readPalette } from './specimen.ts'

const HALL = 'hall'
/** Playing itself (the gallery's front page), the exhibit stays this long at the door and in each room. */
const TOUR_STOP_S = 9
/** The view camera's upright field of view, in degrees. */
const FOV_DEG = 40
/** From the door the camera looks along the row of screens, this far round from square on. */
const HALL_YAW_RAD = 0.8

async function mount(ctx: ExhibitContext): Promise<ExhibitInstance> {
    const { gfx, panel, hud } = ctx
    const { stage } = gfx

    // ----- The one model every room draws, for script and for the graphics card -----
    const model = buildSpecimen(gfx.artKit, await readPalette(gfx.renderer, gfx.artKit.texture))
    const geometry = createSpecimenGeometry(model)
    const hall = buildHall(gfx.scene, stage)
    // Script lights with the stage's own numbers, so its pictures and the card's agree.
    const light: Light = {
        dir: [stage.keyDirection.value.x, stage.keyDirection.value.y, stage.keyDirection.value.z],
        key: [stage.keyColor.value.r, stage.keyColor.value.g, stage.keyColor.value.b],
        sky: [stage.skyColor.value.r, stage.skyColor.value.g, stage.skyColor.value.b],
        ground: [stage.groundColor.value.r, stage.groundColor.value.g, stage.groundColor.value.b],
    }
    const eyeAway = Math.hypot(EYE.x, EYE.y - EYE.targetY, EYE.z)
    const camera = multiply(
        mat4(),
        perspective(mat4(), EYE.fovRad, PICTURE_ASPECT, EYE.nearM, EYE.farM, true),
        lookAt(mat4(), EYE.x, EYE.y, EYE.z, 0, EYE.targetY, 0),
    )

    // ----- Controls: where you are, and the switch that breaks whatever that room teaches -----
    const where = panel.choice({
        id: 'room',
        label: 'Room',
        value: HALL,
        primary: true,
        options: [{ value: HALL, label: 'hall' }, ...ROOMS.map((room) => ({ value: room.id, label: room.title }))],
    })
    const technique = panel.toggle({ id: 'works', label: 'Technique', value: true, primary: true, breakIt: true })
    // The front page walks the rooms by itself. A film of the exhibit says where to be, and turns this off.
    ctx.params.register({ kind: 'bool', id: 'tour', value: true })
    let touched = false
    const shared: RoomShared = {
        ctx,
        model,
        geometry,
        light,
        camera,
        toEye: [EYE.x / eyeAway, (EYE.y - EYE.targetY) / eyeAway, EYE.z / eyeAway],
        technique: () => technique.value,
        touched: () => touched,
    }
    const rooms: readonly Room[] = [
        createPixelsRoom(shared),
        createTrianglesRoom(shared),
        createHardwareRoom(shared),
        createShadersRoom(shared),
        createErasRoom(shared),
    ]
    const roomIndex = (): number => ROOMS.findIndex((room) => room.id === where.value)

    // ----- HUD: what the visited room's machine did this frame -----
    const coloredHud = hud.headline('pixels colored')
    const verticesHud = hud.counter('vertices', 'corners landed')
    const trianglesHud = hud.counter('tris', 'triangles filled')
    const testedHud = hud.counter('tested', 'pixels tested')
    const litHud = hud.counter('lit', 'light sums')
    const bytesHud = hud.counter('bytes', 'bytes to the card')
    const wrongHud = hud.counter('wrong', 'pixels wrong')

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
     * Point the rig at a room, or down the whole hall for -1, far enough back that it fits this screen's shape. On
     * a wide screen the controls cover the right and the captions the bottom, so the subject sits up and to the
     * left of the middle.
     */
    const aim = (index: number): void => {
        const halfFov = Math.tan((FOV_DEG * Math.PI) / 360)
        const wide = gfx.aspect > 1.2
        if (index === -1) {
            // From the door: the five bays as a row that runs away from you.
            rig.distanceM = wide ? 21 : 36
            rig.pitchRad = 0.2
            rig.yawRad = HALL_YAW_RAD
            rig.target.set(bayX(1) + 1, wide ? 0.6 : 2.2, 0)
        } else {
            rig.distanceM = Math.max(15, 3.1 / (halfFov * gfx.aspect))
            rig.pitchRad = 0.13
            rig.yawRad = wide ? 0.2 : 0
            const halfHeightM = rig.distanceM * halfFov
            rig.target.set(bayX(index) + (wide ? halfHeightM * gfx.aspect * 0.24 : 0), wide ? 1.2 : 2.1, -0.2)
        }
        fogNearM = rig.distanceM + (index === -1 ? 14 : 5)
        fogFarM = rig.distanceM + (index === -1 ? 70 : 26)
    }
    /** Everything that follows from being somewhere new: the camera and the captions. */
    const arrive = (index: number, first: boolean): void => {
        shownIndex = index
        aim(index)
        if (first || ctx.mode === 'shot') {
            rig.settle()
            gfx.view.fogNearM = fogNearM
            gfx.view.fogFarM = fogFarM
        } else {
            rig.glideFrom(cull, 1.4)
            // Each room starts with its technique working.
            technique.value = true
        }
        const room = rooms[index]
        ctx.lesson.setSteps(
            room === undefined ? createHallLesson({ inRoom: () => where.value !== HALL }) : room.lesson(),
        )
    }
    arrive(roomIndex(), true)
    ctx.bindPose(
        'cam',
        6,
        () => rig.getPose(),
        (pose) => rig.setPose(pose),
    )

    // Each room points at the exhibit that takes its idea further.
    const deeperLabels = ROOMS.map((info) => {
        const deeper = CATALOG.find((meta) => meta.id === info.deeper)
        return deeper === undefined ? '' : `next: ${deeper.number} ${deeper.title}`
    })

    let frames = 0
    return {
        update(dtS) {
            // Simulated time belongs to the visited room; from the door, to every room that wants it.
            for (const [index, room] of rooms.entries()) {
                if (shownIndex === -1 || shownIndex === index) {
                    room.step?.(dtS)
                }
            }
        },

        frame(dtS) {
            const { intents } = ctx
            touched ||= intents.touched
            if (ctx.mode === 'hero' && ctx.params.bool('tour')) {
                const stop = Math.floor(ctx.clock.timeS / TOUR_STOP_S) % (ROOMS.length + 1)
                where.value = stop === 0 ? HALL : (ROOMS[stop - 1]?.id ?? HALL)
            }
            const index = roomIndex()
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

            // ----- The rooms: the visited one every frame, and one other in turn, so no screen stands still -----
            frames += 1
            const turn = frames % rooms.length
            for (const [each, room] of rooms.entries()) {
                if (each === index || each === turn || frames <= rooms.length) {
                    room.frame(dtS, each === index)
                }
            }
            for (const [each, info] of ROOMS.entries()) {
                const hex = each === index ? PALETTE.frustum.hex : PALETTE.ink.hex
                const y = SCREEN.centerY + SCREEN.heightM / 2 + 0.55
                gfx.debug.label(`${each + 1} ${info.title}`, bayX(each), y, SCREEN.z, hex)
                if (each === index) {
                    gfx.debug.label(deeperLabels[each] ?? '', bayX(each), 0.1, 4.5, PALETTE.ink.hex)
                }
            }

            // ----- HUD: the visited room's numbers, or every room's added up from the door -----
            let colored = 0
            let vertices = 0
            let triangles = 0
            let tested = 0
            let lit = 0
            let bytes = 0
            let wrong = 0
            for (const [each, room] of rooms.entries()) {
                if (index !== -1 && each !== index) {
                    continue
                }
                colored += room.report.tally.colored
                vertices += room.report.tally.vertices
                triangles += room.report.tally.triangles
                tested += room.report.tally.tested
                lit += room.report.lit
                bytes += room.report.bytes
                wrong += room.report.wrong
            }
            const ofPx = rooms[index]?.report.ofPx ?? 0
            coloredHud.set(colored, ofPx > 0 ? ofPx : undefined)
            verticesHud.set(vertices)
            trianglesHud.set(triangles)
            testedHud.set(tested)
            litHud.set(lit)
            bytesHud.set(bytes)
            wrongHud.set(wrong)
        },

        dispose() {
            for (const room of rooms) {
                room.dispose()
            }
            hall.dispose()
            geometry.dispose()
        },
    }
}

export const exhibit = defineExhibit({
    meta: catalogEntry('08-from-scratch'),
    shots: {
        // The hook: the hall from the door, five screens lit.
        hall: { query: 'room=hall', frames: 12 },
        // Room one, the Lens on the screen: a pixel as three numbers.
        pixels: { query: 'room=pixels&lens=circle&lensr=110&lx=0.5&ly=0.36', frames: 12 },
        layers: { query: 'room=pixels&layers=1', frames: 12 },
        pixelsBroken: { query: 'room=pixels&works=0', frames: 12 },
        // Room two, the frame stopped partway, and the depth each pixel keeps.
        triangles: { query: 'room=triangles&tris=150', frames: 12 },
        depth: { query: 'room=triangles&lens=wipe&lx=0.56', frames: 12 },
        trianglesBroken: { query: 'room=triangles&works=0', frames: 12 },
        hardware: { query: 'room=hardware&workers=4', frames: 12 },
        hardwareBroken: { query: 'room=hardware&workers=4&works=0', frames: 12 },
        shaders: { query: 'room=shaders&program=normal&sway=1', frames: 12 },
        shadersBroken: { query: 'room=shaders&works=0', frames: 12 },
        lines: { query: 'room=eras&era=0', frames: 12 },
        sprites: { query: 'room=eras&era=1', frames: 12 },
        flat: { query: 'room=eras&era=2', frames: 12 },
        vertexLit: { query: 'room=eras&era=3', frames: 12 },
        pixelLit: { query: 'room=eras&era=4', frames: 12 },
        erasBroken: { query: 'room=eras&era=3&works=0', frames: 12 },
    },
    clip: {
        query: 'room=hall&tour=0',
        beats: [
            { atS: 2, query: 'room=triangles', label: 'A picture, one triangle at a time' },
            { atS: 5.5, query: 'room=eras&era=4', label: 'Fifty years in one model' },
        ],
        seconds: 8,
    },
    mount,
})
