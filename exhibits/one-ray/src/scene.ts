import {
    BufferAttribute,
    BufferGeometry,
    DataTexture,
    FloatType,
    Mesh,
    NearestFilter,
    PlaneGeometry,
    RGBAFormat,
} from 'three'
import type { PerspectiveCamera, Scene } from 'three'
import { attribute } from 'three/tsl'

import { TraceFrame } from '@cutaway/gfx'

import {
    BOXES_WIDTH_PX,
    BOX_TEXELS,
    createBoxesMaterial,
    createOneRayMaterial,
    createScreenMaterial,
} from './one-ray.tsl.ts'
import type { OneRayMaterial } from './one-ray.tsl.ts'
import { wallColor } from './technique.ts'
import type { BoxScene } from './technique.ts'

/** How far in front of the eye the screen is held, in meters. */
export const SCREEN_M = 1.5

/** The six walls of a box: which way each faces, and its four corners as 0 (the least corner) or 1 (the greatest). */
const WALLS = [
    { n: [1, 0, 0], corners: [1, 0, 1, 1, 0, 0, 1, 1, 0, 1, 1, 1] },
    { n: [-1, 0, 0], corners: [0, 0, 0, 0, 0, 1, 0, 1, 1, 0, 1, 0] },
    { n: [0, 1, 0], corners: [0, 1, 1, 1, 1, 1, 1, 1, 0, 0, 1, 0] },
    { n: [0, -1, 0], corners: [0, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1] },
    { n: [0, 0, 1], corners: [0, 0, 1, 1, 0, 1, 1, 1, 1, 0, 1, 1] },
    { n: [0, 0, -1], corners: [1, 0, 0, 0, 0, 0, 0, 1, 0, 1, 1, 0] },
] as const

export interface OneRayScene {
    readonly trace: TraceFrame
    readonly rays: OneRayMaterial
    /** Put the screen in front of `camera`, filling its view exactly. */
    holdScreen: (camera: PerspectiveCamera) => void
    dispose: () => void
}

/** The boxes as a float texture: `BOX_TEXELS` texels a box. */
function packBoxes(boxes: BoxScene): DataTexture {
    const heightPx = Math.ceil((boxes.count * BOX_TEXELS) / BOXES_WIDTH_PX)
    const data = new Float32Array(BOXES_WIDTH_PX * heightPx * 4)
    for (let box = 0; box < boxes.count; box++) {
        data.set(boxes.min.subarray(box * 3, box * 3 + 3), box * 12)
        data.set(boxes.max.subarray(box * 3, box * 3 + 3), box * 12 + 4)
        data.set(boxes.color.subarray(box * 3, box * 3 + 3), box * 12 + 8)
    }
    const texture = new DataTexture(data, BOXES_WIDTH_PX, heightPx, RGBAFormat, FloatType)
    texture.name = 'one-ray-boxes'
    texture.minFilter = NearestFilter
    texture.magFilter = NearestFilter
    texture.needsUpdate = true
    return texture
}

/** The boxes as triangles, for the observer: one mesh, each wall painted the color a ray would find on it. */
function boxesGeometry(boxes: BoxScene): BufferGeometry {
    const positions = new Float32Array(boxes.count * 72)
    const colors = new Float32Array(boxes.count * 72)
    const indices = new Uint32Array(boxes.count * 36)
    const color = new Float32Array(3)
    for (let box = 0; box < boxes.count; box++) {
        WALLS.forEach((wall, w) => {
            wallColor(boxes, box, wall.n[0], wall.n[1], wall.n[2], color)
            const first = box * 24 + w * 4
            for (let c = 0; c < 4; c++) {
                for (let axis = 0; axis < 3; axis++) {
                    const from = wall.corners[c * 3 + axis] === 0 ? boxes.min : boxes.max
                    positions[(first + c) * 3 + axis] = from[box * 3 + axis] ?? 0
                }
                colors.set(color, (first + c) * 3)
            }
            indices.set([first, first + 1, first + 2, first, first + 2, first + 3], (box * 6 + w) * 6)
        })
    }
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new BufferAttribute(positions, 3))
    geometry.setAttribute('wallColor', new BufferAttribute(colors, 3))
    geometry.setIndex(new BufferAttribute(indices, 1))
    return geometry
}

/**
 * Everything E5.6 puts in the scene. Only two things are drawn by triangles: the screen, a rectangle held in front
 * of the camera that shows the traced picture, and the boxes themselves, which only the observer sees (layer 1).
 * From the camera's own place the screen fills the view, so what is on the canvas is the traced picture.
 */
export function buildOneRayScene(scene: Scene, boxes: BoxScene): OneRayScene {
    const data = packBoxes(boxes)
    const rays = createOneRayMaterial(data, boxes.count)
    const trace = new TraceFrame('one-ray', rays.material)

    const screenGeometry = new PlaneGeometry(1, 1)
    const screenMaterial = createScreenMaterial(trace.texture)
    const screen = new Mesh(screenGeometry, screenMaterial)
    screen.name = 'one-ray-screen'
    screen.frustumCulled = false
    scene.add(screen)

    const townGeometry = boxesGeometry(boxes)
    const townMaterial = createBoxesMaterial(attribute<'vec3'>('wallColor', 'vec3'))
    const town = new Mesh(townGeometry, townMaterial)
    town.name = 'one-ray-boxes'
    town.frustumCulled = false
    town.matrixAutoUpdate = false
    town.layers.set(1)
    scene.add(town)

    return {
        trace,
        rays,
        holdScreen(camera) {
            const halfHeight = SCREEN_M * Math.tan((camera.fov * Math.PI) / 360)
            screen.quaternion.copy(camera.quaternion)
            screen.position.set(0, 0, -SCREEN_M).applyQuaternion(camera.quaternion).add(camera.position)
            screen.scale.set(halfHeight * 2 * camera.aspect, halfHeight * 2, 1)
        },
        dispose() {
            scene.remove(screen, town)
            trace.dispose()
            rays.material.dispose()
            data.dispose()
            screenGeometry.dispose()
            screenMaterial.dispose()
            townGeometry.dispose()
            townMaterial.dispose()
        },
    }
}
