import { Mesh, shade, TAU } from '../mesh.ts'
import type { Point } from '../mesh.ts'
import type { Rig } from '../motion.ts'
import type { Action } from './pose.ts'

const plum = 0x302336
const russet = 0xa44428
const nose = 0xdc805c
const cuff = 0xf6cc82
const cord = 0x267476
const ivory = 0xffefc1

// From rump to nose, a section is depth, half-width, bottom and top.
// Flat cheeks and the clipped corners of the snout have the same cut as the back.
type Section = [number, number, number, number]
function barrel(m: Mesh, c: number, ...sections: Section[]) {
    const sides = [
        [-0.48, 1],
        [0.48, 1],
        [1, 0.71],
        [1, 0.34],
        [0.55, 0],
        [-0.55, 0],
        [-1, 0.34],
        [-1, 0.71],
    ] as const
    const light = [1.24, 1.07, 0.9, 0.66, 0.54, 0.65, 0.89, 1.08]
    let last: Point[] = []
    for (const [z, w, lo, hi] of sections) {
        const ring = sides.map(([x, y]): Point => [x * w, lo + (hi - lo) * y, z])
        for (let i = 0; i < ring.length; i++) {
            const j = (i + 1) % ring.length
            const a = ring[i]!,
                b = ring[j]!
            if (last.length) m.quad(last[i]!, last[j]!, b, a, shade(c, light[i] ?? 1))
            if (!last.length || z === sections.at(-1)?.[0]) m.tri(a, b, [0, (lo + hi) / 2, z], c)
        }
        last = ring
    }
}

function face(m: Mesh) {
    m.bone = 1
    barrel(
        m,
        russet,
        [-0.51, 0.69, -0.78, 0.8],
        [0.24, 0.84, -0.83, 0.81],
        [0.77, 0.68, -0.71, 0.48],
        [1.21, 0.45, -0.64, -0.03],
        [1.53, 0.34, -0.63, -0.06],
    )
    barrel(m, nose, [1.47, 0.34, -0.68, 0.07], [1.7, 0.36, -0.69, 0.11])
    for (const s of [-1, 1]) {
        m.box(0.17 * s, -0.39, 1.704, 0.119, 0.227, 0.024, plum, 1, 0.025 * s)
        // Folds in a triangular ear, hollow on the inside.
        const tip: Point = [s * 1.09, 1.25, -0.14]
        const outer: Point = [s * 0.81, 0.17, 0.32]
        const inner: Point = [s * 0.24, 0.56, 0.57]
        const seam: Point = [s * 0.62, 0.27, 0.53]
        const back: Point = [s * 0.55, 0.4, -0.2]
        m.tri(outer, tip, seam, plum)
        m.tri(inner, tip, seam, 0x422d42)
        m.tri(outer, tip, back, 0x241a2d)
        m.tri(inner, tip, back, plum)
        m.tube([0.32 * s, -0.42, 1.14], [0.81 * s, -0.32, 1.1], 0.212, 0.198, cuff, 6)
        m.tube([0.61 * s, -0.367, 1.12], [0.75 * s, -0.33, 1.11], 0.222, 0.224, cord, 6)
        m.tube([0.78 * s, -0.33, 1.1], [1.39 * s, 0.088, 0.96], 0.154, 0.109, ivory, 6)
        m.tube([1.39 * s, 0.082, 0.96], [1.47 * s, 0.65, 0.75], 0.128, 0, 0xfff8da, 5)
        m.tube([0.6 * s, 0.13, 0.35], [0.96 * s, -0.5, -0.11], 0.21, 0, 0x55283a, 5)
        m.tube([0.68 * s, -0.08, 0.5], [0.87 * s, -0.64, 0.17], 0.15, 0, 0x682c33, 4)
        m.box(0.86 * s, 0, 0.12, 0.23, 0.29, 0.25, cuff, 0.93, 0.04 * s, 0.06)
        m.box(0.88 * s, -0.14, 0.11, 0.17, 0.17, 0.19, cord, 1.25)
        // A square eye on each bevel, with a brow projecting past the socket.
        m.at(s * 0.43, -0.027, 1.02, 0.41 * s)
        m.bone = 16
        m.box(0, -0.054, 0, 0.35, 0.31, 0.15, 0x1c1823)
        m.box(0, -0.005, 0.081, 0.23, 0.215, 0.036, 0xffe69a)
        m.box(-0.02 * s, 0.001, 0.107, 0.094, 0.199, 0.024, plum)
        m.box(-0.046 * s, 0.114, 0.121, 0.04, 0.05, 0.01, ivory)
        m.bone = 1
        m.tube([-0.353 * s, 0.251, 0.061], [0.355 * s, 0.41, -0.05], 0.09, 0.103, 0x5a2931, 5)
        m.at()
    }
    m.bone = 2
    barrel(m, 0x713235, [0, 0.48, -0.74, -0.25], [0.92, 0.61, -0.83, -0.55], [1.42, 0.31, -0.73, -0.49])
    for (const s of [-1, 1]) m.tube([s * 0.27, -0.68, 1], [s * 0.32, -1.03, 1.01], 0.112, 0, plum, 4)
}

function curl(m: Mesh) {
    m.bone = 3
    m.tube([0, 0, 0], [0, 0.32, -0.58], 0.081, 0.06, plum, 5)
    m.bone = 18
    m.tube([0, 0.32, -0.56], [0, 0.12, -1.07], 0.088, 0, plum, 5)
    const rim = (i: number): Point => [
        0,
        0.61 + 0.289 * Math.cos((i * TAU) / 9),
        -0.69 + 0.289 * Math.sin((i * TAU) / 9),
    ]
    for (let i = 0; i < 9; i++) m.tube(rim(i), rim(i + 1), 0.092, 0.092, plum, 4)
}

export function rutsow() {
    const m = new Mesh()
    barrel(
        m,
        russet,
        [-1.85, 0.59, -0.78, 0.38],
        [-1.45, 0.89, -0.95, 0.6],
        [-0.38, 0.99, -0.92, 0.72],
        [0.44, 1.02, -0.99, 0.99],
        [0.93, 0.85, -0.89, 0.96],
        [1.33, 0.59, -0.65, 0.55],
    )
    for (let i = 0; i < 5; i++) {
        const z = 0.36 - 0.38 * i,
            y = 0.86 - 0.068 * i
        m.tube([0, y - 0.11, z], [0, y + 0.301, z - 0.38], 0.203, 0, i % 2 ? 0x693338 : plum, 4)
    }
    face(m)
    curl(m)
    // Half a red cap between her teeth as she eats.
    m.bone = 17
    m.tube([0, 0, 0], [0, -0.12, 0.14], 0.08, 0.061, ivory, 5)
    m.tube([0, -0.11, 0.14], [0, -0.21, 0.25], 0.23, 0.12, 0xe3441d, 6)
    for (let leg = 0; leg < 4; leg++) {
        m.bone = 4 + 3 * leg
        m.tube([0, 0.18, 0], [0, -1.12, 0], 0.392, 0.244, 0x87352b, 6)
        m.bone++
        m.tube([0, 0.17, 0], [0, -1.14, 0], 0.228, 0.183, 0x6a302e, 5)
        m.bone++
        m.box(0, 0, 0.057, 0.608, 0.335, 0.65, plum, 0.78)
        m.box(0, 0, 0.373, 0.051, 0.26, 0.037, 0x765144, 0.8, 0, -0.036)
    }
    return m
}

export function habits(time: number) {
    const t = time % 36
    return t < 10 ? 'Rooting' : t < 17 ? 'Eating' : t < 25 ? 'Wallowing' : 'Sleeping'
}

// The four hooves stay on the paving while the shoulder rocks over the knees.
export function root(r: Rig, a: Action, time: number) {
    const t = a.still ? 0 : time
    const habit = a.active || a.travelling ? '' : habits(time)
    const asleep = habit === 'Sleeping'
    const wallow = habit === 'Wallowing'
    const eat = Number(habit === 'Eating')
    const dig = habit === 'Rooting' ? (a.still ? 0.54 : (1 - Math.cos(t * 2.3)) * 0.5) : 0
    const rest = asleep ? 1 : wallow ? 0.79 : 0
    const chew = eat ? 0.5 + 0.5 * Math.sin(11 * t) : 0
    const tilt = wallow ? 0.61 * (a.still ? 1 : Math.sin(t * 3)) : 0
    const run = a.move === 'charge' ? a.wind : 0
    const plough = a.move === 'dig' ? a.wind : 0
    const lift = plough * (a.lastTick ? -1 : 1)
    const toss = a.move === 'dig' ? a.hit : 0
    const snared = a.snag
    const low = 0.49 * rest + 0.23 * run + 0.19 * dig + 0.25 * snared
    const y = 1.53 - low + 0.023 * Math.sin(2.8 * t) - 0.08 * a.recoil
    const shift = 0.15 * dig - 0.21 * run - 0.23 * a.recoil
    r.trunk(0, 1, 1, 1, 0, 0, y, shift, 1, 0, 1, 0)
    if (tilt) {
        const k = r.offset
        r.data[k] = r.data[k + 5] = Math.cos(tilt)
        r.data[k + 1] = -Math.sin(tilt)
        r.data[k + 4] = Math.sin(tilt)
    }
    const nod =
        0.359 * dig +
        0.17 * eat +
        0.07 * chew +
        0.12 * rest -
        0.43 * lift -
        0.475 * toss +
        run * (a.lastTick ? 0.32 : 0.22) +
        0.33 * snared
    const yaw = run * (a.lastTick ? 0.13 : 0.39) + 0.28 * tilt + (a.active ? 0.09 : 0.16 * Math.sin(t))
    const hy = y + 0.05 - 0.103 * dig - 0.15 * eat + 0.16 * lift + 0.2 * toss
    const hz = shift + 0.92
    r.trunk(1, 1, 1, 1, 0, tilt * 0.43, hy, hz, Math.cos(yaw), Math.sin(yaw), Math.cos(nod), Math.sin(nod))
    r.trunk(
        16,
        1,
        asleep ? 0.11 : 1,
        1,
        0,
        tilt * 0.43,
        hy,
        hz,
        Math.cos(yaw),
        Math.sin(yaw),
        Math.cos(nod),
        Math.sin(nod),
    )
    r.trunk(
        17,
        eat,
        eat,
        eat,
        0,
        Math.sin(yaw) * 1.68,
        hy - 0.63 - 1.6 * Math.sin(nod),
        hz + 1.51,
        Math.cos(yaw),
        Math.sin(yaw),
        Math.cos(nod),
        Math.sin(nod),
    )
    const jaw = nod + 0.084 * chew + 0.095 * toss
    r.trunk(2, 1, 1, 1, 0, tilt * 0.43, hy, hz, Math.cos(yaw), Math.sin(yaw), Math.cos(jaw), Math.sin(jaw))
    const tail = run ? (a.lastTick ? 0.94 : 0.55) : -0.43 - 0.24 * rest - 0.18 * snared + Math.sin(3 * t) * 0.061
    const c = Math.cos(tail),
        s = Math.sin(tail)
    const stretch = run ? 1.47 : 0
    r.trunk(3, 1, 1 + stretch, 1 + stretch, 0, 0, y + 0.06, shift - 1.81, 1, 0, c, s)
    // The stalk straightens. Keep the curl itself round.
    r.trunk(
        18,
        1,
        1,
        1,
        0,
        0,
        y + 0.06 + stretch * (0.32 * c + 0.58 * s),
        shift - 1.81 + stretch * (0.32 * s - 0.58 * c),
        1,
        0,
        c,
        s,
    )
    for (let i = 0; i < 4; i++) {
        const front = i < 2
        const side = i % 2 ? -1 : 1
        const x = side * 0.59
        const z = front ? 0.72 : -1.08
        const step = (front ? 1 : -1) * a.stride * side
        const ankle = 0.237 + Math.max(0, step) * 0.24
        const knee = (y + ankle) * 0.44 - 0.11
        const kneeZ = z + shift * 0.67 + (front ? -1 : 1) * (0.14 + 0.29 * rest)
        const j = 4 + 3 * i
        r.segment(j, 0, 0, 0, 1, x, y - 0.17, z + shift, x, knee, kneeZ)
        const foot = z + 0.42 * step + (front ? 1 : -1) * (rest * 0.26 + run * 0.19)
        r.segment(j + 1, 0, 0, 0, 1, x, knee, kneeZ, x, ankle, foot)
        r.trunk(j + 2, 1, 1, 1, 0, x, ankle - 0.237, foot, 1, 0, 1, 0)
    }
}
