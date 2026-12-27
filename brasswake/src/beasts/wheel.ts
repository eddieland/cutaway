import { clamp, Mesh, TAU } from '../mesh.ts'
import type { Point } from '../mesh.ts'
import type { Rig } from '../motion.ts'
import type { Action } from './pose.ts'

const sea = 0x237678
const deep = 0x183e49
const gold = 0xf2bd52
const worn = 0xbc7737
const oak = 0x884024
const light = 0xffefa1
const axle = 7.08
export const dial = { y: 3.24, z: 2.3 }
export const pitch = TAU / 8

function rim(m: Mesh) {
    // Extrude a hollow hoop with a brass lip on the front face.
    function point(i: number, radius: number, z: number): Point {
        return [radius * Math.cos(i * TAU / 24), radius * Math.sin(i * TAU / 24), z]
    }
    for (let i = 0; i < 24; i++) {
        const strip = (r: number, z: number, end: number, depth: number, colour: number) =>
            m.quad(point(i, r, z), point(i + 1, r, z), point(i + 1, end, depth), point(i, end, depth), colour)
        strip(5.1, -0.67, 5.1, 0.62, 0x48251c)
        strip(5.1, 0.62, 5.27, 0.73, gold)
        strip(5.27, 0.73, 5.46, 0.73, sea)
        strip(5.46, 0.73, 5.63, 0.62, worn)
        strip(5.63, 0.62, 5.63, -0.67, oak)
        strip(5.63, -0.67, 5.1, -0.67, worn)
    }
}

function pin(m: Mesh, x: number, y: number, z: number, r: number) {
    m.tube([x, y, z], [x, y, z + 0.11], r, r * 0.87, gold, 6)
    m.tube([x, y, z + 0.1], [x, y, z + 0.19], r * 0.48, r * 0.46, 0x572718, 5)
}

export function bucketWheel() {
    const m = new Mesh()
    m.bone = 0
    rim(m)
    // Each spoke and bucket share a hinge. The red scoop tells a full turn.
    for (let i = 0; i < 8; i++) {
        m.bone = i + 1
        m.box(0, 1.67, 0, 0.57, 3.56, 0.6, oak, 0.85)
        m.box(0, 1.8, 0.31, 0.32, 3.28, 0.046, 0xcc7944)
        m.box(0, 5.36, 0, 2.14, 1.72, 1.72, i ? sea : 0xbb4124, 1.14, 0.23)
        m.box(0.23, 6.93, 0, 2.49, 0.15, 2.02, i ? worn : gold)
        m.box(0, 5.17, 0.92, 0.74, 0.74, 0.21, deep)
        pin(m, 0, 5.54, 1.02, 0.25)
        if (!i) m.box(0.03, 5.83, 0.935, 0.28, 1.13, 0.09, light, 1, 0.14, 0.06)
    }
    m.bone = 9
    m.tube([0, 0, -1.21], [0, 0, 0.98], 2.4, 2.4, gold, 12)
    m.tube([0, 0, 0.96], [0, 0, 1.16], 2.19, 2.12, deep, 12)
    m.tube([0, 0, 1.15], [0, 0, 1.45], 1.99, 1.8, sea, 12)
    m.tube([0, 0, 1.45], [0, 0, 1.82], 1.5, 1.45, deep, 10)
    m.box(0, -3.9, 1.49, 0.37, 2.22, 0.4, oak)
    m.box(0, -4.75, 1.97, 2.12, 1.6, 0.41, gold)
    m.box(0, -4.66, 2.16, 1.94, 1.42, 0.28, deep)
    for (const x of [-0.55, 0, 0.55]) m.box(x, -4.26, 2.33, 0.43, 0.22, 0.09, gold)
    m.bone = 19
    m.tri([-0.23, 0.22, 0], [0.23, 0.22, 0], [0, -0.21, 0], light)
    // A single turquoise drop covers the old pointer after reversal.
    m.bone = 20
    m.box(0, -0.66, 0, 1.85, 1.32, 0.06, deep)
    m.tube([0, -0.18, 0], [0, -0.18, 0.08], 0.37, 0.37, 0x21e5df, 9)
    m.tri([-0.34, -0.04, 0.08], [0.34, -0.04, 0.08], [0, 0.55, 0.08], 0x21e5df)
    m.bone = 10
    pin(m, 0, 0, 1.8, 1.14)
    m.box(0, -0.97, 2.03, 0.3, 1.94, 0.17, light)

    for (let side = 0; side < 2; side++) {
        const j = 11 + side * 4
        m.bone = j
        m.box(0, -4.2, 0, 0.89, 4.24, 0.79, oak, 0.82)
        m.bone++
        m.box(0, -3.38, 0, 1.03, 3.42, 0.9, deep, 0.78)
        m.bone++
        m.tube([0, 0, -0.59], [0, 0, 0.41], 0.84, 0.78, 0xb25a2d, 8)
        pin(m, 0, 0, 0.41, 0.51)
        m.bone++
        m.box(0, -1.14, 0, 3.01, 2.35, 1.07, sea, 0.95)
        m.box(0, 0.72, 0, 2.98, 0.41, 1.15, gold)
        pin(m, 0, -0.04, 0.54, 0.36)
        for (let f = -1.5; f <= 1.5; f++) {
            const d = f * 0.49
            const l = Math.abs(f) === 0.5 ? 1.9 : 1.57
            m.box(f * 0.77 + d, -l - 1, 0, 0.49, l, 0.52, 0xbd662f, 1, -d)
            m.box(f * 0.77 + d, -l - 1.03, 0, 0.52, 0.46, 0.57, gold, 1, -d * 0.28)
        }
        const s = side ? -1 : 1
        m.box(s * 2.35, -0.69, 0, 0.58, 0.98, 0.54, oak, 1, -s * 1.21)
        m.box(s * 2.39, -0.71, 0, 0.63, 0.35, 0.61, gold, 1, -s * 0.43)
    }
    return m
}

// Rigid pin joints in the plane of the wheel. Solve the elbows from the
// palm marks so both lengths stay fixed all the way through a press.
function hinge(r: Rig, j: number, x: number, y: number, z: number, a: number) {
    const d = r.data
    const i = r.offset + j * 12
    d[i] = d[i + 5] = Math.cos(a)
    d[i + 1] = -Math.sin(a)
    d[i + 4] = Math.sin(a)
    d[i + 2] = d[i + 6] = d[i + 8] = d[i + 9] = 0
    d[i + 10] = 1
    d[i + 3] = x
    d[i + 7] = y
    d[i + 11] = z
}

export function turn(r: Rig, a: Action, time: number) {
    const t = a.still ? 0 : time
    const shock = a.still ? 0 : a.shake
    const y = axle - shock * 0.14
    const angle = a.rotation + 0.04 * shock
    hinge(r, 0, 0, y, 0, angle)
    for (let i = 0; i < 8; i++) hinge(r, i + 1, 0, y, 0, angle + pitch * i)
    const pointer = Math.round(Math.sin(t * 1.7)) * 0.55
    hinge(r, 19, pointer, y - 3.68, 2.39 - a.flow * 0.24, 0)
    hinge(r, 20, 0, y - 3.92, 1.99 + a.flow * 0.44, 0)
    hinge(r, 9, 0, y, 0, 0)
    hinge(r, 10, 0, y, 0, angle)
    const wind = a.wind
    const hit = a.hit
    const pressing = a.move === 'press' || a.move === 'catch'
    const recoil = a.move === 'recoil'
    for (let side = 0; side < 2; side++) {
        const s = side ? 1 : -1
        const j = 11 + side * 4
        // In its own time it tests a bucket with its thumb, then rakes the spill.
        const reach = a.active ? 0 : clamp(2 * Math.sin(t * 0.73 + side * 2.1) - 0.79)
        const raised = side * (1 - reach) * (1 - a.flow)
        const rest = 3.27 + raised * 3.32 + 0.16 * Math.sin(2 * t + side)
        const gather = pressing ? hit : 0
        const spread = recoil ? wind : 0
        const h = rest + wind * ((pressing ? 5.45 : recoil ? 4.26 : 6.1) - rest) + hit * (3.11 - rest)
        const x = s * (6.49 - 1.71 * reach - 1.96 * spread - 4.87 * gather + 0.28 * Math.cos(t))
        const dx = x - s * 1.12
        const dy = h - y + 1.07
        const d = Math.hypot(dx, dy)
        const l = (d * d + 4.2 ** 2 - 3.38 ** 2) / (2 * d)
        const k = s * Math.sqrt(Math.max(0, 4.2 ** 2 - l * l))
        const u = (dx * l + dy * k) / d
        const v = (dy * l - dx * k) / d
        const ex = u + s * 1.12
        const ey = v + y - 1.07
        const tilt = s * (raised * 2.84 * (1 - wind) * (1 - hit) - reach * 0.73 + wind * (pressing ? 0.67 : recoil ? -1.52 : 1.91) - gather * 1.5)
        hinge(r, j, s * 1.12, y - 1.07, 1.36, Math.atan2(u, -v))
        hinge(r, j + 1, ex, ey, 1.52, Math.atan2(x - ex, ey - h))
        hinge(r, j + 2, ex, ey, 1.86, tilt * 0.45)
        hinge(r, j + 3, x, h, 2.04, tilt)
    }
}
