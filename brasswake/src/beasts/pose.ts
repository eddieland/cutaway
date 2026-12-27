import { bucketWheel, turn } from './wheel.ts'
import { sleeve } from '../actors.ts'
import { held } from '../combat/grip.ts'
import { Landing } from '../fall.ts'
import type { Land } from '../land.ts'
import { clamp } from '../mesh.ts'
import { bones } from '../motion.ts'
import type { Rig } from '../motion.ts'
import type { Thing } from '../world.ts'
import { ape, clapperLength, fisher, toll } from './carving.ts'
import type { Road } from './field.ts'
import { root, rutsow } from './rutsow.ts'
import { bird, gate, sow } from './road.ts'
import type { Move, Site } from './road.ts'

export const skins = {
    ape: new Landing(ape(true)),
    2: new Landing(fisher(true)),
    3: new Landing(toll(true)),
    rutsow: new Landing(rutsow()),
    well: { mesh: bucketWheel() },
}
export const coats = { Pure: new Landing(sleeve(2)), Half: new Landing(sleeve(1)) }

export function landPlayer(r: Rig, road: Road, land: Land) {
    const fighter = road.fight?.left
    if (fighter?.hp !== 0) return
    const { hero, tool } = road.state
    const coat = fighter.build === 'Pure' ? coats.Pure : coats.Half
    coat.fall(r, road.down, held(tool), land, hero, -1)
}

export class Action {
    move: Move = 'sweep'
    wind = 0
    clapperX = 0
    clapperY = 0
    clapperZ = 0
    hit = 0
    switchHands = 0
    transfer = 0
    wrists = new Float32Array(6)
    active = false
    travelling = false
    lastTick = false
    still = false
    heading = 0
    fellAt: number | undefined
    snag = 0
    stride = 0
    glance = 0
    turn = 0
    shake = 0
    rotation = 0
    flow = 0
    recoil = 0
    row = 0
    constructor(site: Site, target: Thing) {
        this.site = site
        this.body = target
        this.chest = { ...target }
    }
    fallProgress(t: number) {
        return this.fellAt === undefined ? 0 : clamp((t - this.fellAt) * 1.18)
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
        const spread = 1.5 + 0.24 * (lift + drop)
        const sx = shift + s * spread * Math.cos(yaw),
            sy = ribs + 0.04 + 0.14 * s * swing,
            sz = lean - s * spread * Math.sin(yaw)
        const out = a.move === 'sweep' && s < 0
        const hook = a.move === 'scoop' && s > 0
        const hit = pounding || out || hook ? h : 0
        const rub = s < 0 ? scratch : 0
        const reach = s > 0 ? tug : 0
        // Start from a planted fist. Interpolate targets, then solve the elbow behind the load.
        const free = clamp(lift + hit + rub + reach + show + (out || hook ? w : 0))
        const handZ = 1.63 + 0.31 * sit
        const ground = land.height(body.x + s * 1.79, body.z + handZ) - body.y + 0.48
        const arc = 4 * lift * (1 - lift)
        const x =
            s * 1.79 * (1 - free) +
            s * (lift * 0.92 + hit * 0.91 + show * 0.79 - 0.32 * arc * (1 - h) ** 3) +
            (out ? -3.46 * w : hook ? 1.46 * w : 0) -
            0.67 * rub +
            (3.19 - 0.26 * pull) * reach
        const contact = land.height(body.x + x, body.z + 3.03) - body.y
        const y =
            ground * (1 - free) +
            lift * 6.24 +
            hit * (contact + (pounding ? 0.61 : hook ? 1.67 : 1.21)) +
            w * (out ? 3.78 : hook ? 1.84 : 0) +
            rub * (faceY + 0.27 + 0.25 * Math.sin(14 * t)) +
            reach * (2.32 - 0.24 * pull) +
            show * (ribs - 0.42)
        const z =
            handZ * (1 - free) +
            lift * 1.57 +
            arc * 1.14 +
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
        // Lead the overhead arc with the knuckles. Keep the elbows outside the
        // shoulders as the wrists pass the face in both directions.
        const px = s * (0.88 + lift + 1.8 * arc),
            py = 0.1 - lift - 0.62 * rub + 3.5 * arc,
            pz = -1 - 0.38 * reach + 0.87 * arc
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

// Turn a local silhouette in the picture plane, about a planted shoulder or wrist.
function roll(r: Rig, j: number, x: number, y: number, z: number, angle: number, pitch = 0) {
    joint(r, j, x, y, z, pitch)
    const d = r.data,
        i = r.offset + j * 12
    const c = Math.cos(angle),
        s = Math.sin(angle)
    d[i] = c
    d[i + 4] = s
    d[i + 1] = -s * Math.cos(pitch)
    d[i + 2] = s * Math.sin(pitch)
    d[i + 5] = c * Math.cos(pitch)
    d[i + 6] = -c * Math.sin(pitch)
}

function fish(r: Rig, a: Action, t: number, land: Land) {
    const idle = a.active ? 0 : 1
    const probe = idle * pulse(t % 10, 4, 6.3) + a.snag
    const preen = idle * pulse(t % 10, 7, 9.8)
    const fan = a.move === 'fan' ? a.wind : 0
    const fold = a.move === 'bill' ? a.wind : 0
    const hook = a.move === 'hook' ? a.wind : 0
    const jab = a.move === 'bill' ? a.hit : 0
    const kick = a.move === 'hook' ? a.hit : 0
    const spring = 0.52 * Math.abs(a.stride)
    const sway = 0.13 * Math.sin(2.1 * t) - 0.5 * hook + 0.4 * probe - 1.13 * a.snag
    const y = 2.61 + 0.09 * Math.sin(t * 3) + 0.42 * fan - 0.61 * fold - 0.46 * jab + spring - 0.2 * a.recoil
    const z = 0.37 * jab - 0.36 * a.recoil
    const head = y + 2.06 - 1.26 * fold - 1.24 * jab - 1.71 * probe - 0.65 * preen
    const x = sway + 0.61 * fold - 0.39 * preen + 0.2 * Math.sin(t * 1.7)
    const bill = z + 0.89 + 0.44 * fold + 0.91 * jab + 0.9 * probe
    const bend = y + 0.94 - 0.44 * jab - 0.76 * probe
    const back = z + 0.12 + 1.1 * jab
    joint(r, 0, sway, y, z, 0.16 * jab, -0.13 * fold)
    r.segment(1, 0, 0, 0, 1, sway, y + 0.11, z + 0.66, sway, bend, back)
    r.segment(7, 0, 0, 0, 1, sway, bend, back, x, head, bill)
    const nod = 0.16 + 0.12 * a.glance + 0.07 * Math.sin(3 * t) + 0.78 * probe + 0.66 * fold + 0.36 * preen - 0.19 * jab
    const look = 0.53 + 0.26 * Math.sin(t * 2) + 0.4 * a.turn - 0.92 * hook - 1.8 * preen
    joint(r, 2, x, head, bill, nod, look * (1 - jab) * (1 - a.snag) - 0.95 * a.snag)
    for (let s = -1; s <= 1; s += 2) {
        const j = s < 0 ? 8 : 11
        const lift = s > 0 ? hook : 0
        const rake = s > 0 ? kick : 0
        const step = clamp(a.stride * s)
        const toe = s * 0.61 + lift * 0.79
        const reach = 0.18 * s + lift * 0.83 + rake * 1.91 + step * 0.45
        const floor = land.height(a.body.x + toe, a.body.z + reach) - a.body.y
        const ankle = floor + 0.1 + lift * 1.36 + step * 0.45 + rake * 0.49 + spring
        const knee = y * 0.46 + ankle * 0.54
        r.segment(j, 0, 0, 0, 1, sway + 0.47 * s, y - 0.47, z, toe, knee, reach - 0.43)
        r.segment(j + 1, 0, 0, 0, 1, toe, knee, reach - 0.43, toe, ankle, reach)
        joint(r, j + 2, toe, ankle, reach, -0.76 * lift, 0.31 * s + lift * 0.74)
        const tilt = -0.62 + 0.11 * Math.sin(t * 2.6 + s * 0.2) + 0.83 * fan - 0.54 * fold + 1.51 * hook - 0.63 * a.hit
        const stretch = idle * 0.25 * (0.5 + 0.5 * Math.sin(t * 2.6)) + (s < 0 ? preen * 0.69 : 0)
        roll(r, s < 0 ? 5 : 6, sway + 0.6 * s, y + 0.14, z, s * (tilt + stretch), 0.1)
    }
}

function collect(r: Rig, a: Action, t: number) {
    const w = a.wind,
        h = a.hit
    const ask = a.move === 'toll' ? w : 0
    const strike = a.move === 'knell' ? w : 0
    const arch = a.move === 'vow' ? w : 0
    const count = a.active ? 0 : pulse(t % 9, 2, 6)
    const lean = 0.14 * Math.sin(t * 1.33) + 0.33 * strike - 0.44 * a.snag
    const y = 3.85 + 0.09 * Math.sin(t * 2.4) - 0.33 * h - 0.22 * a.recoil - 0.26 * ask - 0.28 * a.snag
    joint(r, 0, lean, y, 0, 0.09 * ask)
    joint(
        r,
        3,
        lean,
        y + 1.15,
        0.43,
        0.1 + 0.16 * a.glance + 0.26 * ask + 0.36 * a.snag + 0.32 * h - 0.47 * arch + 0.13 * Math.sin(t * 2),
        a.turn + 0.34 * Math.sin(t * 1.4) - 0.58 * count,
    )
    for (let s = -1; s <= 1; s += 2) {
        const j = s < 0 ? 4 : 8
        joint(r, j, 0, 0, 0)
        const high = s > 0 ? strike : 0
        const low = s < 0 ? strike : 0
        const weigh = s < 0 ? count * (0.85 + 0.15 * Math.sin(5 * t)) : 0
        const x = s * (2.52 + 0.39 * ask - 1.36 * arch - 0.48 * h - 0.52 * weigh) + lean
        const hand =
            y -
            1.21 +
            0.19 * s * Math.cos(t * 2.4) +
            1.21 * weigh -
            0.7 * ask +
            2.95 * high -
            1.19 * low +
            3.15 * arch -
            0.69 * h
        const z = 1.16 + 1.14 * ask - 1.16 * arch + 0.81 * weigh + 1.31 * h
        const elbow = s * (2.66 + 0.33 * high + 0.31 * arch - 0.44 * ask)
        const bend = y - 1.77 + 2.41 * (arch + high) + 0.47 * weigh
        r.segment(j + 1, 0, 0, 0, 1, lean + s * 1.53, y - 0.12, 0.14, elbow, bend, 0.34)
        r.segment(j + 2, 0, 0, 0, 1, elbow, bend, 0.34, x, hand, z)
        roll(
            r,
            j + 3,
            x,
            hand,
            z,
            s * (-0.42 + 1.37 * arch + 0.89 * high - 0.85 * h + 0.64 * weigh),
            0.97 * ask - 0.53 * high,
        )
    }
    const sway = 1 - Math.max(w, h)
    const swing = Math.sin(1.7 * t) * 0.18 * sway - 0.61 * ask - 0.48 * strike + 0.51 * h
    const weight = swing + 0.24 * (Math.sin(3.4 * t) * sway - ask - strike + h)
    const yaw = -0.87 + 2.06 * strike
    const pivot = y - 0.15
    joint(r, 1, lean, pivot, 0.53, swing, yaw)
    joint(r, 2, lean, pivot, 0.53, weight, yaw)
    const reach = -clapperLength * Math.sin(weight)
    a.clapperX = lean + reach * Math.sin(yaw)
    a.clapperY = pivot - clapperLength * Math.cos(weight)
    a.clapperZ = 0.53 + reach * Math.cos(yaw)
}

export function articulate(r: Rig, a: Action, time: number, land: Land) {
    let t = time
    const row = r.count++
    r.offset = row * bones * 12
    a.row = -row - 2
    if (a.fellAt !== undefined) t = Math.min(t, a.fellAt + 0.6)
    if (a.site.id === 'well') return turn(r, a, t)
    if (a.site === sow) {
        root(r, a, t)
    } else if (a.site === gate) {
        gorilla(r, a, t, land)
    } else if (a.site === bird) {
        fish(r, a, t, land)
    } else {
        collect(r, a, t)
    }
    if (a.fellAt !== undefined) {
        skins[a.site.id].fall(r, a.fallProgress(time), undefined, land, a.body)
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
