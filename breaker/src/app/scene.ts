/** The sea, the sky, the spray and the board, moved to where the rider is. */
import {
    BufferAttribute,
    BufferGeometry,
    DoubleSide,
    DynamicDrawUsage,
    Group,
    InstancedBufferAttribute,
    InstancedMesh,
    Matrix4,
    Mesh,
    MeshBasicMaterial,
    PlaneGeometry,
    Quaternion,
    Scene,
    SphereGeometry,
    Vector3,
} from 'three'
import type { PerspectiveCamera } from 'three'
import { uniform } from 'three/tsl'

import type { Rider } from '../core/rider.ts'
import { paceAt } from '../core/rider.ts'
import { createRng } from '../core/rng.ts'
import { Curve, FACE, createSlice, rowOf, sliceAt, smooth } from '../core/wave.ts'
import { createMood, moodAt, parts } from './moods.ts'
import {
    LINES,
    createDropMaterial,
    createLight,
    createSeaMaterial,
    createSkyMaterial,
    createSprayMaterial,
} from './sea.tsl.ts'
import { columnTexture, paintWater, sliceTexture } from './textures.ts'

const LIP_POINTS = 256
/** What of the light goes with the water, and not with the rider. */
const WATER = ['deep', 'jade', 'glow', 'foam'] as const
const DROPS = 420
const FLECKS = 260

function gridGeometry(columns: number): BufferGeometry {
    const position = new Float32Array(columns * LINES * 3)
    const index = new Uint32Array((columns - 1) * (LINES - 1) * 6)
    for (let c = 0; c < columns; c++) {
        for (let l = 0; l < LINES; l++) {
            const at = (c * LINES + l) * 3
            position[at] = c
            position[at + 1] = l
        }
    }
    let i = 0
    for (let c = 0; c + 1 < columns; c++) {
        for (let l = 0; l + 1 < LINES; l++) {
            const a = c * LINES + l
            for (const corner of [a, a + 1, a + LINES, a + 1, a + LINES + 1, a + LINES]) {
                index[i++] = corner
            }
        }
    }
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new BufferAttribute(position, 3))
    geometry.setIndex(new BufferAttribute(index, 1))
    return geometry
}

/** A board seen from where the rider stands: pale, narrow, drawn to a point, with a dark string of wood. */
function boardMesh(): Group {
    const board = new Group()
    board.name = 'board'
    const rows = 40
    /** One strip along the board between two shares of its half width. */
    const strip = (name: string, color: number, from: number, to: number, lift: number): void => {
        const position: number[] = []
        const index: number[] = []
        for (let i = 0; i <= rows; i++) {
            const t = i / rows
            const half = 0.25 * Math.sqrt(Math.max(0, 1 - t ** 2.6)) * (0.8 + 0.2 * Math.min(1, t * 3))
            const rise = 0.42 * Math.max(0, t - 0.4) ** 2 + lift
            const x = -0.7 + t * 2.25
            position.push(x, rise - 0.03 * from ** 2, half * from, x, rise - 0.03 * to ** 2, half * to)
            if (i < rows) {
                const a = i * 2
                index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2)
            }
        }
        const geometry = new BufferGeometry()
        geometry.setAttribute('position', new BufferAttribute(new Float32Array(position), 3))
        geometry.setIndex(index)
        const mesh = new Mesh(geometry, new MeshBasicMaterial({ color, side: DoubleSide }))
        mesh.name = name
        mesh.frustumCulled = false
        board.add(mesh)
    }
    strip('board-deck-left', 0x8d7f78, -0.94, -0.03, 0)
    strip('board-deck-right', 0xa8988a, 0.03, 0.94, 0)
    strip('board-stringer', 0x1a1c33, -0.05, 0.05, 0.002)
    strip('board-rail-left', 0xe0662a, -1, -0.92, 0.002)
    strip('board-rail-right', 0xe0662a, 0.92, 1, 0.002)
    return board
}

export function buildScene(columns: number, drops: number) {
    const scene = new Scene()
    scene.name = 'breaker'
    const light = createLight()
    const noise = paintWater()
    const table = columnTexture(columns, 6)
    const lip = columnTexture(LIP_POINTS, 2)

    const sea = new Mesh(
        gridGeometry(columns),
        createSeaMaterial({ slices: sliceTexture(), columns: table.texture, noise }, columns, light),
    )
    sea.name = 'sea'
    sea.frustumCulled = false
    const sky = new Mesh(new SphereGeometry(5200, 48, 24), createSkyMaterial(light, noise))
    sky.name = 'sky'
    sky.frustumCulled = false
    sky.renderOrder = -1
    scene.add(sky, sea)

    const breakX = uniform(0)
    const pace = uniform(0)
    const rng = createRng(5)
    const quad = new PlaneGeometry(1, 1)
    const seeds = Float32Array.from({ length: drops * 4 }, () => rng.next())
    const sprayGeometry = quad.clone()
    sprayGeometry.setAttribute('seed', new InstancedBufferAttribute(seeds, 4))
    const spray = new InstancedMesh(
        sprayGeometry,
        createSprayMaterial(lip.texture, LIP_POINTS, light, pace, breakX),
        drops,
    )
    spray.name = 'spray'
    spray.frustumCulled = false
    spray.renderOrder = 2
    scene.add(spray)

    const cloud = (name: string, count: number, strong: number) => {
        const geometry = quad.clone()
        const alpha = new InstancedBufferAttribute(new Float32Array(count), 1)
        alpha.setUsage(DynamicDrawUsage)
        geometry.setAttribute('alpha', alpha)
        const mesh = new InstancedMesh(geometry, createDropMaterial(light, strong), count)
        mesh.name = name
        mesh.frustumCulled = false
        mesh.renderOrder = 3
        mesh.instanceMatrix.setUsage(DynamicDrawUsage)
        scene.add(mesh)
        return { mesh, alpha }
    }
    const thrown = cloud('board-spray', DROPS, 0.9)
    const flecks = cloud('flecks', FLECKS, 0.5)
    /** x, y, z, vx, vy, vz, age, life. */
    const flying = new Float32Array(DROPS * 8)
    const places = Float32Array.from({ length: FLECKS * 3 }, () => rng.next())
    let next = 0

    const board = boardMesh()
    scene.add(board)

    const slice = createSlice()
    const curve = new Curve()
    const ahead = Math.round(columns * 0.72)
    const behind = columns - ahead
    const reach = Float32Array.from({ length: columns }, (_, i) => {
        const j = i - behind
        return j < 0 ? j * 1.1 - 420 * (-j / behind) ** 3 : j * 0.85 + 2500 * (j / ahead) ** 3
    })

    const spot = new Vector3()
    const size = new Vector3()
    const matrix = new Matrix4()
    const turn = new Quaternion()
    const along = new Vector3()
    const side = new Vector3()
    const face = new Vector3()

    const here = createMood()
    const all = parts()
    const moveLight = (x: number): void => {
        moodAt(x, here, all)
        for (const part of all) {
            light.mood[part].value.fromArray(here[part])
        }
        light.sun.value.copy(light.mood.sunAt.value).normalize()
    }

    /** Write what the wave is at every column; the graphics card does the rest. */
    const moveSea = (rider: Rider): void => {
        const { data } = table
        for (let i = 0; i < columns; i++) {
            const x = rider.x + (reach[i] ?? 0)
            sliceAt(x, rider.breakX, slice)
            const a = i * 4
            data[a] = x
            data[a + 1] = slice.wallZ
            data[a + 2] = slice.heightM
            data[a + 3] = rowOf(slice.turnDeg)
            const b = (columns + i) * 4
            data[b] = slice.shape
            data[b + 1] = slice.shape2
            data[b + 2] = slice.mix
            data[b + 3] = slice.wide
            const c = (columns * 2 + i) * 4
            data[c] = slice.foam
            data[c + 1] = x - rider.breakX
            data[c + 2] = slice.turnDeg
            moodAt(x, here, WATER)
            data.set(here.deep, (columns * 3 + i) * 4)
            data[(columns * 3 + i) * 4 + 3] = here.foam[0]
            data.set(here.jade, (columns * 4 + i) * 4)
            data[(columns * 4 + i) * 4 + 3] = here.foam[1]
            data.set(here.glow, (columns * 5 + i) * 4)
        }
        table.texture.needsUpdate = true
        for (let i = 0; i < LIP_POINTS; i++) {
            const far = -190 + (i / (LIP_POINTS - 1)) * 440
            sliceAt(rider.breakX + far, rider.breakX, slice)
            curve.set(slice)
            const wild = smooth(20, 40, slice.heightM)
            const a = i * 4
            const b = (LIP_POINTS + i) * 4
            lip.data[a] = far
            lip.data[a + 1] = curve.yAt(FACE - 1)
            lip.data[a + 2] = curve.zAt(FACE - 1)
            lip.data[a + 3] = wild * smooth(240, 20, far)
            lip.data[b] = far
            lip.data[b + 1] = slice.heightM * 0.12
            lip.data[b + 2] = curve.zAt(0) + slice.heightM * 0.1
            lip.data[b + 3] = wild * smooth(-25, -75, far)
        }
        lip.texture.needsUpdate = true
        breakX.value = rider.breakX
        pace.value = paceAt(rider.breakX)
    }

    const throwDrops = (rider: Rider, dtS: number): void => {
        const speed = Math.hypot(rider.vx, rider.vy, rider.vz)
        const many =
            rider.contact > 0.6
                ? Math.min(12, Math.round(speed * dtS * 9 * (0.6 + rng.next()))) + (rider.landed > 6 ? 34 : 0)
                : 0
        for (let i = 0; i < many; i++) {
            const at = (next++ % DROPS) * 8
            const wide = rng.next() - 0.5
            flying[at] = rider.x + (rider.vx / Math.max(1, speed)) * (0.4 + rng.next() * 1.4)
            flying[at + 1] = rider.y + (rider.vy / Math.max(1, speed)) * 0.6
            flying[at + 2] = rider.z + (rider.vz / Math.max(1, speed)) * 0.6
            const up = 2 + rng.next() * (3 + speed * 0.06)
            flying[at + 3] = rider.vx * 0.62 + rider.nx * up
            flying[at + 4] = rider.vy * 0.62 + rider.ny * up + wide * 5
            flying[at + 5] = rider.vz * 0.62 + rider.nz * up + wide * 5
            flying[at + 6] = 0
            flying[at + 7] = 0.35 + rng.next() * 0.6
        }
    }

    const drawDrops = (camera: PerspectiveCamera, rider: Rider, dtS: number): void => {
        for (let i = 0; i < DROPS; i++) {
            const at = i * 8
            const age = (flying[at + 6] ?? 0) + dtS
            const life = flying[at + 7] ?? 0
            flying[at + 6] = age
            if (age >= life) {
                thrown.alpha.array[i] = 0
                matrix.makeScale(0, 0, 0)
            } else {
                flying[at + 4] = (flying[at + 4] ?? 0) - 15 * dtS
                for (let k = 0; k < 3; k++) {
                    flying[at + k] = (flying[at + k] ?? 0) + (flying[at + 3 + k] ?? 0) * dtS
                }
                const t = age / life
                spot.set(flying[at] ?? 0, flying[at + 1] ?? 0, flying[at + 2] ?? 0)
                matrix.compose(spot, camera.quaternion, size.setScalar(0.03 + t * 0.34))
                thrown.alpha.array[i] = (1 - t) ** 1.5 * 0.8
            }
            thrown.mesh.setMatrixAt(i, matrix)
        }
        thrown.mesh.instanceMatrix.needsUpdate = true
        thrown.alpha.needsUpdate = true

        // Flecks hang in a box around the eyes and are drawn out along the way past them.
        const speed = Math.max(1, Math.hypot(rider.vx, rider.vy, rider.vz))
        along.set(rider.vx / speed, rider.vy / speed, rider.vz / speed)
        const box = 44
        const long = 0.05 + speed * 0.022
        for (let i = 0; i < FLECKS; i++) {
            const fold = (value: number, middle: number): number =>
                middle + ((((value * box - middle) % box) + box) % box) - box / 2
            spot.set(
                fold(places[i * 3] ?? 0, camera.position.x),
                fold(places[i * 3 + 1] ?? 0, camera.position.y),
                fold(places[i * 3 + 2] ?? 0, camera.position.z),
            )
            face.copy(camera.position).sub(spot)
            const far = face.length()
            side.crossVectors(along, face).normalize()
            face.crossVectors(side, along)
            matrix.makeBasis(size.copy(along).multiplyScalar(long), side.multiplyScalar(0.035), face)
            matrix.setPosition(spot)
            flecks.alpha.array[i] = smooth(2.5, 7, far) * smooth(22, 12, far) * smooth(12, 60, speed)
            flecks.mesh.setMatrixAt(i, matrix)
        }
        flecks.mesh.instanceMatrix.needsUpdate = true
        flecks.alpha.needsUpdate = true
    }

    return {
        scene,
        light,
        board,
        /** Everything for one picture. `rest` is the time since the last step, so that motion is smooth at any rate. */
        update(rider: Rider, camera: PerspectiveCamera, up: Vector3, dtS: number, rest: number): void {
            light.timeS.value += dtS
            light.inside.value += (rider.inside - light.inside.value) * Math.min(1, dtS * 4)
            sky.position.copy(camera.position)
            moveLight(rider.x)
            moveSea(rider)
            throwDrops(rider, dtS)
            drawDrops(camera, rider, dtS)
            const speed = Math.max(1, Math.hypot(rider.vx, rider.vy, rider.vz))
            along.set(rider.vx / speed, rider.vy / speed, rider.vz / speed)
            side.crossVectors(along, up).normalize()
            face.crossVectors(side, along)
            matrix.makeBasis(along, face, side)
            turn.setFromRotationMatrix(matrix)
            board.quaternion.slerp(turn, Math.min(1, dtS * 14))
            board.position.set(rider.x + rider.vx * rest, rider.y + rider.vy * rest, rider.z + rider.vz * rest)
            board.position.addScaledVector(up, 0.12)
        },
    }
}
export type SeaScene = ReturnType<typeof buildScene>
