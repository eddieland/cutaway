/** The car: a slim racer with its wheels in the open, because the wheels are what the game is about. */
import { BufferAttribute, BufferGeometry, Group, Mesh, Vector3 } from 'three'
import type { MeshBasicNodeMaterial } from 'three/webgpu'

import { WHEELBASE_M } from './car.ts'
import type { Car } from './car.ts'
import { createGhostMaterial, createPrintMaterial, createShadowMaterial, createTireMaterial } from './print.tsl.ts'
import type { Inks } from './print.tsl.ts'
import { Shape } from './shapes.ts'

const FRONT_M = 1.38
const TRACK_M = 0.86
const WHEEL_M = 0.34

/** Along the body: place from the front axle's side (forward is +z), half width, height of belly and of back. */
const BODY: readonly (readonly [z: number, half: number, low: number, high: number])[] = [
    [2.2, 0.13, 0.3, 0.46],
    [2.12, 0.23, 0.22, 0.56],
    [1.7, 0.34, 0.16, 0.66],
    [1, 0.42, 0.13, 0.75],
    [0.42, 0.47, 0.12, 0.82],
    [0.1, 0.49, 0.12, 0.8],
    [-0.5, 0.49, 0.12, 0.82],
    [-0.75, 0.47, 0.12, 1.02],
    [-1.15, 0.41, 0.14, 0.95],
    [-1.75, 0.3, 0.2, 0.78],
    [-2.25, 0.14, 0.32, 0.62],
    [-2.32, 0.05, 0.42, 0.54],
]
const SIDES = 14

function bodyShape(paint: number, stripe: number): BufferGeometry {
    const shape = new Shape()
    const rings = BODY.map(([z, half, low, high]) =>
        Array.from({ length: SIDES }, (_, i) => {
            const turn = (i / SIDES) * Math.PI * 2 + Math.PI / SIDES
            const c = Math.cos(turn)
            const s = Math.sin(turn)
            // Between an ellipse and a box, so that it has shoulders.
            const square = 1 / Math.max(Math.abs(c), Math.abs(s)) ** 0.35
            return new Vector3(c * half * square, (low + high) / 2 + s * ((high - low) / 2) * square, z)
        }),
    )
    shape.loft(rings, (row, side) => {
        const top = side === 2 || side === 3
        const open = (row === 5 || row === 4) && side >= 2 && side <= 3
        if (open) {
            return 0x1b1b2a
        }
        return top || row === 1 ? stripe : paint
    })
    // Driver, screen, a round for the number, exhausts, a small tail.
    shape.ball(0, 0.98, -0.32, 0.17, 0.19, stripe)
    shape.box(0, 0.97, -0.17, 0.26, 0.08, 0.08, 0x1b1b2a)
    shape.box(0, 0.8, 0.28, 0.5, 0.17, 0.03, 0xbfe9ff)
    for (const side of [-1, 1]) {
        shape.cone(side * 0.5, 0.36, 0.72, 0.001, 0.001, 0.001, 5, stripe)
        shape.rod(new Vector3(side * 0.3, 0.42, -0.9), new Vector3(side * 0.38, 0.44, -2.45), 0.055, 0xd8d8e6)
        for (const z of [FRONT_M, FRONT_M - WHEELBASE_M]) {
            const out = side * (TRACK_M - 0.12)
            shape.rod(new Vector3(side * 0.24, 0.52, z + 0.14), new Vector3(out, 0.42, z), 0.024, 0xd8d8e6)
            shape.rod(new Vector3(side * 0.24, 0.52, z - 0.14), new Vector3(out, 0.42, z), 0.024, 0xd8d8e6)
            shape.rod(new Vector3(side * 0.26, 0.24, z + 0.12), new Vector3(out, 0.26, z), 0.024, 0xd8d8e6)
        }
    }
    return shape.build()
}

function ring(x: number, radius: number): Vector3[] {
    return Array.from({ length: 16 }, (_, i) => {
        const turn = (i / 16) * Math.PI * 2
        return new Vector3(x, Math.sin(turn) * radius, Math.cos(turn) * radius)
    })
}

function wheelShape(rim: number, wide: number): BufferGeometry {
    const shape = new Shape()
    const h = wide / 2
    shape.loft(
        [
            ring(-h, 0.001),
            ring(-h, WHEEL_M * 0.56),
            ring(-h, WHEEL_M * 0.9),
            ring(-h * 0.8, WHEEL_M),
            ring(h * 0.8, WHEEL_M),
            ring(h, WHEEL_M * 0.9),
            ring(h, WHEEL_M * 0.56),
            ring(h, 0.001),
        ],
        (row, side) => (row === 0 || row === 6 ? (side % 4 === 0 ? 0x2a2a3a : rim) : 0x2b2a3c),
    )
    return shape.build()
}

function shadowShape(): BufferGeometry {
    const geometry = new BufferGeometry()
    const [w, l] = [1.35, 2.75]
    geometry.setAttribute(
        'position',
        new BufferAttribute(new Float32Array([-w, 0, l, w, 0, l, w, 0, -l, -w, 0, l, w, 0, -l, -w, 0, -l]), 3),
    )
    geometry.setAttribute('uv', new BufferAttribute(new Float32Array([0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1]), 2))
    return geometry
}

export interface CarModel {
    readonly root: Group
    /** Show the car as it is. `spinM` is how far the wheels have rolled. */
    pose: (car: Car, height: number, grade: number, bank: number, spinM: number) => void
    dispose: () => void
}

export function createCarModel(inks: Inks, paint: number, stripe: number, ghost: boolean): CarModel {
    const name = ghost ? 'ghost-car' : 'car'
    const root = new Group()
    root.name = name
    const own: { dispose: () => void }[] = []
    const keep = <T extends { dispose: () => void }>(thing: T): T => {
        own.push(thing)
        return thing
    }
    const paintwork = keep(ghost ? createGhostMaterial(inks) : createPrintMaterial(inks))
    const body = new Mesh(keep(bodyShape(paint, stripe)), paintwork)
    body.name = `${name}-body`
    body.frustumCulled = false
    const tilt = new Group()
    tilt.name = `${name}-springs`
    tilt.add(body)
    root.add(tilt)
    const wheels: { turn: Group; roll: Mesh; push: { value: number }; front: boolean }[] = []
    for (const [index, z] of [FRONT_M, FRONT_M - WHEELBASE_M].entries()) {
        const front = index === 0
        const geometry = keep(wheelShape(stripe, front ? 0.24 : 0.32))
        const tire: { material: MeshBasicNodeMaterial; push: { value: number } } = ghost
            ? { material: paintwork, push: { value: 0 } }
            : createTireMaterial(inks)
        keep(tire.material)
        for (const side of [-1, 1]) {
            const turn = new Group()
            turn.name = `${name}-wheel-${front ? 'front' : 'rear'}-${side < 0 ? 'right' : 'left'}`
            turn.position.set(side * TRACK_M, WHEEL_M, z)
            const roll = new Mesh(geometry, tire.material)
            roll.name = `${turn.name}-tire`
            roll.frustumCulled = false
            turn.add(roll)
            root.add(turn)
            wheels.push({ turn, roll, push: tire.push, front })
        }
    }
    if (!ghost) {
        const shadow = new Mesh(keep(shadowShape()), keep(createShadowMaterial(inks)))
        shadow.name = 'car-shadow'
        shadow.position.y = 0.03
        shadow.frustumCulled = false
        root.add(shadow)
    }
    return {
        root,
        pose(car, height, grade, bank, spinM) {
            // The game's plane is x forward, y left; three's is x, -z.
            root.position.set(car.x, height, -car.y)
            root.rotation.set(-Math.atan(grade), car.heading + Math.PI / 2, Math.atan(bank), 'YXZ')
            // The body moves more than a real one would: weight has to be seen from ten meters behind.
            tilt.rotation.set((-car.dive / 9.81) * 0.062, 0, (car.lean / 9.81) * 0.07)
            const light = Math.max(-0.06, Math.min(0.16, (9.81 - car.weight) * 0.02))
            tilt.position.y = light - Math.abs(car.dive) * 0.0016
            for (const wheel of wheels) {
                wheel.turn.rotation.y = wheel.front ? car.wheelAngle : 0
                wheel.roll.rotation.x = (spinM / WHEEL_M) % (Math.PI * 2)
                wheel.push.value = Math.max(0, wheel.front ? car.pushFront : car.pushRear)
            }
        },
        dispose() {
            for (const thing of own) {
                thing.dispose()
            }
        },
    }
}

/** The slip a wheel shows beyond its best, for smoke and sound. */
export function slideOf(car: Car): number {
    return Math.max(0, Math.max(car.pushFront, car.pushRear) - 1.12)
}
