import { Mesh } from 'three'
import type { BufferGeometry, Vector3 } from 'three'

import type { LessonStep, Mat4 } from '@cutaway/core'
import type { ExhibitContext } from '@cutaway/kit'

import { STAND, bayX } from './layout.ts'
import type { Model } from './mesh.ts'
import type { Light } from './programs.ts'
import { createSpecimenMaterial } from './specimen.tsl.ts'
import type { SpecimenMaterial } from './specimen.tsl.ts'
import type { Picture, Tally } from './technique.ts'

/** What every room is handed: the exhibit's context, and the one model they all draw. */
export interface RoomShared {
    readonly ctx: ExhibitContext
    readonly model: Model
    /** The model as the graphics card holds it. Shared: a room must not dispose it. */
    readonly geometry: BufferGeometry
    readonly light: Light
    /** The eye every 3D screen is drawn from (layout.ts, `EYE`), as a matrix for technique.ts. */
    readonly camera: Mat4
    /** Unit vector from the model towards that eye. */
    readonly toEye: readonly [number, number, number]
    /** The Technique switch: false while the visitor has it off. */
    readonly technique: () => boolean
    /** True once the visitor has touched anything. Rooms stop playing by themselves then. */
    readonly touched: () => boolean
}

/** What a room's machine did in its last frame: the HUD shows the visited room's. */
export interface RoomReport {
    readonly tally: Tally
    /** Times the light was worked out. */
    lit: number
    /** Bytes handed to the graphics card. */
    bytes: number
    /** Pixels in the picture, or 0 when the headline has no "of". */
    ofPx: number
    /** With the technique switched off: pixels that differ from the picture it would have drawn. */
    wrong: number
}

export interface Room {
    readonly report: RoomReport
    /** One fixed step of simulated time, while this room is the one being visited. */
    step?: (dtS: number) => void
    /** Draw this room's screens. While `visited`, also its X-ray: lines, labels, whatever follows a finger. */
    frame: (dtS: number, visited: boolean) => void
    lesson: () => LessonStep[]
    dispose: () => void
}

/** The model on a bay's stand, drawn by the graphics card, with a material of its own. */
export interface StandModel {
    readonly mesh: Mesh
    readonly shader: SpecimenMaterial
    /** Turn it on its stand. */
    turn: (turnRad: number) => void
    dispose: () => void
}

export function createStandModel(shared: RoomShared, bay: number, name: string): StandModel {
    const shader = createSpecimenMaterial(shared.ctx.gfx.stage)
    const mesh = new Mesh(shared.geometry, shader.material)
    mesh.name = name
    mesh.frustumCulled = false
    mesh.position.set(bayX(bay), STAND.heightM, STAND.z)
    mesh.scale.setScalar(STAND.modelScale)
    shared.ctx.gfx.scene.add(mesh)
    return {
        mesh,
        shader,
        turn(turnRad) {
            mesh.rotation.y = turnRad
        },
        dispose() {
            shared.ctx.gfx.scene.remove(mesh)
            shader.material.dispose()
        },
    }
}

/** A point of the model's own space, on bay `bay`'s stand and turned by `turnRad`, in the world. */
export function modelToWorld(bay: number, turnRad: number, x: number, y: number, z: number, out: Vector3): Vector3 {
    const cos = Math.cos(turnRad)
    const sin = Math.sin(turnRad)
    return out.set(
        bayX(bay) + (x * cos + z * sin) * STAND.modelScale,
        STAND.heightM + y * STAND.modelScale,
        STAND.z + (z * cos - x * sin) * STAND.modelScale,
    )
}

/** How fast the models turn on their stands, in radians a second. */
export const TURN_RAD_PER_S = 0.4

/** How many pixels of two pictures of one size differ: what a switched-off technique got wrong. */
export function differing(one: Picture, other: Picture): number {
    let count = 0
    const a = one.color
    const b = other.color
    for (let i = 0; i < a.length; i += 3) {
        const apart =
            Math.abs((a[i] ?? 0) - (b[i] ?? 0)) +
            Math.abs((a[i + 1] ?? 0) - (b[i + 1] ?? 0)) +
            Math.abs((a[i + 2] ?? 0) - (b[i + 2] ?? 0))
        if (apart > 0.004) {
            count += 1
        }
    }
    return count
}
