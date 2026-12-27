import {
    BoxGeometry,
    BufferAttribute,
    BufferGeometry,
    DynamicDrawUsage,
    Group,
    InstancedMesh,
    Line,
    LineSegments,
    Matrix4,
    Mesh,
    OctahedronGeometry,
    PerspectiveCamera,
    Quaternion,
    Scene,
    SphereGeometry,
    TorusGeometry,
    Vector3,
} from 'three'
import { WebGPURenderer } from 'three/webgpu'

import type { Course, Terrain } from '../core/course.ts'
import { clamp, createRandom } from '../core/math.ts'
import type { Vec3 } from '../core/math.ts'
import { createLook } from './look.tsl.ts'
import { isSmall, verticalFov } from './lens.ts'
import { createPace } from './pace.ts'

/** Phones have up to 3.5 pixels to a CSS pixel, and nobody sees the last ones at speed. */
const SMALL_PIXEL_RATIO = 2
const WIND_LINES = 220
const WIND_BOX = 1500
const TRAIL_POINTS = 90
const UP = new Vector3(0, 1, 0)

export interface Frame {
    eye: Vec3
    yaw: number
    pitch: number
    roll: number
    /** Horizontal field of view on a 4:3 screen, in degrees, as the old games counted it. */
    fovDeg: number
    /** Degrees from top to bottom, for a moment, on top of everything. */
    push: number
    velocity: Vec3
    ghost: Vec3 | null
}

export interface View {
    renderer: WebGPURenderer
    scene: Scene
    camera: PerspectiveCamera
    showCourse: (course: Course) => void
    draw: (frame: Frame) => void
    clearGhost: () => void
    /** Told how long each frame of play took, it draws fewer pixels while they come too slowly. */
    keepPace: (elapsedMs: number) => void
}

/** Collects triangles with a flat normal and the coordinates the ramp material draws its lines from. */
const createBuilder = (): {
    quad: (a: Vec3, b: Vec3, c: Vec3, d: Vec3, places: readonly (readonly number[])[]) => void
    build: () => BufferGeometry
} => {
    const positions: number[] = []
    const normals: number[] = []
    const place: number[] = []
    const triangle = (points: readonly Vec3[], places: readonly (readonly number[])[]): void => {
        const [a, b, c] = points
        if (a === undefined || b === undefined || c === undefined) {
            return
        }
        const normal = new Vector3(b.x - a.x, b.y - a.y, b.z - a.z)
            .cross(new Vector3(c.x - a.x, c.y - a.y, c.z - a.z))
            .normalize()
        for (const [i, p] of points.entries()) {
            positions.push(p.x, p.y, p.z)
            normals.push(normal.x, normal.y, normal.z)
            place.push(...(places[i] ?? [0, -1, 1, 0]))
        }
    }
    return {
        quad(a, b, c, d, [pa = [0, -1, 1, 0], pb = pa, pc = pa, pd = pa]) {
            triangle([a, b, c], [pa, pb, pc])
            triangle([a, c, d], [pa, pc, pd])
        },
        build() {
            const geometry = new BufferGeometry()
            geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3))
            geometry.setAttribute('normal', new BufferAttribute(new Float32Array(normals), 3))
            geometry.setAttribute('place', new BufferAttribute(new Float32Array(place), 4))
            return geometry
        },
    }
}

const HANGS = 90
const STONES = 130
/** Between two points of the hill mesh. */
const HILL_STEP = 90
const HILL_MARGIN = 6000

const rampGeometry = (course: Course): BufferGeometry => {
    const builder = createBuilder()
    let along = 0
    for (const { ridge, left, right, side } of course.ramps) {
        const [r0, r1] = ridge
        const long = Math.hypot(r1.x - r0.x, r1.y - r0.y, r1.z - r0.z)
        const end = along + long
        for (const [edge, sign] of [
            [left, -1],
            [right, 1],
        ] as const) {
            const [e0, e1] = edge
            const width = Math.hypot(e0.x - r0.x, e0.y - r0.y, e0.z - r0.z)
            const ridden = side === sign ? 1 : 0
            const top0 = [along, 0, width, ridden]
            const top1 = [end, 0, width, ridden]
            const low0 = [along, width, width, ridden]
            const low1 = [end, width, width, ridden]
            const u0 = { x: e0.x, y: e0.y - HANGS, z: e0.z }
            const u1 = { x: e1.x, y: e1.y - HANGS, z: e1.z }
            if (sign === 1) {
                builder.quad(r0, e0, e1, r1, [top0, low0, low1, top1])
                builder.quad(e0, u0, u1, e1, [])
            } else {
                builder.quad(r0, r1, e1, e0, [top0, top1, low1, low0])
                builder.quad(e0, e1, u1, u0, [])
            }
        }
        const down = (p: Vec3): Vec3 => ({ x: p.x, y: p.y - HANGS, z: p.z })
        builder.quad(down(left[0]), down(right[0]), right[0], left[0], [])
        builder.quad(left[0], right[0], r0, r0, [])
        builder.quad(right[1], down(right[1]), down(left[1]), left[1], [])
        builder.quad(right[1], left[1], r1, r1, [])
        builder.quad(down(left[0]), down(left[1]), down(right[1]), down(right[0]), [])
        along = end
    }
    return builder.build()
}

const hillGeometry = (course: Course, terrain: Terrain): BufferGeometry => {
    const far = course.line.at(-1)?.at.z ?? 0
    const columns = Math.round((HILL_MARGIN * 2) / HILL_STEP)
    const rows = Math.round((HILL_MARGIN * 1.6 - far) / HILL_STEP)
    const positions = new Float32Array((columns + 1) * (rows + 1) * 3)
    const normals = new Float32Array(positions.length)
    const indices: number[] = []
    const normal = { x: 0, y: 1, z: 0 }
    for (let row = 0; row <= rows; row += 1) {
        for (let column = 0; column <= columns; column += 1) {
            const x = column * HILL_STEP - HILL_MARGIN
            const z = HILL_MARGIN * 0.6 - row * HILL_STEP
            const at = (row * (columns + 1) + column) * 3
            positions[at] = x
            positions[at + 1] = terrain.height(x, z)
            positions[at + 2] = z
            terrain.normal(x, z, normal)
            normals[at] = normal.x
            normals[at + 1] = normal.y
            normals[at + 2] = normal.z
            if (row < rows && column < columns) {
                const a = at / 3
                const b = a + columns + 1
                indices.push(a, a + 1, b, b, a + 1, b + 1)
            }
        }
    }
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new BufferAttribute(positions, 3))
    geometry.setAttribute('normal', new BufferAttribute(normals, 3))
    geometry.setIndex(indices)
    return geometry
}

export const createView = async (canvas: HTMLCanvasElement, forceWebGL: boolean): Promise<View> => {
    const renderer = new WebGPURenderer({ canvas, antialias: true, forceWebGL })
    await renderer.init()
    const look = createLook()
    const scene = new Scene()
    scene.name = 'surf-scene'
    const camera = new PerspectiveCamera(74, 1, 2, 60_000)
    camera.name = 'surf-eye'
    camera.rotation.order = 'YXZ'

    const add = <T extends Mesh | Group | LineSegments | Line>(name: string, object: T): T => {
        object.name = name
        object.frustumCulled = false
        scene.add(object)
        return object
    }

    const sky = add('surf-sky', new Mesh(new SphereGeometry(50_000, 32, 24), look.sky))
    sky.renderOrder = -1

    const windPlaces = new Float32Array(WIND_LINES * 3)
    const random = createRandom(11)
    for (let i = 0; i < windPlaces.length; i += 1) {
        windPlaces[i] = random() * WIND_BOX
    }
    const windPositions = new BufferAttribute(new Float32Array(WIND_LINES * 6), 3).setUsage(DynamicDrawUsage)
    const windFade = new BufferAttribute(new Float32Array(WIND_LINES * 2), 1).setUsage(DynamicDrawUsage)
    const windGeometry = new BufferGeometry()
    windGeometry.setAttribute('position', windPositions)
    windGeometry.setAttribute('fade', windFade)
    const wind = add('surf-wind-lines', new LineSegments(windGeometry, look.wind))
    wind.renderOrder = 3

    const ghost = add('surf-ghost', new Mesh(new OctahedronGeometry(18, 0), look.ghost))
    ghost.scale.set(0.8, 1.9, 0.8)
    ghost.visible = false
    const trailPositions = new BufferAttribute(new Float32Array(TRAIL_POINTS * 3), 3).setUsage(DynamicDrawUsage)
    const trailGeometry = new BufferGeometry()
    trailGeometry.setAttribute('position', trailPositions)
    trailGeometry.setAttribute(
        'fade',
        new BufferAttribute(
            Float32Array.from({ length: TRAIL_POINTS }, (_, i) => i / TRAIL_POINTS),
            1,
        ),
    )
    const trail = add('surf-ghost-trail', new Line(trailGeometry, look.trail))
    trail.visible = false
    let trailStarted = false

    let stage = add('surf-course', new Group())

    const showCourse = (course: Course): void => {
        scene.remove(stage)
        for (const child of stage.children) {
            if (child instanceof Mesh && child.geometry instanceof BufferGeometry) {
                child.geometry.dispose()
            }
        }
        stage = add('surf-course', new Group())
        const put = (name: string, mesh: Mesh): Mesh => {
            mesh.name = name
            mesh.frustumCulled = false
            stage.add(mesh)
            return mesh
        }
        put('surf-ramps', new Mesh(rampGeometry(course), look.ramp))
        for (const brush of course.brushes) {
            if (brush.kind === 'platform') {
                const size = new Vector3(
                    brush.max.x - brush.min.x,
                    brush.max.y - brush.min.y,
                    brush.max.z - brush.min.z,
                )
                const box = put(brush.name, new Mesh(new BoxGeometry(size.x, size.y, size.z), look.stone))
                box.position.set(brush.min.x + size.x / 2, brush.min.y + size.y / 2, brush.min.z + size.z / 2)
            }
        }

        // A ring at each checkpoint, and a larger one at the end.
        const matrix = new Matrix4()
        const turn = new Quaternion()
        const one = new Vector3(1, 1, 1)
        const gates = new InstancedMesh(new TorusGeometry(300, 5, 6, 48), look.gate, course.sections.length)
        for (const [i, section] of course.sections.entries()) {
            const scale = i === 0 ? 0.001 : 1
            matrix.compose(
                new Vector3(section.spawn.x, section.spawn.y, section.spawn.z),
                turn.setFromAxisAngle(UP, section.heading),
                one.setScalar(scale),
            )
            gates.setMatrixAt(i, matrix)
        }
        put('surf-gates', gates)
        const last = course.line.at(-1)
        if (last !== undefined) {
            const finish = put('surf-finish', new Mesh(new TorusGeometry(620, 16, 8, 72), look.gate))
            finish.position.set(last.at.x, last.at.y + 60, last.at.z)
            finish.rotation.y = last.heading
        }

        if (course.terrain !== null) {
            put('ski-hills', new Mesh(hillGeometry(course, course.terrain), look.ground))
            return
        }

        // Standing stones in the fog, clear of the line: something for the speed to be measured against.
        const next = createRandom(5)
        const stones = new InstancedMesh(new BoxGeometry(1, 1, 1), look.stone, STONES)
        for (let i = 0; i < STONES; i += 1) {
            const beside = course.line[Math.floor(next() * course.line.length)]
            const side = next() < 0.5 ? -1 : 1
            const away = 1700 + next() ** 1.4 * 8000
            const wide = 90 + next() * 360
            const tall = 2500 + next() * 6000
            let x = (beside?.at.x ?? 0) + Math.cos(beside?.heading ?? 0) * side * away
            let z = (beside?.at.z ?? 0) - Math.sin(beside?.heading ?? 0) * side * away
            const near = course.line.some((p) => Math.hypot(p.at.x - x, p.at.z - z) < 1500)
            if (near) {
                x += 200_000
                z += 200_000
            }
            matrix.compose(
                new Vector3(x, (beside?.at.y ?? 0) - tall * (0.75 - next() * 0.4), z),
                turn.setFromAxisAngle(UP, next() * Math.PI),
                one.set(wide, tall, wide * (0.4 + next())),
            )
            stones.setMatrixAt(i, matrix)
        }
        put('surf-standing-stones', stones)
    }

    const drawWind = (eye: Vec3, velocity: Vec3): void => {
        const speed = Math.hypot(velocity.x, velocity.y, velocity.z)
        const strength = clamp((speed - 350) / 1600, 0, 1)
        wind.visible = strength > 0.01
        const reach = (0.03 + strength * 0.06) * speed
        const scale = speed > 0 ? reach / speed : 0
        const positions = windPositions.array
        for (let i = 0; i < WIND_LINES; i += 1) {
            const wrap = (at: number, center: number): number => {
                const t = (at - center) / WIND_BOX
                return (t - Math.floor(t) - 0.5) * WIND_BOX + center
            }
            const x = wrap(windPlaces[i * 3] ?? 0, eye.x)
            const y = wrap(windPlaces[i * 3 + 1] ?? 0, eye.y)
            const z = wrap(windPlaces[i * 3 + 2] ?? 0, eye.z)
            const from = Math.hypot(x - eye.x, y - eye.y, z - eye.z)
            positions[i * 6] = x
            positions[i * 6 + 1] = y
            positions[i * 6 + 2] = z
            positions[i * 6 + 3] = x + velocity.x * scale
            positions[i * 6 + 4] = y + velocity.y * scale
            positions[i * 6 + 5] = z + velocity.z * scale
            const fade = strength * 0.75 * clamp((from - 60) / 160, 0, 1) * clamp((WIND_BOX * 0.5 - from) / 300, 0, 1)
            windFade.array[i * 2] = 0
            windFade.array[i * 2 + 1] = fade
        }
        windPositions.needsUpdate = true
        windFade.needsUpdate = true
    }

    const drawGhost = (at: Vec3 | null): void => {
        ghost.visible = at !== null
        trail.visible = at !== null
        if (at === null) {
            trailStarted = false
            return
        }
        ghost.position.set(at.x, at.y + 36, at.z)
        const { array } = trailPositions
        const last = (TRAIL_POINTS - 1) * 3
        const jumped = Math.hypot((array[last] ?? 0) - at.x, (array[last + 2] ?? 0) - at.z) > 600
        if (!trailStarted || jumped) {
            for (let i = 0; i < TRAIL_POINTS; i += 1) {
                array[i * 3] = at.x
                array[i * 3 + 1] = at.y + 20
                array[i * 3 + 2] = at.z
            }
            trailStarted = true
        }
        array.copyWithin(0, 3)
        array[last] = at.x
        array[last + 1] = at.y + 20
        array[last + 2] = at.z
        trailPositions.needsUpdate = true
    }

    const pace = createPace()
    /** What share of its full resolution the picture has right now. */
    let sharpness = 1
    let small = false
    const resize = (): void => {
        // The canvas and not the window: a phone that turns can report the old window for a moment.
        const width = canvas.clientWidth || globalThis.innerWidth
        const height = canvas.clientHeight || globalThis.innerHeight
        small = isSmall(width, height)
        const ratio = Math.min(globalThis.devicePixelRatio, small ? SMALL_PIXEL_RATIO : 2) * sharpness
        renderer.setPixelRatio(ratio)
        renderer.setSize(width, height, false)
        look.fitTo(small, ratio)
        camera.aspect = width / height
        camera.updateProjectionMatrix()
    }
    resize()
    // It tells after the frame is drawn, and a canvas is blank from its resize to its next frame. So wait for that one.
    let resized = false
    new ResizeObserver(() => {
        resized = true
    }).observe(canvas)

    return {
        renderer,
        scene,
        camera,
        showCourse,
        clearGhost: () => {
            trailStarted = false
        },
        keepPace(elapsedMs) {
            const share = pace.frame(elapsedMs)
            if (share !== null && share !== sharpness) {
                sharpness = share
                resized = true
            }
        },
        draw(frame) {
            if (resized) {
                resized = false
                resize()
            }
            camera.position.set(frame.eye.x, frame.eye.y, frame.eye.z)
            camera.rotation.set(frame.pitch, frame.yaw, frame.roll)
            camera.fov = verticalFov(frame.fovDeg, camera.aspect, small, frame.push)
            camera.updateProjectionMatrix()
            sky.position.copy(camera.position)
            drawWind(frame.eye, frame.velocity)
            drawGhost(frame.ghost)
            renderer.render(scene, camera)
        },
    }
}
