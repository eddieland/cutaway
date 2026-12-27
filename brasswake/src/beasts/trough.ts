import { dice, Mesh, shade } from '../mesh.ts'
import type { Point } from '../mesh.ts'
import type { Batch, renderer } from '../renderer.ts'
import type { Road } from './field.ts'
import { tileZ, well } from './well.ts'
import { pitch } from './wheel.ts'

// The feeder follows the wheel. The spillway follows the fall of the land,
// one course at a time, all the way down to the old cart road.
const brass = 0xdb9742
const clay = 0xb66438
const lintel = 0x4d2d2b
const foam = 0xacffef
const turquoise = 0x18babb
const edge = (z: number) => 0.67 - Math.max(0, z - 3.25) * 0.159

function paving(m: Mesh, road: Road) {
    const ground = (x: number, z: number) => road.groundAt(well.x + x, z) - road.mill.actor.body.y
    for (let tile = 0; tile < 8; tile++) {
        const z = tileZ(tile)
        for (const x of [-0.82, 0]) {
            const stone = (u: number, v: number): Point => [u, ground(u, z + v) + 0.04, z + v - well.z]
            const a = x < 0 ? -0.81 : 0
            const b = x < 0 ? 0 : 0.81
            for (const v of [-0.48, 0]) {
                m.quad(stone(a, v), stone(b, v), stone(b, v + 0.48), stone(a, v + 0.48), tile % 2 ? 0xce9056 : 0xe8b575)
            }
        }
        for (const s of [-1, 1]) {
            const x = s * 0.65
            m.box(x, ground(x, z) + 0.042, z - well.z, 0.12, 0.024, 0.19, lintel)
        }
    }
}

function seat(road: Road) {
    const m = new Mesh()
    paving(m, road)
    for (const s of [-1, 1]) {
        m.box(s * 2.97, -0.81, -1.28, 1.03, 7.97, 1.22, 0x683521, 0.68, -s * 2.82)
        m.box(s * 2.97, -0.84, -1.28, 1.28, 1.69, 1.5, lintel)
        m.box(s * 2.97, 0.74, -1.28, 1.34, 0.17, 1.58, brass)
        const x = s * 3.26
        m.box(x, -0.48, 1.78, 0.49, 2.24, 0.53, clay, 0.91)
        m.box(x, 1.53, 1.78, 0.58, 0.14, 0.61, brass)
        m.part = 1
        m.tube([x, 1.65, 1.78], [x, 2.36, 1.78], 0.31, 0, 0xffc459)
        m.part = 0
        for (let i = 0; i < 9; i++) {
            m.box(i - 5.5, -0.93, 1.6 + s * 0.47, 0.989, 1.72, 0.21, clay)
            m.box(i - 5.5, 0.68, 1.6 + s * 0.47, 0.99, 0.11, 0.27, i % 3 ? 0xe19450 : brass)
        }
        for (let i = 2; i < 13; i++) {
            const h = edge(i + 0.5)
            m.box(2 + s * 0.55, h - 0.79, i + 0.5, 0.19, 0.94, 0.99, i % 2 ? clay : 0x944523)
            m.box(2 + s * 0.55, h + 0.08, i + 0.5, 0.24, 0.09, 0.99, 0xd89355)
        }
    }
    m.box(-1.5, -0.75, 1.6, 9, 1.09, 0.79, lintel)
    for (let i = 2; i < 13; i++) m.box(2, edge(i + 0.5) - 0.67, i + 0.5, 1, 0.51, 1, lintel)
    // The ring of a dry spout under the hanging face.
    m.tube([1.57, 0.48, 1.47], [1.57, 1.67, 1.47], 0.47, 0.37, 0x216068, 8)
    m.tube([1.57, 1.65, 1.39], [1.57, 1.65, 2.14], 0.44, 0.4, brass, 8)
    m.tube([1.57, 1.65, 2.12], [1.57, 1.65, 2.15], 0.28, 0.28, 0x15212c, 8)
    return m
}

// Face and teeth of the same bush in the trough, then on the town spindle.
function ring() {
    const m = new Mesh()
    m.tube([0, 0, 0], [0, 0, 0.15], 0.4, 0.38, 0xffc857, 12)
    m.tube([0, 0, 0.15], [0, 0, 0.21], 0.22, 0.18, 0x582e1c, 8)
    for (let j = 0; j < 8; j++) {
        const x = Math.cos(j * pitch) * 0.4
        const y = Math.sin(j * pitch) * 0.4
        m.box(x, y - 0.09, 0, 0.19, 0.18, 0.2, 0x267476)
    }
    return m
}

function grit(c: number) {
    const m = new Mesh()
    m.tube([0, 0, 0], [0, 0.17, 0], 0.058, 0.046, c, 3)
    return m
}

function put(b: Batch, x: number, y: number, z: number, size = 1, turn = 0, yaw = 0, brightness = 1) {
    const k = b.size++ * 12
    const d = b.data
    d[k] = x
    d[k + 1] = y
    d[k + 2] = z
    d[k + 3] = yaw
    d[k + 4] = size
    d[k + 5] = turn
    d[k + 6] = brightness
}

export function trough(gpu: ReturnType<typeof renderer>, road: Road) {
    const { mill } = road
    const { x, y, z } = mill.actor.body
    const stone = gpu.upload(seat(road), 1)
    const bush = gpu.upload(ring(), 1)
    const pool = new Mesh()
    pool.box(0, -0.21, 0, 0.98, 0.21, 1.05, turquoise)
    const stream = gpu.upload(pool, 21)
    const speck = gpu.upload(grit(0xffce72), 330)
    const spray = gpu.upload(grit(foam), 330)
    const pour = new Mesh()
    for (let i = 0; i < 12; i++) {
        const p = (j: number): Point => [1.57 + 0.036 * j, 1.65 - 0.0078 * j ** 2, 2.15 + 0.081 * j]
        pour.tube(p(i), p(i + 1), 0.255 - i * 0.004, 0.251 - i * 0.004, shade(turquoise, 1 + i * 0.022), 7)
    }
    const jet = gpu.upload(pour, 1)
    const rain = dice(1729)
    const grains = Array.from({ length: 240 }, () => ({
        phase: rain() * 0.97, spread: rain() - 0.5, depth: rain() * 0.21, speed: 0.83 + rain() * 0.49,
    }))
    function town() {
        if (road.west.data.well === 'fitted' && gpu.visible(4, 1.8, -3, 1)) {
            const angle = mill.actor.still ? 0 : road.state.time * 0.84
            put(bush, 5.03, 1.8, -3, 0.92, angle, Math.PI / 2)
            gpu.draw(bush, 2)
        }
    }
    function draw(depth: boolean) {
        const { actor, age, since } = mill
        const { flow, still } = actor
        const time = still ? 0 : road.state.time
        put(stone, x, y, z)
        gpu.draw(stone, 2)
        if (road.west.data.well === 'water') {
            put(bush, x - 1.45, y + 1.15, z + 2, 1, 0.22)
            gpu.draw(bush, 2)
        }
        if (depth) return
        if (flow > 0) {
            const front = (age - 0.73) * 4.5
            for (let i = 0; i < 9 && i < front; i++) {
                put(stream, x + 2.5 - i, y + 0.43 + 0.24 * flow, z + 1.6)
            }
            for (let i = 2; i < 13 && i < front + 2; i++) {
                put(stream, x + 2, y + edge(i + 0.5) + 0.018 * Math.sin(6 * time - i), z + i + 0.5)
            }
            gpu.draw(stream, 2)
            put(jet, x, y - 0.23 * (1 - flow), z)
            gpu.draw(jet, 2)
            for (let i = 0; i < 68; i++) {
                const u = (time * 1.47 + i * 0.137) % 1
                const d = Math.sin(i * 72)
                const h = 0.67 + 1.49 * u * (1 - u) * Math.cos(3 * i)
                if (i < 40) put(spray, x + 2 + d * u * 0.6, y + h, z + 3.1 + u * 0.87, 0.67, d * 2)
                else {
                    const p = 3 + ((time * 2.73 + i * 0.853) % 10)
                    if (p < front + 2) put(spray, x + 2 + d * 0.41, y + edge(p) + 0.018, z + p, 0.53, 1.55, 1.57)
                }
            }
        }
        // The last moving lip left of the hub. Give each grain its own
        // release time, then let it fall free of the turning wheel.
        for (let i = 0; i < 240; i++) {
            const grain = grains[i]!
            const t = (time + grain.phase) % 0.97
            const angle = actor.rotation - t * (flow ? -0.28 : 0.13)
            const lip = angle + pitch * Math.floor((Math.PI - 0.07 - angle) / pitch) - (i % 2) * pitch
            const start = 7.08 + 5.39 * Math.cos(lip)
            const h = start - grain.speed * t - 4.9 * t * t
            if (h < 0.56) continue
            const u = -5.39 * Math.sin(lip) + grain.spread * (0.19 + t * 0.44)
            put(flow ? spray : speck, x + u, y + h, z + 1.29 + grain.depth + t * 0.69, grain.speed, u * t * 0.06, i, 1.46)
        }
        // Each dry bucket shakes a little sand out of the stopped spout.
        if (!flow) {
            for (let i = 0; i < 32; i++) {
                const u = (time * 1.83 + i * 0.129) % 1
                put(speck, x + 1.57 + u * 0.37 + 0.093 * Math.cos(i), y + 1.61 - 1.09 * u * u,
                    z + 2.17 + 0.44 * u, 0.51 + 0.21 * Math.sin(4 * time + i), i)
            }
        }
        if (!still && since < 0.93) {
            for (let i = 0; i < 48; i++) {
                const h = since * (1.9 + i % 8 * 0.3) - 4.9 * since ** 2
                if (h <= 0) continue
                const dx = x + (i % 2 ? 1 : -1) * (0.9 + since * (1 + i % 6))
                const dz = z + 2.08 + (i % 7) * 0.65 * since
                put(speck, dx, road.groundAt(dx, dz) + h, dz, (1.68 - since) * (0.45 + i % 5 / 5), i + since * 8)
            }
        }
        gpu.draw(speck, 2)
        gpu.draw(spray, 2)
    }
    return { draw, town }
}
