import { BoxGeometry, Mesh } from 'three'
import type { BufferGeometry, Scene } from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

import { computeTownBounds, sortByKind } from '@cutaway/core'
import type { LoosePlacement } from '@cutaway/core'
import { InstanceSet, buildInstances } from '@cutaway/gfx'
import type { ArtKit, StageUniforms } from '@cutaway/gfx'

import { createHallMaterial } from './hall.tsl.ts'
import { BAY_PITCH_M, FLOOR, ROOMS, SCREEN, STAND, bayX } from './layout.ts'

/** Kit models that furnish the hall, in kind order. */
const FURNITURE = ['streetlight', 'bench', 'bush', 'box_A', 'trash_A'] as const

function box(width: number, height: number, depth: number, x: number, y: number, z: number): BufferGeometry {
    const geometry = new BoxGeometry(width, height, depth)
    geometry.translate(x, y, z)
    return geometry
}

/**
 * The building: a floor, and in each bay a stand and the frame its screen hangs in, merged into one mesh and one
 * draw. Lamps, benches and plants from the art kit furnish it through the gallery's usual instancing.
 */
export function buildHall(scene: Scene, stage: StageUniforms, kit: ArtKit): { dispose: () => void } {
    const widthM = BAY_PITCH_M * ROOMS.length + FLOOR.marginM * 2
    const pieces = [box(widthM, FLOOR.thickM, FLOOR.depthM, 0, -FLOOR.thickM / 2, 0)]
    const loose: LoosePlacement = { x: [], z: [], yaw: [], scale: [], kind: [] }
    const add = (kind: number, x: number, z: number, yaw: number, scale: number): void => {
        loose.kind.push(kind)
        loose.x.push(x)
        loose.z.push(z)
        loose.yaw.push(yaw)
        loose.scale.push(scale)
    }
    for (let bay = 0; bay < ROOMS.length; bay++) {
        const x = bayX(bay)
        const frameW = SCREEN.widthM + 0.36
        const frameH = SCREEN.heightM + 0.36
        const legH = SCREEN.centerY - frameH / 2
        pieces.push(
            box(STAND.halfM * 2, STAND.heightM, STAND.halfM * 2, x, STAND.heightM / 2, STAND.z),
            box(frameW, frameH, 0.24, x, SCREEN.centerY, SCREEN.z - 0.14),
            box(0.24, legH, 0.24, x - frameW / 2 + 0.3, legH / 2, SCREEN.z - 0.14),
            box(0.24, legH, 0.24, x + frameW / 2 - 0.3, legH / 2, SCREEN.z - 0.14),
        )
        // A lamp each side of the screen, a bench to watch from, and plants at the back corners.
        add(0, x - 3.1, SCREEN.z + 0.5, Math.PI / 2, 3.4)
        add(0, x + 3.1, SCREEN.z + 0.5, -Math.PI / 2, 3.4)
        add(1, x + (bay % 2 === 0 ? 3.3 : -3.3), 3.9, bay % 2 === 0 ? -0.5 : 0.5, 2.6)
        add(2, x - 4.1, SCREEN.z - 0.6, bay * 1.3, 2.8)
        add(2, x + 4.2, SCREEN.z - 0.2, bay * 2.1 + 1, 2.2)
        add(3, x - 3.7, 3.4, bay * 0.9, 2)
        add(4, x + 2.4, 4.4, bay * 1.7, 2.4)
    }
    const geometry = mergeGeometries(pieces)
    for (const piece of pieces) {
        piece.dispose()
    }
    const material = createHallMaterial(stage)
    const hall = new Mesh(geometry, material)
    hall.name = 'e08-hall'
    hall.frustumCulled = false
    hall.matrixAutoUpdate = false
    hall.updateMatrix()

    const placement = sortByKind(loose, FURNITURE.length, loose.kind.length)
    const models = FURNITURE.map((name) => kit.model(name))
    const bounds = computeTownBounds(placement, models)
    const { data, runs } = buildInstances(
        placement,
        bounds,
        models,
        FURNITURE.map((name) => (name === 'bush' ? 0.1 : 0)),
    )
    const furniture = new InstanceSet({ kit, stage, runs, data })
    furniture.object.name = 'e08-furniture'
    scene.add(hall, furniture.object)

    return {
        dispose() {
            scene.remove(hall, furniture.object)
            furniture.dispose()
            geometry.dispose()
            material.dispose()
        },
    }
}
