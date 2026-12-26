import {
    BufferAttribute,
    BufferGeometry,
    Color,
    DoubleSide,
    Group,
    Vector3,
    InstancedMesh,
    Matrix4,
    Mesh,
    MeshBasicMaterial,
} from 'three'
import type { Scene } from 'three'

import { createRng } from '@cutaway/core'

import type { Treasure } from './tide.ts'

type Sample = (x: number, z: number) => number
const { sin, cos, PI, max, min } = Math
const full = 2 * PI

/** Paint each patch once. Parts that move together share a draw. */
class Clay {
    positions: number[] = []
    colors: number[] = []
    indices: number[] = []
    color = new Color()

    vertex(x: number, y: number, z: number, paint: number, light: number, alpha = 1): void {
        const c = this.color.setHex(paint)
        this.positions.push(x, y, z)
        this.colors.push(c.r * light, c.g * light, c.b * light, alpha)
    }

    patch(cols: number, rows: number, draw: (u: number, v: number) => void): void {
        for (let row = 0; row <= rows; row++) {
            for (let col = 0; col <= cols; col++) {
                const a = this.positions.length / 3
                const b = a + cols + 1
                draw(col / cols, row / rows)
                if (row < rows && col < cols) {
                    this.indices.push(a, b, a + 1, b, b + 1, a + 1)
                }
            }
        }
    }

    oval(x: number, y: number, z: number, w: number, h: number, d: number, paint: number, roll = 0): void {
        const c = cos(roll)
        const s = sin(roll)
        this.patch(w > 0.5 ? 12 : 7, w > 0.5 ? 6 : 4, (u, v) => {
            const nx = cos(full * u) * sin(PI * v)
            const ny = cos(PI * v)
            const nz = sin(full * u) * sin(PI * v)
            const sun = ny * c + nx * s - 0.65 * (nx * c - ny * s) - 0.2 * nz
            const light = 0.64 + 0.28 * ny + 0.56 * max(0, sun)
            this.vertex(x + w * nx * c - h * ny * s, y + w * nx * s + h * ny * c, z + d * nz, paint, light)
        })
    }

    bake(): BufferGeometry {
        const g = new BufferGeometry()
        g.setAttribute('position', new BufferAttribute(new Float32Array(this.positions), 3))
        g.setAttribute('color', new BufferAttribute(new Float32Array(this.colors), 4))
        g.setIndex(this.indices)
        return g
    }
}

function scallop(): Clay {
    const shell = new Clay()
    shell.patch(36, 8, (u, v) => {
        const a = (u - 0.5) * 1.91
        const ridge = 0.5 - 0.5 * cos(9 * full * u)
        const radius = (0.12 + 0.88 * v) * (1.58 + 0.14 * ridge)
        const paint = v === 1 ? 0xfff4de : 0xffbb9f
        const y = (0.28 + 0.11 * ridge) * sin(PI * v) + 0.05
        shell.vertex(radius * sin(a), y, 0.73 - radius * cos(a), paint, 0.62 + 0.46 * ridge - 0.19 * sin(a))
    })
    shell.oval(0, 0.08, 0.66, 0.36, 0.1, 0.19, 0xf48c80)
    return shell
}

function starfish(): Clay {
    const star = new Clay()
    star.patch(40, 5, (u, v) => {
        const t = u * full
        const r = (0.38 + 0.68 * (0.5 + 0.5 * cos(5 * t)) ** 3) * v
        const a = t + v * v * 0.28
        star.vertex(
            r * cos(a),
            0.26 * (1 - v * v) + 0.03,
            r * sin(a),
            v > 0.85 ? 0xd44332 : 0xff8150,
            1 - 0.36 * v * cos(a),
        )
    })
    for (let arm = 0; arm < 5; arm++) {
        for (let j = 1; j <= 3; j++) {
            const r = 0.24 * j
            const a = (arm * full) / 5 + r * r * 0.28
            star.patch(5, 1, (u, v) => {
                star.vertex(
                    r * cos(a) + v * 0.06 * cos(full * u),
                    0.32 - 0.24 * r * r - 0.035 * v,
                    r * sin(a) + v * 0.06 * sin(full * u),
                    0xffe0a1,
                    1.3 - v * 0.42,
                )
            })
        }
    }
    return star
}

function makeCrab(scene: Scene, material: MeshBasicMaterial, side: number, size: number, z0: number) {
    const root = new Group()
    root.name = side > 0 ? 'dry-flag-hermit' : 'dry-flag-lookout'
    scene.add(root)
    function part(name: string, model: Clay): Mesh {
        const mesh = new Mesh(model.bake(), material)
        mesh.name = `${root.name}-${name}`
        mesh.frustumCulled = false
        root.add(mesh)
        return mesh
    }
    const body = new Clay()
    body.oval(0, 0.54, 0, 0.84, 0.48, 0.63, 0xff5233)
    body.oval(0, 0.4, 0.17, 0.61, 0.285, 0.49, 0xffb970)
    const eyes = new Clay()
    const feetA = new Clay()
    const feetB = new Clay()
    for (const sign of [-1, 1]) {
        const x = sign * 0.36
        body.oval(x, 0.91, 0.2, 0.09, 0.37, 0.09, 0xc73621)
        body.oval(sign * 0.46, 0.75, 0.45, 0.12, 0.055, 0.045, 0xff9c70)
        body.oval(sign * 0.22, 0.9, -0.2, 0.11, 0.085, 0.08, 0xffb865)
        eyes.oval(x, 0, 0.23, 0.205, 0.24, 0.21, 0xfff6df)
        eyes.oval(x - side * 0.055, 0.075, 0.38, 0.125, 0.15, 0.124, 0x2e1c28)
        eyes.oval(x - side * 0.055 - 0.04, 0.168, 0.455, 0.046, 0.05, 0.046, 0xffffff)
        for (let leg = -1; leg <= 1; leg++) {
            const lead = leg === 0 ? sign : -sign
            const model = lead > 0 ? feetA : feetB
            const z = leg * 0.42
            model.oval(sign * 0.77, 0.43, z * 0.9, 0.41, 0.105, 0.12, 0xd0371c, 0.15 * sign)
            model.oval(sign * 1.13, 0.23, z, 0.31, 0.082, 0.1, 0xe94d22, -1.1 * sign)
        }
    }
    function claw(sign: number) {
        const hand = new Clay()
        hand.oval(sign * 0.21, 0.09, -0.1, 0.42, 0.125, 0.19, 0xc63020, 0.35 * sign)
        hand.oval(sign * 0.59, 0.28, 0, 0.32, 0.31, 0.29, 0xff5431)
        hand.oval(sign * 0.44, 0.5, 0, 0.126, 0.24, 0.155, 0xff7244, 0.4 * sign)
        hand.oval(sign * 0.78, 0.48, 0, 0.168, 0.33, 0.21, 0xff6235, -0.34 * sign)
        const pincer = part(sign > 0 ? 'right' : 'left', hand)
        pincer.position.set(sign * 0.65, 0.47, 0.53)
        return pincer
    }
    const shell = part('back', body)
    const gaze = part('eyes', eyes)
    const left = claw(-1)
    const right = claw(1)
    const first = part('legs-a', feetA)
    const second = part('legs-b', feetB)
    root.scale.setScalar(size)
    root.rotation.y = -side * 0.25
    const home = side > 0 ? 10 : 8.8
    root.position.set(side * home, 0, z0)
    let alarm = 0
    let stride = 0
    let lastS = 0
    let departing = false
    let flee = 0
    const tracks = Array.from({ length: 18 }, () => ({ x: 0, z: 0, birth: -10 }))
    let next = 0
    return function scuttle(
        t: number,
        sand: Sample,
        water: Sample,
        px: number,
        pz: number,
        ending: number,
        mark: Mark,
    ) {
        const p = root.position
        if (t < lastS || (departing && !ending)) {
            p.set(side * home, 0, z0)
            alarm = 0
            stride = 0
            for (const print of tracks) {
                print.birth = -10
            }
        }
        departing = ending > 0
        const dt = max(0, min(0.1, t - lastS))
        lastS = t
        const near = (p.x - px) ** 2 + (p.z - pz) ** 2 < 14
        const flooded = water(p.x, p.z) > 0.05
        // The lookout stands up to the shovel. The smaller hermit would rather leave.
        const challenge = side < 0 && near && !flooded && !ending
        if (near || flooded || ending) {
            alarm = 1
            flee = challenge ? 0 : near ? Math.sign(p.x - px) : side
        }
        alarm = max(0, alarm - dt * 0.65)
        const beat = 3 * t + side
        const toX = side * (home + 1.7 * min(1, max(-1, 3 * sin(beat * 0.29)))) + alarm * flee * 2
        const toZ = z0 + 0.72 * cos(beat * 0.42) + (flee ? alarm * 4 : 0) + ending * 11
        const dx = (toX - p.x) * min(1, dt * 5)
        const dz = (toZ - p.z) * min(1, dt * 4)
        const distance = Math.hypot(dx, dz)
        if (t > 0 && Math.floor(stride / PI) !== Math.floor((stride + distance * 6) / PI)) {
            const print = tracks[next]
            if (print) {
                print.x = p.x
                print.z = p.z
                print.birth = t
                next = (next + 1) % tracks.length
            }
        }
        stride += distance * 6
        p.x += dx
        p.z += dz
        p.y = sand(p.x, p.z) + 0.05
        const pace = min(1, distance / max(0.001, dt * 2))
        const step = sin(stride) * pace
        first.position.set(step * 0.13, max(0, step) * 0.17, 0)
        second.position.set(-step * 0.13, max(0, -step) * 0.17, 0)
        const bob = 0.048 * sin(beat) + 0.08 * Math.abs(step) + alarm * 0.1
        shell.position.y = bob
        gaze.position.set(near ? 0.03 * (px - p.x) : side * 0.035 * cos(beat), 1.22 + bob, 0)
        gaze.scale.y = 1 - 0.9 * max(0, cos(beat * 0.68)) ** 110
        left.rotation.z = -0.18 - 0.22 * sin(beat) - alarm * 0.7
        right.rotation.z = 0.19 + (challenge ? 0.44 * sin(beat * 6) : 0.44 * sin(beat * 0.8)) + alarm * 0.63
        mark(p.x + size * 0.28, p.z + size * 0.14, 1.72 * size, 1.16 * size)
        for (const print of tracks) {
            const r = (1 - (t - print.birth) / 4) * size
            if (r <= 0) {
                continue
            }
            if (water(print.x, print.z) > 0.03) {
                print.birth = -10
            } else {
                mark(print.x, print.z + 0.38, 0.16 * r, 0.26 * r)
                mark(print.x, print.z - 0.38, 0.16 * r, 0.26 * r)
            }
        }
    }
}

type Mark = (x: number, z: number, rx: number, rz: number) => void

/** Shells and pebbles settle as the surface changes. They cast the same little soft shadow as a crab. */
export function createLife(scene: Scene) {
    const rng = createRng(743)
    const material = new MeshBasicMaterial({ vertexColors: true, side: DoubleSide })
    const lookout = makeCrab(scene, material, -1, 0.95, 4)
    const hermit = makeCrab(scene, material, 1, 0.74, -3)
    const spots: { x: number; z: number; r: number; angle: number; mesh: InstancedMesh; index: number }[] = []
    function copies(name: string, clay: Clay, count: number, mat: MeshBasicMaterial) {
        const mesh = new InstancedMesh(clay.bake(), mat, count)
        mesh.name = `dry-flag-${name}`
        mesh.frustumCulled = false
        mesh.count = 0
        scene.add(mesh)
        return mesh
    }
    const wood = new Clay()
    wood.oval(0, 0.06, 0, 4.03, 0.41, 0.55, 0xa45937)
    wood.oval(-0.45, 0.26, -0.15, 3.22, 0.28, 0.38, 0xe6a161)
    wood.oval(1.5, 0.4, 0, 0.91, 0.18, 0.24, 0xba6947, 0.66)
    const riverRock = new Clay()
    riverRock.oval(0, 0, 0, 2.82, 0.67, 1.61, 0x72768d)
    riverRock.oval(-0.35, 0.42, -0.15, 1.94, 0.26, 1.04, 0xa8afba)
    const gifts = {
        stick: copies('driftwood', wood, 20, material),
        stone: copies('river-stone', riverRock, 20, material),
        shell: copies('conch', scallop(), 20, material),
    }
    const pebble = new Clay()
    pebble.patch(7, 3, (u, v) => {
        const x = cos(full * u) * sin(v * 1.85)
        const z = sin(full * u) * sin(v * 1.85)
        const y = cos(v * 1.85)
        pebble.vertex(x, 0.58 * y, z * 0.75, 0xffffff, 0.53 + y * 0.58 - 0.33 * x - 0.18 * z)
    })
    const stones = copies('pebbles', pebble, 100, material)
    const shells = copies('scallops', scallop(), 8, material)
    const stars = copies('sea-stars', starfish(), 4, material)
    const colors = [0xaf7972, 0xffe3ba, 0xfffaf0, 0x865a5c, 0x73919a]
    function spot(mesh: InstancedMesh, x: number, z: number, r: number, angle: number) {
        const index = mesh.count++
        spots.push({ x, z, r, angle, mesh, index })
        if (mesh === stones) {
            mesh.setColorAt(index, new Color(colors[rng.int(colors.length)]))
        }
    }
    spot(stars, 9, 7.4, 1.04, -0.4)
    spot(stars, -17, -3, 0.96, 0.5)
    spot(stars, -6.6, 13, 0.88, 0.2)
    spot(shells, -11, 8.4, 0.86, 1.36)
    spot(shells, -6, -2.7, 0.52, -0.76)
    spot(shells, 13, 1, 0.86, -0.3)
    spot(shells, 17, -9, 0.85, 2)
    spot(shells, -23, 4, 1.13, 0.52)
    spot(shells, 7.3, 12.6, 0.98, 0.72)
    for (let i = 0; i < 25; i++) {
        const x = (i % 2 === 0 ? -1 : 1) * rng.range(6.6, 29)
        const z = rng.range(Math.abs(x) < 12 ? -3 : -18, 12)
        for (let j = 0; j < 4; j++) {
            spot(
                stones,
                x + rng.range(-1.6, 1.6),
                z + rng.range(-1.4, 1.4),
                rng.range(0.08, 0.43) / (1 + 0.3 * j),
                rng.range(-1, 1),
            )
        }
    }
    const shade = new Clay()
    shade.patch(10, 1, (u, v) => {
        shade.vertex(v * cos(u * full), 0, v * sin(u * full), 0x643744, 1, 0.73 * (1 - v))
    })
    const marks = copies(
        'tracks',
        shade,
        spots.length + 74,
        new MeshBasicMaterial({
            vertexColors: true,
            transparent: true,
            depthWrite: false,
            side: DoubleSide,
            forceSinglePass: true,
        }),
    )
    const matrix = new Matrix4()
    const scale = new Vector3()
    let ground: Sample
    // Lay the footprint flat on the local slope, even after a wall rises underneath it.
    function settle(x: number, z: number, height: number) {
        const dx = ground(x + 0.5, z) - ground(x - 0.5, z)
        const dz = ground(x, z + 0.5) - ground(x, z - 0.5)
        const e = matrix.elements
        e[1] = dx * e[0] + dz * e[2]
        e[9] = dx * e[8] + dz * e[10]
        matrix.setPosition(x, ground(x, z) + height, z)
    }
    const mark: Mark = (x, z, rx, rz) => {
        matrix.makeScale(rx, 1, rz)
        settle(x, z, 0.06)
        marks.setMatrixAt(marks.count++, matrix)
    }
    return (
        timeS: number,
        sand: Sample,
        water: Sample,
        pointerX: number,
        pointerZ: number,
        farewell: number,
        placed: Treasure[],
    ) => {
        ground = sand
        marks.count = 0
        for (const { mesh, index, x, z, r, angle } of spots) {
            matrix.makeRotationY(angle).scale(scale.setScalar(r))
            settle(x, z, 0.04)
            mesh.setMatrixAt(index, matrix)
            mark(x + r * 0.18, z + r * 0.14, r * 1.42, r * 1.21)
        }
        gifts.stick.count = gifts.stone.count = gifts.shell.count = 0
        for (const { kind, x, z } of placed) {
            const mesh = gifts[kind]
            const r = kind === 'shell' ? 1.74 : 1
            matrix.makeScale(r, r, r).setPosition(x, sand(x, z) + 0.04, z)
            mesh.setMatrixAt(mesh.count++, matrix)
            mesh.instanceMatrix.needsUpdate = true
        }
        stones.instanceMatrix.needsUpdate = true
        shells.instanceMatrix.needsUpdate = true
        stars.instanceMatrix.needsUpdate = true
        lookout(timeS, sand, water, pointerX, pointerZ, farewell, mark)
        hermit(timeS, sand, water, pointerX, pointerZ, farewell, mark)
        marks.instanceMatrix.needsUpdate = true
    }
}

// A short ballistic arc sells the weight of a handful even when several dabs arrive in one frame.
export function createSpray(scene: Scene) {
    const rng = createRng(2028)
    const grains = Array.from({ length: 144 }, () => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, r: 0, start: -1 }))
    let cursor = 0
    const clay = new Clay()
    clay.oval(0, 0, 0, 1, 0.94, 1, 0xffedb3)
    const mesh = new InstancedMesh(
        clay.bake(),
        new MeshBasicMaterial({ vertexColors: true, side: DoubleSide }),
        grains.length,
    )
    mesh.name = 'dry-flag-sand-spray'
    mesh.frustumCulled = false
    mesh.count = 0
    scene.add(mesh)
    const matrix = new Matrix4()
    function toss(t: number, x: number, y: number, z: number, pat: boolean) {
        for (let i = 0; i < 11; i++) {
            const g = grains[cursor]
            cursor = (cursor + 1) % grains.length
            if (!g) {
                continue
            }
            const a = rng.range(0, full)
            const speed = rng.range(2, 8)
            g.start = t
            g.x = x + 0.52 * cos(a)
            g.z = z + 0.52 * sin(a)
            g.y = y + 0.21
            g.vx = speed * cos(a)
            g.vz = speed * sin(a) + 1.36
            g.vy = pat ? rng.range(1, 4) : rng.range(6, 11)
            g.r = rng.range(0.057, 0.153)
        }
    }
    function draw(t: number) {
        mesh.count = 0
        for (const g of grains) {
            const age = t - g.start
            if (age < 0 || age > 0.57) {
                continue
            }
            const r = g.r * (1 - age / 0.57)
            matrix.makeScale(r, r, r)
            matrix.setPosition(g.x + age * g.vx, g.y + age * (g.vy - 21 * age), g.z + age * g.vz)
            mesh.setMatrixAt(mesh.count++, matrix)
        }
        mesh.visible = mesh.count > 0
        if (mesh.visible) {
            mesh.instanceMatrix.needsUpdate = true
        }
    }
    function reset() {
        for (const g of grains) {
            g.start = -1
        }
    }
    return { toss, draw, reset }
}
