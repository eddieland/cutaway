import { BoxGeometry, BufferAttribute, Mesh } from 'three'
import type { BufferGeometry, Scene } from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

import type { StageUniforms } from '@cutaway/gfx'

import { createHallMaterial } from './hall.tsl.ts'
import { BAY_PITCH_M, BELT, FLOOR, GAMES, LAMPS, SCREEN, STAND, WALL, bayX } from './layout.ts'

type Paint = readonly [number, number, number]

/** What the gallery is made of, as the color each surface gives back: linear RGB. */
const PAINT = {
    // The floor's boards are painted by the shader; this is only what their edges show.
    floor: [0.1, 0.07, 0.05],
    wall: [0.1, 0.105, 0.12],
    skirting: [0.03, 0.03, 0.035],
    plinth: [0.78, 0.77, 0.74],
    bezel: [0.012, 0.012, 0.014],
    placard: [0.6, 0.6, 0.58],
    leather: [0.045, 0.03, 0.025],
    steel: [0.05, 0.05, 0.055],
    rubber: [0.018, 0.018, 0.02],
    card: [0.025, 0.04, 0.03],
} as const

function box(
    paint: Paint,
    width: number,
    height: number,
    depth: number,
    x: number,
    y: number,
    z: number,
    tiltRad = 0,
): BufferGeometry {
    const geometry = new BoxGeometry(width, height, depth)
    geometry.rotateX(tiltRad)
    geometry.translate(x, y, z)
    const count = geometry.getAttribute('position').count
    const colors = new Float32Array(count * 3)
    for (let v = 0; v < count; v++) {
        colors.set(paint, v * 3)
    }
    geometry.setAttribute('color', new BufferAttribute(colors, 3))
    return geometry
}

/**
 * The building, as one mesh and one draw: a gallery with a boarded floor and a dark back wall. In each bay a screen
 * hangs on the wall with a placard beside it, a white plinth stands in front, a conveyor climbs from the plinth to
 * the graphics card under the screen, a bench faces it all, and two lamps hang from a rail overhead. The light
 * itself is worked out in the material (hall.tsl.ts).
 */
export function buildHall(scene: Scene, stage: StageUniforms): { dispose: () => void } {
    const widthM = BAY_PITCH_M * GAMES.length + FLOOR.marginM * 2
    const floorMidZ = (WALL.z + FLOOR.frontZ) / 2
    const pieces = [
        box(PAINT.floor, widthM, FLOOR.thickM, FLOOR.frontZ - WALL.z, 0, -FLOOR.thickM / 2, floorMidZ),
        box(PAINT.wall, widthM, WALL.heightM, WALL.thickM, 0, WALL.heightM / 2, WALL.z - WALL.thickM / 2),
        box(PAINT.skirting, widthM, 0.14, 0.03, 0, 0.07, WALL.z + 0.015),
        box(PAINT.steel, widthM, 0.07, 0.07, 0, LAMPS.y + 0.2, LAMPS.z),
    ]
    const beltLengthM = Math.hypot(BELT.toY - BELT.fromY, BELT.toZ - BELT.fromZ)
    const beltTiltRad = Math.atan2(BELT.toY - BELT.fromY, BELT.fromZ - BELT.toZ)
    const beltMidY = (BELT.fromY + BELT.toY) / 2
    const beltMidZ = (BELT.fromZ + BELT.toZ) / 2
    for (let bay = 0; bay < GAMES.length; bay++) {
        const x = bayX(bay)
        const side = STAND.halfM * 2
        pieces.push(
            box(PAINT.plinth, side, STAND.heightM, side, x, STAND.heightM / 2, STAND.z),
            // The screen's case, and the arm that holds it off the wall.
            box(PAINT.bezel, SCREEN.widthM + 0.16, SCREEN.heightM + 0.16, 0.1, x, SCREEN.centerY, SCREEN.z - 0.06),
            box(PAINT.steel, 1, 1, SCREEN.z - WALL.z - 0.1, x, SCREEN.centerY, (SCREEN.z + WALL.z) / 2 - 0.05),
            box(PAINT.placard, 0.42, 0.6, 0.02, x + SCREEN.widthM / 2 + 0.7, 1.55, WALL.z + 0.01),
            // A bench to watch from: a pad on a steel frame.
            box(PAINT.leather, 2.4, 0.12, 0.62, x, 0.46, FLOOR.benchZ),
            box(PAINT.steel, 0.06, 0.4, 0.5, x - 1, 0.2, FLOOR.benchZ),
            box(PAINT.steel, 0.06, 0.4, 0.5, x + 1, 0.2, FLOOR.benchZ),
            // The conveyor: a belt on a tilted frame, up from the plinth to the card under the screen.
            box(PAINT.rubber, BELT.halfM * 2, 0.05, beltLengthM, x, beltMidY, beltMidZ, beltTiltRad),
            box(PAINT.steel, 0.05, 0.1, beltLengthM, x - BELT.halfM - 0.03, beltMidY, beltMidZ, beltTiltRad),
            box(PAINT.steel, 0.05, 0.1, beltLengthM, x + BELT.halfM + 0.03, beltMidY, beltMidZ, beltTiltRad),
            box(PAINT.steel, 0.06, BELT.toY, 0.06, x - BELT.halfM, BELT.toY / 2, BELT.toZ + 0.1),
            box(PAINT.steel, 0.06, BELT.toY, 0.06, x + BELT.halfM, BELT.toY / 2, BELT.toZ + 0.1),
            box(PAINT.card, 1.1, 0.32, 0.36, x, BELT.toY + 0.12, BELT.toZ - 0.12),
            // Two lamps on the rail: one for the plinth, one for the wall.
            box(PAINT.steel, 0.16, 0.3, 0.16, x - 0.3, LAMPS.y, LAMPS.z),
            box(PAINT.steel, 0.16, 0.3, 0.16, x + 0.3, LAMPS.y, LAMPS.z),
        )
    }
    const geometry = mergeGeometries(pieces)
    for (const piece of pieces) {
        piece.dispose()
    }
    const material = createHallMaterial(stage)
    const hall = new Mesh(geometry, material)
    hall.name = 'from-scratch-hall'
    hall.frustumCulled = false
    hall.matrixAutoUpdate = false
    hall.updateMatrix()
    scene.add(hall)

    return {
        dispose() {
            scene.remove(hall)
            geometry.dispose()
            material.dispose()
        },
    }
}
