import type { Land } from '../land.ts'
import { clamp } from '../mesh.ts'
import { bones } from '../motion.ts'
import type { Rig } from '../motion.ts'
import type { Thing } from '../world.ts'
import { bird, gate } from './road.ts'
import type { Move, Site } from './road.ts'

export class Action {
    move: Move = 'sweep'
    wind = 0
    hit = 0
    switchHands = 0
    transfer = 0
    wrists = new Float32Array(6)
    active = false
    fall = 0
    stride = 0
    glance = 0
    turn = 0
    shake = 0
    recoil = 0
    row = 0
    constructor(site: Site, target: Thing) {
        this.site = site
        this.body = target
        this.chest = { ...target }
    }
    site: Site
    body: Thing
    chest: Thing
}

// All poses use the resident palette. The face, jaw and upper ribs have distinct pivots.
function joint(r: Rig, j: number, x: number, y: number, z: number, pitch = 0, yaw = 0) {
    const a = Math.cos(pitch),
        b = Math.sin(pitch),
        c = Math.cos(yaw),
        s = Math.sin(yaw)
    const d = r.data
    const k = r.offset + 12 * j
    d[k] = c
    d[k + 1] = b * s
    d[k + 2] = a * s
    d[k + 3] = x
    d[k + 4] = 0
    d[k + 5] = a
    d[k + 6] = -b
    d[k + 7] = y
    d[k + 8] = -s
    d[k + 9] = b * c
    d[k + 10] = a * c
    d[k + 11] = z
}
function pulse(t: number, start: number, end: number) {
    return clamp((t - start) * 1.6) * clamp((end - t) * 1.6)
}
function gorilla(r: Rig, a: Action, t: number, land: Land) {
    const clock = t % 17
    const sit = a.active ? 0 : pulse(clock, 4.8, 10.8)
    const scratch = sit * pulse(clock, 5.6, 9.6)
    const tug = a.active ? 0 : pulse(clock, 11.6, 15.9)
    const pull = Math.sin(t * 7) * tug
    const h = a.hit
    const w = a.wind
    const pounding = a.move === 'pound'
    const lift = pounding ? w : 0
    const drop = pounding ? h : 0
    const show = a.switchHands
    const bend = Math.sin(2.25 * t) * 0.068
    const swing = (a.move === 'sweep' ? -1 : 1) * (w - h)
    const shift = 0.31 * scratch - 0.26 * tug + 0.23 * swing + 0.08 * Math.sin(t * 1.6)
    const hip = 1.93 - 0.98 * sit - 0.61 * drop - 0.15 * a.recoil
    const ribs = hip + 1.87 + bend + 0.28 * lift - 0.78 * drop - 0.21 * tug - 0.2 * show
    const lean = 0.48 - 0.69 * sit - 0.45 * lift + 0.84 * drop + 0.35 * h + 0.14 * tug
    const pitch = 0.19 - 0.25 * sit + 0.49 * drop - 0.38 * lift - 0.13 * show
    const yaw = -0.42 * swing + 0.22 * tug
    const look = yaw * 0.34 + 0.4 * tug + a.turn
    const nod = 0.32 - 0.146 * a.glance + 0.11 * Math.sin(1.8 * t) + 0.36 * drop - 0.43 * show + 0.31 * scratch
    const faceY = ribs + 0.74 - 0.57 * drop - 0.21 * tug + 0.09 * a.glance
    const faceZ = lean + 1.01 + 0.23 * drop
    const gape = 0.17 * lift + 0.24 * show + 0.11 * h
    joint(r, 0, shift * 0.45, hip, -0.28 - 0.22 * sit, 0.32 - 0.46 * sit)
    joint(r, 1, shift, ribs, lean, pitch, yaw)
    joint(r, 2, shift, faceY, faceZ, nod, look)
    joint(
        r,
        3,
        shift + 0.87 * Math.sin(look),
        faceY - 0.5 - 0.84 * Math.sin(nod) - gape,
        faceZ + 0.88 * Math.cos(look),
        nod + gape,
        look,
    )
    a.shake = pull
    const body = a.body
    for (let s = -1; s <= 1; s += 2) {
        const j = s === 1 ? 4 : 10
        const footZ = -0.57 + 1.71 * sit + s * 0.18
        const floor = land.height(body.x + s * 0.81, body.z + footZ) - body.y
        const kneeZ = 0.23 + sit * 0.42
        const kneeY = 1.04 + 0.18 * sit - 0.32 * drop + floor * 0.47
        const kneeX = (0.92 + 0.42 * sit) * s
        const step = clamp(s * a.stride) * 0.39
        r.segment(j + 3, 0, 0, 0, 1, s * 0.6 + shift * 0.45, hip, -0.34, kneeX, kneeY + step, kneeZ)
        r.segment(j + 4, 0, 0, 0, 1, kneeX, kneeY + step, kneeZ, s * 0.81, 0.25 + floor + step, footZ)
        joint(r, j + 5, s * 0.81, floor + step, footZ)
        const sx = shift + s * 1.46 * Math.cos(yaw),
            sy = ribs + 0.04 + 0.14 * s * swing,
            sz = lean - s * 1.46 * Math.sin(yaw)
        const out = a.move === 'sweep' && s < 0
        const hook = a.move === 'scoop' && s > 0
        const hit = pounding || out || hook ? h : 0
        const rub = s < 0 ? scratch : 0
        const reach = s > 0 ? tug : 0
        // Start from a planted fist. Interpolate targets, then solve the elbow behind the load.
        const free = clamp(lift + hit + rub + reach + show + (out || hook ? w : 0))
        const handZ = 1.63 + 0.31 * sit
        const ground = land.height(body.x + s * 1.79, body.z + handZ) - body.y + 0.48
        const x =
            s * 1.79 * (1 - free) +
            s * (lift * 0.86 + hit * 0.53 + show * 0.43) +
            (out ? -3.46 * w : hook ? 1.46 * w : 0) -
            0.67 * rub +
            (3.19 - 0.26 * pull) * reach
        const y =
            ground * (1 - free) +
            lift * 6.24 +
            hit * (pounding ? 0.18 : hook ? 1.67 : 1.21) +
            w * (out ? 3.78 : hook ? 1.84 : 0) +
            rub * (faceY + 0.27 + 0.25 * Math.sin(14 * t)) +
            reach * (2.32 - 0.24 * pull) +
            show * (ribs - 0.42)
        const z =
            handZ * (1 - free) +
            lift * 1.57 +
            hit * 3.03 +
            w * (out ? 1.05 : hook ? 2.42 : 0) +
            rub * (faceZ + 0.63) +
            reach * 0.64 +
            show * (lean + 1.34)
        const at = s < 0 ? 0 : 3
        a.wrists[at] = x
        a.wrists[at + 1] = y
        a.wrists[at + 2] = z
        const dx = x - sx,
            dy = y - sy,
            dz = z - sz
        const len = Math.hypot(dx, dy, dz) || 1
        // Project the elbow pole into the plane normal to the shoulder-to-knuckle axis.
        const px = s * (0.88 + lift),
            py = 0.1 - lift - 0.62 * rub,
            pz = -1 - 0.38 * reach
        const k = (px * dx + py * dy + pz * dz) / (len * len)
        const ex = px - k * dx,
            ey = py - k * dy,
            ez = pz - k * dz
        const size = Math.sqrt(Math.max(0.035, 1.94 ** 2 - len * len * 0.25)) / (Math.hypot(ex, ey, ez) || 1)
        const u = (x + sx) / 2 + size * ex,
            v = (y + sy) / 2 + size * ey
        const d = (z + sz) / 2 + size * ez
        r.segment(j, 0, 0, 0, 1, sx, sy, sz, u, v, d)
        r.segment(j + 1, 0, 0, 0, 1, u, v, d, x, y, z)
        joint(r, j + 2, x, y, z, -1.7 * lift - 0.69 * hit, s * free * 0.58)
    }
    r.blend(16, 11, 5, a.transfer)
}

export function articulate(r: Rig, a: Action, t: number, land: Land) {
    const row = r.count++
    r.offset = row * bones * 12
    a.row = -row - 2
    if (a.site === gate) {
        gorilla(r, a, t, land)
    } else if (a.site === bird) {
        const lift = a.move === 'fan' ? a.wind : 0
        const jab = a.move === 'bill' ? a.hit : 0
        const y = 1.72 + 0.07 * Math.sin(t * 4) + 0.36 * lift
        const z = 0.69 + 1.52 * jab
        const head = y + 1.24 - 1.68 * jab
        joint(r, 0, 0, y, 0)
        r.segment(1, 0, 0, 0, 1, 0, y, 0.44, 0, head, z)
        joint(r, 2, 0, head, z, 0.38 * jab, Math.sin(t * 2) * 0.26)
        for (let s = -1; s <= 1; s += 2) {
            r.segment(s < 0 ? 3 : 4, 0, 0, 0, 1, 0.31 * s, y, 0, 0.34 * s, 0, 0)
            r.segment(
                s < 0 ? 5 : 6,
                0,
                0,
                0,
                1,
                0.54 * s,
                y,
                0.09,
                s * (1.23 + 1.07 * lift),
                y - 0.34 + lift * 1.74,
                0.27 + a.hit,
            )
        }
    } else {
        joint(r, 0, 0, 0, 0)
        const swing = Math.sin(1.7 * t) * 0.09 + 0.79 * a.wind - 0.63 * a.hit
        joint(r, 1, 0, 3.27, 0, swing)
        joint(r, 2, 0, 3.27, 0, swing + 0.23 * Math.sin(3.4 * t))
    }
    if (a.fall > 0) {
        r.fall(a.fall)
    }
}

export function flight(r: Rig, t: number, lift: number) {
    const row = r.count++
    r.offset = row * bones * 12
    joint(r, 0, 0, 0, 0, -0.46 * lift)
    const angle = Math.sin(t * 16) * 0.93
    const span = 0.53 * lift
    for (let s = -1; s <= 1; s += 2) {
        r.segment(
            s < 0 ? 1 : 2,
            0,
            0,
            0,
            1,
            0.043 * s,
            0,
            0,
            s * (0.083 + span * Math.cos(angle)),
            Math.sin(angle) * span,
            -0.23 * (1 - lift),
        )
    }
    return -row - 2
}
