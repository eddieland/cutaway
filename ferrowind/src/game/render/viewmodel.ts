// The first-person layer: four weapons in the right hand, the grapple gauntlet on the left, and the rope.
//
// Everything here is presentation. It reads the local actor and the simulation's events and never writes to either.
// The weapons live in game.viewScene under game.viewCamera (fixed 58 degree lens, FEEL 5), so the world's field of
// view and its speed kick never stretch them. The rope lives in the world scene, because it ends in the world; its
// near end is the gauntlet's emitter carried across the two lenses (see viewToWorld).
//
// Two empty objects in game.scene are kept at the world positions that match what the first-person layer shows,
// for systems that draw from the hands (tracers, contrails): `vm-muzzle-world` and `vm-emitter-world`. Find them by
// name once; they are current after this system's frame().
//
// Motion is springs in closed form (exact for any frame time, so 30 Hz and 240 Hz look the same) plus a few timed
// curves; amplitudes and times are docs/FEEL.md 4.1 and 4.4. Shapes and colors are docs/ART.md, "Weapons": a ceramic
// shell, an iron mechanism, one accent strip, and a silhouette that reads as a black cutout.

import * as THREE from 'three'

import { makeTrace, traceRay } from '../../sim/collide.ts'
import type { CollisionWorld } from '../../sim/collide.ts'
import { angleDelta, clamp, rngMake, rngNext, saturate } from '../../sim/math.ts'
import { MOVE } from '../../sim/tuning.ts'
import {
    BTN_CROUCH,
    DT,
    GRAPPLE_ATTACHED,
    GRAPPLE_FLYING,
    GRAPPLE_IDLE,
    WEAPON_COUNT,
    WEAPON_KICKSHOT,
    WEAPON_LANCE,
    WEAPON_STITCH,
    WEAPON_THUMPER,
} from '../../sim/types.ts'
import type { Actor, SimEvent } from '../../sim/types.ts'
import { WEAPONS } from '../../sim/weapons.ts'
import type { Frame, Game, System } from '../api.ts'

const TAU = Math.PI * 2
const DEG = Math.PI / 180

// ---- palette (docs/ART.md) ----------------------------------------------------------------------------------------

const HEX_CERAMIC = '#D8D1C3'
const HEX_IRON = '#2A2E36'
const HEX_STEEL = '#8E9197'
const HEX_MAGENTA = '#FF3DCB'
const HEX_ACCENT = ['#9FE8FF', '#FFB347', '#9A7BFF', '#4D7CFF']
const HEX_SUN = '#FFB877'
/** Toward the sun, for a world that has no directional light of its own yet (ART, "Lighting rig"). */
const SUN_DIR = new THREE.Vector3(-0.611, 0.309, -0.729)
const SUN_INTENSITY = 3.2

// ---- feel (docs/FEEL.md 4.1, 4.4) ---------------------------------------------------------------------------------

type Feel = {
    backM: number // model kick straight back at the peak
    pitchRad: number // muzzle flip at the peak
    omega: number // 4.5 / settle time: the kick is under 10% of its peak after the settle time
    stack: number // most kicks that may pile up, in peaks
    rollRad: number // random twist per shot
    yawRad: number
    heave: number // the slow second bounce of the arm, as a velocity impulse
    flashS: number
    flashLight: number // candela of the muzzle light on the gun itself: about twice the sun at the receiver
}

const FEEL: Feel[] = []
FEEL[WEAPON_STITCH] = {
    backM: 0.035,
    pitchRad: 2.5 * DEG,
    omega: 4.5 / 0.11,
    stack: 1.5,
    rollRad: 0.9 * DEG,
    yawRad: 0.5 * DEG,
    heave: 1.2,
    flashS: 0.025,
    flashLight: 0.3,
}
FEEL[WEAPON_KICKSHOT] = {
    backM: 0.13,
    pitchRad: 9 * DEG,
    omega: 4.5 / 0.3,
    stack: 1.1,
    rollRad: 3.2 * DEG,
    yawRad: 1.4 * DEG,
    heave: 7,
    flashS: 0.045,
    flashLight: 0.7,
}
FEEL[WEAPON_THUMPER] = {
    backM: 0.1,
    pitchRad: 6 * DEG,
    omega: 4.5 / 0.35,
    stack: 1.1,
    rollRad: 2.2 * DEG,
    yawRad: 0.8 * DEG,
    heave: 6,
    flashS: 0.06,
    flashLight: 0.5,
}
FEEL[WEAPON_LANCE] = {
    backM: 0.16, // at full charge: 4 cm + 12 cm x charge
    pitchRad: 7 * DEG,
    omega: 4.5 / 0.4,
    stack: 1.1,
    rollRad: 1.4 * DEG,
    yawRad: 0,
    heave: 5,
    flashS: 0.08,
    flashLight: 0.8,
}

const LAG_S = 0.03 // FEEL 4.4: the model trails a turn by 0.03 degrees per degree a second
const LAG_MAX = 4 * DEG
const LAG_OMEGA = 38 // back within 120 ms
const BOB_STRIDE_M = 2.6 // the camera rig's cadence, so hands and head step together
const BOB_FULL_SPEED = 8.5
const BOB_LAG_S = 0.06
const BOB_UP_M = 0.0075
const BOB_SIDE_M = 0.0055
const KICK_COUNTER = 0.5 // share of the camera's kick and shake the hands do not follow
const ROLL_COUNTER = 0.35
const SWITCH_DROP_SHARE = 0.36 // of the raise time: the old weapon leaves fast, the new one takes the rest
const STRIP_WIPE_S = 0.12
const PUMP_START_S = 0.25 // FEEL 4.1: the Kickshot pumps from 250 to 600 ms
const PUMP_BACK_S = 0.4
const PUMP_HOLD_S = 0.44
const PUMP_END_S = 0.6
const ROPE_SEGMENTS = 40
const ROPE_RETRACT_S = 0.1

// The hold: where the grip sits in front of the lens and how the barrel converges on the crosshair.
const RIGHT_REST = new THREE.Vector3(0.17, -0.168, -0.37)
const LEFT_REST = new THREE.Vector3(-0.225, -0.212, -0.35)
const LANCE_FLASH_MESH_S = 0.035

// ---- springs ------------------------------------------------------------------------------------------------------

type Spring = { x: number; v: number }

const spring = (): Spring => ({ x: 0, v: 0 })

/** Exact step of a damped spring toward target: stable and identical at any frame time. zeta 1 is critical. */
function springTo(s: Spring, target: number, omega: number, zeta: number, dt: number): number {
    const x0 = s.x - target
    if (zeta >= 1) {
        const e = Math.exp(-omega * dt)
        const c = s.v + omega * x0
        s.x = target + (x0 + c * dt) * e
        s.v = (c - omega * (x0 + c * dt)) * e
    } else {
        const zw = zeta * omega
        const wd = omega * Math.sqrt(1 - zeta * zeta)
        const e = Math.exp(-zw * dt)
        const cs = Math.cos(wd * dt)
        const sn = Math.sin(wd * dt)
        const b = (s.v + zw * x0) / wd
        s.x = target + e * (x0 * cs + b * sn)
        s.v = e * ((b * wd - zw * x0) * cs - (x0 * wd + zw * b) * sn)
    }
    return s.x
}

function smoothstep(lo: number, hi: number, x: number): number {
    const t = saturate((x - lo) / (hi - lo))
    return t * t * (3 - 2 * t)
}

/** Smooth, never repeating in practice, in -1..1: two sines that do not share a period. */
const wobble = (t: number, seed: number): number =>
    0.6 * Math.sin(t * 1.0 + seed) + 0.4 * Math.sin(t * 2.3 + seed * 1.7)

// ---- geometry kit -------------------------------------------------------------------------------------------------
// Build-time only. A Builder collects flat-shaded triangles with a color and three numbers per vertex: roughness,
// metalness and emissive for lit parts, or channel and position along a strip for glow parts.

type Mat = { r: number; g: number; b: number; p0: number; p1: number; p2: number }

function lit(hex: string, rough: number, metal: number, emissive = 0, gain = 1): Mat {
    const c = new THREE.Color(hex)
    return { r: c.r * gain, g: c.g * gain, b: c.b * gain, p0: rough, p1: metal, p2: emissive }
}

/** A glow part on a channel. t is where it sits along the channel's wipe, 0..1; -1 means front to back by position. */
const glow = (channel: number, t = -1): Mat => ({ r: 1, g: 1, b: 1, p0: channel, p1: t, p2: 0 })

const CERAMIC = lit(HEX_CERAMIC, 0.5, 0)
const CERAMIC_EDGE = lit(HEX_CERAMIC, 0.4, 0, 0, 1.1) // ART: a face's edge is a catch-light that draws the outline
const IRON = lit(HEX_IRON, 0.42, 0.85)
const STEEL = lit(HEX_STEEL, 0.26, 1) // worn edges and working parts
// The launcher's top faces lie flat under the sun beside the health number: polished steel there is a white patch.
const GAUNTLET_STEEL = lit(HEX_STEEL, 0.5, 1)
const GRIP = lit('#383B42', 0.9, 0)
const CLOTH = lit('#434851', 0.96, 0)
const BORE = lit('#1E2127', 0.9, 0.2)

type Builder = { pos: number[]; nor: number[]; col: number[]; par: number[]; m: THREE.Matrix4 }

const newBuilder = (): Builder => ({ pos: [], nor: [], col: [], par: [], m: new THREE.Matrix4() })

const _p = new THREE.Vector3()
const _h = new THREE.Vector3()

/**
 * One flat convex polygon. Winding is not the caller's problem: (hx, hy, hz) points to the outside and the face is
 * turned to agree with it.
 */
function face(b: Builder, pts: number[], mat: Mat, hx: number, hy: number, hz: number): void {
    const n = pts.length / 3
    const t: number[] = []
    for (let i = 0; i < n; i++) {
        _p.set(pts[i * 3], pts[i * 3 + 1], pts[i * 3 + 2]).applyMatrix4(b.m)
        t.push(_p.x, _p.y, _p.z)
    }
    // Newell's method: the normal of a polygon whose points need not be perfectly planar.
    let nx = 0
    let ny = 0
    let nz = 0
    for (let i = 0; i < n; i++) {
        const j = (i + 1) % n
        nx += (t[i * 3 + 1] - t[j * 3 + 1]) * (t[i * 3 + 2] + t[j * 3 + 2])
        ny += (t[i * 3 + 2] - t[j * 3 + 2]) * (t[i * 3] + t[j * 3])
        nz += (t[i * 3] - t[j * 3]) * (t[i * 3 + 1] + t[j * 3 + 1])
    }
    const len = Math.sqrt(nx * nx + ny * ny + nz * nz)
    if (len < 1e-12) return
    nx /= len
    ny /= len
    nz /= len
    _h.set(hx, hy, hz).transformDirection(b.m)
    const flip = nx * _h.x + ny * _h.y + nz * _h.z < 0
    if (flip) {
        nx = -nx
        ny = -ny
        nz = -nz
    }
    for (let k = 1; k < n - 1; k++) {
        const i1 = flip ? k + 1 : k
        const i2 = flip ? k : k + 1
        // A ring that closes to a point makes a triangle with no area: leave it out.
        const ux = t[i1 * 3] - t[0]
        const uy = t[i1 * 3 + 1] - t[1]
        const uz = t[i1 * 3 + 2] - t[2]
        const vx = t[i2 * 3] - t[0]
        const vy = t[i2 * 3 + 1] - t[1]
        const vz = t[i2 * 3 + 2] - t[2]
        const cx = uy * vz - uz * vy
        const cy = uz * vx - ux * vz
        const cz = ux * vy - uy * vx
        if (cx * cx + cy * cy + cz * cz < 1e-20) continue
        b.pos.push(t[0], t[1], t[2], t[i1 * 3], t[i1 * 3 + 1], t[i1 * 3 + 2], t[i2 * 3], t[i2 * 3 + 1], t[i2 * 3 + 2])
        for (let v = 0; v < 3; v++) {
            b.nor.push(nx, ny, nz)
            b.col.push(mat.r, mat.g, mat.b)
            b.par.push(mat.p0, mat.p1, mat.p2)
        }
    }
}

/** An axis-aligned box with every edge chamfered by c. The chamfers may take their own material (a worn edge). */
function box(
    b: Builder,
    x0: number,
    y0: number,
    z0: number,
    x1: number,
    y1: number,
    z1: number,
    c: number,
    mat: Mat,
    edge: Mat = mat,
): void {
    const o = [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2]
    const h = [Math.abs(x1 - x0) / 2, Math.abs(y1 - y0) / 2, Math.abs(z1 - z0) / 2]
    const cc = Math.max(0, Math.min(c, h[0] * 0.98, h[1] * 0.98, h[2] * 0.98))
    // The corner (sx, sy, sz) as seen from the face on `axis`: on that face, and pulled in by the chamfer on it.
    const corner = (axis: number, sx: number, sy: number, sz: number, out: number[]): void => {
        const s = [sx, sy, sz]
        for (let k = 0; k < 3; k++) out.push(o[k] + s[k] * (k === axis ? h[k] : h[k] - cc))
    }
    const unit = (axis: number, s: number): number[] => [axis === 0 ? s : 0, axis === 1 ? s : 0, axis === 2 ? s : 0]
    for (let axis = 0; axis < 3; axis++) {
        const u = (axis + 1) % 3
        const v = (axis + 2) % 3
        for (let s = -1; s <= 1; s += 2) {
            const pts: number[] = []
            const order = [1, 1, -1, 1, -1, -1, 1, -1]
            for (let k = 0; k < 4; k++) {
                const sg = [0, 0, 0]
                sg[axis] = s
                sg[u] = order[k * 2]
                sg[v] = order[k * 2 + 1]
                corner(axis, sg[0], sg[1], sg[2], pts)
            }
            const n = unit(axis, s)
            face(b, pts, mat, n[0], n[1], n[2])
        }
    }
    if (cc <= 0) return
    for (let a = 0; a < 3; a++) {
        const bx = (a + 1) % 3
        const cx = (a + 2) % 3
        for (let sa = -1; sa <= 1; sa += 2) {
            for (let sb = -1; sb <= 1; sb += 2) {
                const pts: number[] = []
                const sg = [0, 0, 0]
                sg[a] = sa
                sg[bx] = sb
                sg[cx] = 1
                corner(a, sg[0], sg[1], sg[2], pts)
                sg[cx] = -1
                corner(a, sg[0], sg[1], sg[2], pts)
                corner(bx, sg[0], sg[1], sg[2], pts)
                sg[cx] = 1
                corner(bx, sg[0], sg[1], sg[2], pts)
                const hint = [0, 0, 0]
                hint[a] = sa
                hint[bx] = sb
                face(b, pts, edge, hint[0], hint[1], hint[2])
            }
        }
    }
    for (let sx = -1; sx <= 1; sx += 2) {
        for (let sy = -1; sy <= 1; sy += 2) {
            for (let sz = -1; sz <= 1; sz += 2) {
                const pts: number[] = []
                corner(0, sx, sy, sz, pts)
                corner(1, sx, sy, sz, pts)
                corner(2, sx, sy, sz, pts)
                face(b, pts, edge, sx, sy, sz)
            }
        }
    }
}

/** A box given in gun coordinates: f is meters forward of the grip (the barrel runs down -Z). */
function fbox(
    b: Builder,
    x0: number,
    x1: number,
    y0: number,
    y1: number,
    f0: number,
    f1: number,
    c: number,
    mat: Mat,
    edge: Mat = mat,
): void {
    box(b, x0, y0, -f1, x1, y1, -f0, c, mat, edge)
}

const _bx = new THREE.Vector3()
const _by = new THREE.Vector3()
const _bz = new THREE.Vector3()
const _bm = new THREE.Matrix4()
const _saved = new THREE.Matrix4()
const _beamSaved = new THREE.Matrix4()

/** A chamfered bar from A to B (gun coordinates), w wide across the gun and h in the other direction. */
function beam(
    b: Builder,
    ax: number,
    ay: number,
    af: number,
    bx: number,
    by: number,
    bf: number,
    w: number,
    h: number,
    c: number,
    mat: Mat,
    edge: Mat = mat,
): void {
    _bz.set(bx - ax, by - ay, -(bf - af))
    const len = _bz.length()
    _bz.multiplyScalar(1 / len)
    // Mostly vertical bars (grips, magazines) take "forward" as their up, so w stays the width across the gun.
    if (Math.abs(_bz.y) > 0.8) _by.set(0, 0, -1)
    else _by.set(0, 1, 0)
    _bx.crossVectors(_by, _bz).normalize()
    _by.crossVectors(_bz, _bx)
    _bm.makeBasis(_bx, _by, _bz).setPosition(ax, ay, -af)
    _beamSaved.copy(b.m)
    b.m.multiply(_bm)
    box(b, -w / 2, -h / 2, 0, w / 2, h / 2, len, c, mat, edge)
    b.m.copy(_beamSaved)
}

/** Where a profile point (u, v) at depth w lands. Axis 0: a side profile (f, y) across x. 2: a front profile (x, y). */
function profilePoint(axis: number, u: number, v: number, w: number, out: number[]): void {
    if (axis === 0) out.push(w, v, -u)
    else if (axis === 1) out.push(u, w, -v)
    else out.push(u, v, w)
}

/**
 * A silhouette pushed through the gun: the profile is extruded from w0 to w1 and its outer faces are pulled in by
 * `bevel`, which is what turns a flat cutout into a plate with an edge that catches light.
 */
function extrude(
    b: Builder,
    profile: number[],
    w0: number,
    w1: number,
    bevel: number,
    mat: Mat,
    axis = 0,
    edge: Mat = mat,
): void {
    const n = profile.length / 2
    let area = 0
    for (let i = 0; i < n; i++) {
        const j = (i + 1) % n
        area += profile[i * 2] * profile[j * 2 + 1] - profile[j * 2] * profile[i * 2 + 1]
    }
    const prof: number[] = []
    for (let i = 0; i < n; i++) {
        const k = area < 0 ? n - 1 - i : i
        prof.push(profile[k * 2], profile[k * 2 + 1])
    }
    const nu: number[] = []
    const nv: number[] = []
    for (let i = 0; i < n; i++) {
        const j = (i + 1) % n
        const dx = prof[j * 2] - prof[i * 2]
        const dy = prof[j * 2 + 1] - prof[i * 2 + 1]
        const l = Math.sqrt(dx * dx + dy * dy)
        nu.push(dy / l)
        nv.push(-dx / l)
    }
    const inset: number[] = []
    for (let i = 0; i < n; i++) {
        const p = (i + n - 1) % n
        // A miter, held back at sharp corners so a thin tip does not turn inside out.
        const d = Math.max(0.35, 1 + nu[p] * nu[i] + nv[p] * nv[i])
        inset.push(prof[i * 2] - (bevel * (nu[p] + nu[i])) / d, prof[i * 2 + 1] - (bevel * (nv[p] + nv[i])) / d)
    }
    const lo = Math.min(w0, w1)
    const hi = Math.max(w0, w1)
    const wa = lo + bevel
    const wb = hi - bevel
    const hint: number[] = []
    const dir = (u: number, v: number, w: number): void => {
        hint.length = 0
        profilePoint(axis, u, v, w, hint)
    }
    for (let i = 0; i < n; i++) {
        const j = (i + 1) % n
        const pts: number[] = []
        profilePoint(axis, prof[i * 2], prof[i * 2 + 1], wa, pts)
        profilePoint(axis, prof[j * 2], prof[j * 2 + 1], wa, pts)
        profilePoint(axis, prof[j * 2], prof[j * 2 + 1], wb, pts)
        profilePoint(axis, prof[i * 2], prof[i * 2 + 1], wb, pts)
        dir(nu[i], nv[i], 0)
        face(b, pts, mat, hint[0], hint[1], hint[2])
        if (bevel <= 0) continue
        for (let s = -1; s <= 1; s += 2) {
            const wOut = s < 0 ? lo : hi
            const wIn = s < 0 ? wa : wb
            const q: number[] = []
            profilePoint(axis, inset[i * 2], inset[i * 2 + 1], wOut, q)
            profilePoint(axis, inset[j * 2], inset[j * 2 + 1], wOut, q)
            profilePoint(axis, prof[j * 2], prof[j * 2 + 1], wIn, q)
            profilePoint(axis, prof[i * 2], prof[i * 2 + 1], wIn, q)
            dir(nu[i], nv[i], s)
            face(b, q, edge, hint[0], hint[1], hint[2])
        }
    }
    const cap = bevel > 0 ? inset : prof
    const contour: THREE.Vector2[] = []
    for (let i = 0; i < n; i++) contour.push(new THREE.Vector2(cap[i * 2], cap[i * 2 + 1]))
    const tris = THREE.ShapeUtils.triangulateShape(contour, [])
    for (const tri of tris) {
        for (let s = -1; s <= 1; s += 2) {
            const pts: number[] = []
            for (let k = 0; k < 3; k++) profilePoint(axis, cap[tri[k] * 2], cap[tri[k] * 2 + 1], s < 0 ? lo : hi, pts)
            dir(0, 0, s)
            face(b, pts, mat, hint[0], hint[1], hint[2])
        }
    }
}

type TubeOptions = {
    phase?: number // angle of the first corner; the default puts a flat on top
    capBack?: boolean
    capFront?: boolean
    bore?: number // radius of a hole in the front cap
    boreDepth?: number
    capMat?: Mat
}

/** A faceted barrel along the gun: `rings` is (f, radius) pairs from the back to the front. */
function tube(b: Builder, cx: number, cy: number, rings: number[], sides: number, mat: Mat, o: TubeOptions = {}): void {
    const phase = o.phase ?? Math.PI / 2 + Math.PI / sides
    const capMat = o.capMat ?? mat
    const nr = rings.length / 2
    const px = (r: number, k: number): number => cx + Math.cos(phase + (k / sides) * TAU) * r
    const py = (r: number, k: number): number => cy + Math.sin(phase + (k / sides) * TAU) * r
    const ring = (r: number, f: number, out: number[]): void => {
        for (let k = 0; k < sides; k++) out.push(px(r, k), py(r, k), -f)
    }
    for (let i = 0; i < nr - 1; i++) {
        const f0 = rings[i * 2]
        const r0 = rings[i * 2 + 1]
        const f1 = rings[i * 2 + 2]
        const r1 = rings[i * 2 + 3]
        // A step or a cone leans its faces back (+Z) when the radius grows toward the muzzle.
        const lean = clamp((r1 - r0) / (Math.abs(f1 - f0) + 1e-4), -50, 50)
        for (let k = 0; k < sides; k++) {
            const am = phase + ((k + 0.5) / sides) * TAU
            const pts = [px(r0, k), py(r0, k), -f0, px(r0, k + 1), py(r0, k + 1), -f0]
            pts.push(px(r1, k + 1), py(r1, k + 1), -f1, px(r1, k), py(r1, k), -f1)
            face(b, pts, mat, Math.cos(am), Math.sin(am), lean)
        }
    }
    if (o.capBack !== false && rings[1] > 0) {
        const pts: number[] = []
        ring(rings[1], rings[0], pts)
        face(b, pts, capMat, 0, 0, 1)
    }
    const fEnd = rings[nr * 2 - 2]
    const rEnd = rings[nr * 2 - 1]
    if (o.capFront === false || rEnd <= 0) return
    const bore = o.bore ?? 0
    if (bore <= 0) {
        const pts: number[] = []
        ring(rEnd, fEnd, pts)
        face(b, pts, capMat, 0, 0, -1)
        return
    }
    const depth = o.boreDepth ?? bore * 2
    for (let k = 0; k < sides; k++) {
        const am = phase + ((k + 0.5) / sides) * TAU
        const rim = [px(rEnd, k), py(rEnd, k), -fEnd, px(rEnd, k + 1), py(rEnd, k + 1), -fEnd]
        rim.push(px(bore, k + 1), py(bore, k + 1), -fEnd, px(bore, k), py(bore, k), -fEnd)
        face(b, rim, capMat, 0, 0, -1)
        const wall = [px(bore, k), py(bore, k), -fEnd, px(bore, k + 1), py(bore, k + 1), -fEnd]
        wall.push(px(bore, k + 1), py(bore, k + 1), -(fEnd - depth), px(bore, k), py(bore, k), -(fEnd - depth))
        face(b, wall, BORE, -Math.cos(am), -Math.sin(am), 0)
    }
    const floor: number[] = []
    ring(bore, fEnd - depth, floor)
    face(b, floor, BORE, 0, 0, -1)
}

/** Adds a three primitive, keeping its own (smooth) normals, moved by the builder's matrix. */
function addGeometry(b: Builder, geometry: THREE.BufferGeometry, mat: Mat): void {
    const g = geometry.index === null ? geometry : geometry.toNonIndexed()
    const pos = g.getAttribute('position')
    const nor = g.getAttribute('normal')
    for (let i = 0; i < pos.count; i++) {
        _p.set(pos.getX(i), pos.getY(i), pos.getZ(i)).applyMatrix4(b.m)
        b.pos.push(_p.x, _p.y, _p.z)
        _h.set(nor.getX(i), nor.getY(i), nor.getZ(i)).transformDirection(b.m)
        b.nor.push(_h.x, _h.y, _h.z)
        b.col.push(mat.r, mat.g, mat.b)
        b.par.push(mat.p0, mat.p1, mat.p2)
    }
    if (g !== geometry) g.dispose()
    geometry.dispose()
}

/** A coil: a ring around the barrel axis at (cx, cy), f meters forward. */
function coil(b: Builder, cx: number, cy: number, f: number, radius: number, thick: number, mat: Mat): void {
    _beamSaved.copy(b.m)
    b.m.multiply(_bm.makeTranslation(cx, cy, -f))
    addGeometry(b, new THREE.TorusGeometry(radius, thick, 6, 16), mat)
    b.m.copy(_beamSaved)
}

function litGeometry(b: Builder): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3))
    g.setAttribute('normal', new THREE.Float32BufferAttribute(b.nor, 3))
    g.setAttribute('color', new THREE.Float32BufferAttribute(b.col, 3))
    g.setAttribute('aSurf', new THREE.Float32BufferAttribute(b.par, 3))
    return g
}

const GLOW_CHANNELS = 4

function glowGeometry(b: Builder): THREE.BufferGeometry {
    const count = b.pos.length / 3
    // A strip that did not say where its parts sit wipes on from the back of the gun to the front.
    const zMin = new Array<number>(GLOW_CHANNELS).fill(Infinity)
    const zMax = new Array<number>(GLOW_CHANNELS).fill(-Infinity)
    for (let i = 0; i < count; i++) {
        const ch = b.par[i * 3]
        zMin[ch] = Math.min(zMin[ch], b.pos[i * 3 + 2])
        zMax[ch] = Math.max(zMax[ch], b.pos[i * 3 + 2])
    }
    const data: number[] = []
    for (let i = 0; i < count; i++) {
        const ch = b.par[i * 3]
        let t = b.par[i * 3 + 1]
        if (t < 0) t = (zMax[ch] - b.pos[i * 3 + 2]) / Math.max(1e-6, zMax[ch] - zMin[ch])
        // Kept just inside 0..1 so a full wipe lights the last part and an empty one lights nothing.
        data.push(ch, 0.01 + 0.98 * t)
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3))
    g.setAttribute('aGlow', new THREE.Float32BufferAttribute(data, 2))
    return g
}

// ---- materials ----------------------------------------------------------------------------------------------------

/** One standard material for every lit part: color, roughness, metalness and emissive ride on the vertices. */
function makeLitMaterial(): THREE.MeshStandardMaterial {
    const m = new THREE.MeshStandardMaterial({ vertexColors: true })
    m.name = 'vm-lit'
    m.onBeforeCompile = (shader) => {
        shader.vertexShader = shader.vertexShader
            .replace('#include <common>', '#include <common>\nattribute vec3 aSurf;\nvarying vec3 vSurf;')
            .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSurf = aSurf;')
        shader.fragmentShader = shader.fragmentShader
            .replace('#include <common>', '#include <common>\nvarying vec3 vSurf;')
            .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = vSurf.x;')
            .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = vSurf.y;')
            .replace(
                '#include <emissivemap_fragment>',
                '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vSurf.z;',
            )
    }
    m.customProgramCacheKey = () => 'vm-lit'
    return m
}

const GLOW_VERTEX = /* glsl */ `
attribute vec2 aGlow;
varying vec2 vGlow;

void main() {
    vGlow = aGlow;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`

// Light only, added over the dark part underneath: a strip that is off costs nothing and shows nothing.
const GLOW_FRAGMENT = /* glsl */ `
uniform vec4 uChan[${GLOW_CHANNELS}];   // level, wipe 0..1, white-hot 0..1, level of the part the wipe has not reached
uniform vec3 uColor[${GLOW_CHANNELS}];
varying vec2 vGlow;

void main() {
    int ch = int(vGlow.x + 0.5);
    vec4 p = uChan[ch];
    float on = step(vGlow.y, p.y);
    vec3 c = mix(uColor[ch], vec3(1.0), p.z * on) * p.x * mix(p.w, 1.0, on);
    gl_FragColor = vec4(c, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
}
`

type GlowSet = { material: THREE.ShaderMaterial; chan: THREE.Vector4[]; color: THREE.Color[] }

function makeGlow(name: string, hex: string): GlowSet {
    const chan: THREE.Vector4[] = []
    const color: THREE.Color[] = []
    for (let i = 0; i < GLOW_CHANNELS; i++) {
        chan.push(new THREE.Vector4(0, 1, 0, 0.05))
        color.push(new THREE.Color(hex))
    }
    const material = new THREE.ShaderMaterial({
        name,
        uniforms: { uChan: { value: chan }, uColor: { value: color } },
        vertexShader: GLOW_VERTEX,
        fragmentShader: GLOW_FRAGMENT,
        blending: THREE.AdditiveBlending,
        transparent: true,
        depthWrite: false,
    })
    return { material, chan, color }
}

const FLASH_VERTEX = /* glsl */ `
attribute float aCore;
varying float vCore;

void main() {
    vCore = aCore;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`

// ART law 3: a flash is a hard-edged shape of light, white inside and the accent outside. No soft sprite.
const FLASH_FRAGMENT = /* glsl */ `
uniform vec3 uColor;
uniform float uLevel;
uniform float uCoreEdge;
varying float vCore;

void main() {
    vec3 c = mix(vec3(1.0), uColor * 0.5, step(uCoreEdge, vCore)) * uLevel;
    gl_FragColor = vec4(c, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
}
`

/**
 * A ragged star across the muzzle plus two crossed blades down the line of fire. `wide` stretches it sideways (two
 * bores side by side), `up` squashes what would rise toward the crosshair (FEEL 4.1: flashes stay below the aim).
 */
function flashGeometry(
    points: number,
    radius: number,
    inner: number,
    wide: number,
    up: number,
    length: number,
): THREE.BufferGeometry {
    const pos: number[] = []
    const core: number[] = []
    const push = (x: number, y: number, z: number, c: number): void => {
        pos.push(x * wide, y > 0 ? y * up : y, z)
        core.push(c)
    }
    // Uneven point lengths: a perfect star reads as an icon, a ragged one as fire.
    const reach = [1, 0.55, 0.82, 0.48, 0.93, 0.6, 0.74, 0.5, 0.88]
    for (let k = 0; k < points; k++) {
        const a0 = (k / points) * TAU
        const a1 = ((k + 0.5) / points) * TAU
        const a2 = ((k + 1) / points) * TAU
        const r = radius * reach[k % reach.length]
        push(0, 0, 0, 0)
        push(Math.cos(a0) * inner, Math.sin(a0) * inner, 0, 0.5)
        push(Math.cos(a2) * inner, Math.sin(a2) * inner, 0, 0.5)
        push(Math.cos(a0) * inner, Math.sin(a0) * inner, 0, 0.5)
        push(Math.cos(a1) * r, Math.sin(a1) * r, 0, 1)
        push(Math.cos(a2) * inner, Math.sin(a2) * inner, 0, 0.5)
    }
    const w = inner * 0.9
    for (let k = 0; k < 2; k++) {
        const ax = k === 0 ? 1 : 0
        const ay = k === 0 ? 0 : 1
        for (let s = -1; s <= 1; s += 2) {
            push(0, 0, 0.01, 0)
            push(ax * w * s, ay * w * s, -length * 0.22, 1)
            push(0, 0, -length, 0.4)
        }
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    g.setAttribute('aCore', new THREE.Float32BufferAttribute(core, 1))
    return g
}

const ROPE_VERTEX = /* glsl */ `
uniform vec3 uA;        // the gauntlet, world
uniform vec3 uB;        // the hook, world
uniform vec4 uWave;     // amplitude m, wavelength m, phase, sag m
uniform float uWidth;   // m
uniform float uViewH;   // drawing buffer height, px
attribute vec2 aRope;   // 0..1 along, -1 or 1 across
varying vec2 vRope;
varying float vLen;

vec3 curve(float t, vec3 side, vec3 lift, float len) {
    // Pinned at both ends, widest before the middle: the throw's wave leaves the hand and dies toward the hook.
    float env = sin(3.14159 * t) * (1.25 - 0.7 * t);
    float ph = t * len * 6.28318 / uWave.y - uWave.z;
    vec3 p = mix(uA, uB, t);
    p += (side * sin(ph) + lift * 0.35 * cos(ph * 1.31 + 1.0)) * uWave.x * env;
    p.y -= uWave.w * sin(3.14159 * t);
    return p;
}

void main() {
    vec3 d = uB - uA;
    float len = max(length(d), 1e-3);
    vec3 dir = d / len;
    vec3 side = normalize(cross(dir, vec3(0.0, 1.0, 0.0)) + vec3(1e-4, 0.0, 0.0));
    vec3 lift = cross(side, dir);
    float t = aRope.x;
    vec3 p = curve(t, side, lift, len);
    vec3 q = curve(t + (t > 0.5 ? -0.01 : 0.01), side, lift, len);
    vec3 tangent = normalize(q - p) * (t > 0.5 ? -1.0 : 1.0);
    vec3 across = normalize(cross(tangent, cameraPosition - p));
    vec4 clip = projectionMatrix * viewMatrix * vec4(p, 1.0);
    // Never thinner than a pixel and a half: a centimeter of rope is far under a pixel at 25 m.
    float px = clip.w * 2.0 / (projectionMatrix[1][1] * uViewH);
    p += across * aRope.y * max(uWidth * 0.5, px * 0.8);
    vRope = aRope;
    vLen = len;
    gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}
`

const ROPE_FRAGMENT = /* glsl */ `
uniform vec3 uColor;
uniform float uLevel;
uniform float uTension;
uniform float uTime;
varying vec2 vRope;
varying float vLen;

void main() {
    float s = vRope.x * vLen;
    // Hard dashes of light running hand to anchor, brighter with tension (ART, grappleAttach).
    float dash = step(0.8, fract(s * 0.7 - uTime * 14.0)) * uTension;
    float core = step(abs(vRope.y), 0.4);
    vec3 c = mix(uColor, vec3(1.0), core * 0.3 + dash * 0.5) * uLevel * (1.0 + 1.2 * dash);
    gl_FragColor = vec4(c, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
}
`

function ropeGeometry(): THREE.BufferGeometry {
    const along: number[] = []
    const pos: number[] = []
    const index: number[] = []
    for (let i = 0; i <= ROPE_SEGMENTS; i++) {
        along.push(i / ROPE_SEGMENTS, -1, i / ROPE_SEGMENTS, 1)
        pos.push(0, 0, 0, 0, 0, 0)
        if (i < ROPE_SEGMENTS) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2)
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    g.setAttribute('aRope', new THREE.Float32BufferAttribute(along, 2))
    g.setIndex(index)
    return g
}

const ENV_VERTEX = /* glsl */ `
varying vec3 vDir;

void main() {
    vDir = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`

// The Last Light sky in a few lines (ART, "Palette"): what the gun's metal mirrors when the world has no
// environment map of its own.
const ENV_FRAGMENT = /* glsl */ `
uniform vec3 uSun;
varying vec3 vDir;

void main() {
    vec3 d = normalize(vDir);
    float toSun = max(dot(normalize(d.xz + 1e-5), normalize(uSun.xz)), 0.0);
    vec3 horizon = mix(vec3(0.565, 0.468, 0.604), vec3(1.0, 0.651, 0.352), toSun * toSun);
    vec3 sky = mix(horizon, vec3(0.150, 0.287, 0.565), smoothstep(0.0, 0.26, d.y));
    sky = mix(sky, vec3(0.024, 0.063, 0.184), smoothstep(0.26, 0.95, d.y));
    vec3 cloud = mix(vec3(0.156, 0.205, 0.392), vec3(1.0, 0.723, 0.515), 0.35 + 0.65 * toSun);
    vec3 c = mix(sky, cloud, smoothstep(0.0, -0.12, d.y));
    float s = max(dot(d, uSun), 0.0);
    c += vec3(1.0, 0.86, 0.66) * (10.0 * pow(s, 220.0) + 0.5 * pow(s, 10.0));
    gl_FragColor = vec4(c, 1.0);
}
`

function bakeSkyEnvironment(renderer: THREE.WebGLRenderer): THREE.Texture {
    const scene = new THREE.Scene()
    scene.name = 'vm-env-scene'
    const material = new THREE.ShaderMaterial({
        name: 'vm-env',
        uniforms: { uSun: { value: SUN_DIR.clone().normalize() } },
        vertexShader: ENV_VERTEX,
        fragmentShader: ENV_FRAGMENT,
        side: THREE.BackSide,
        depthWrite: false,
    })
    const dome = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), material)
    dome.name = 'vm-env-dome'
    scene.add(dome)
    const pmrem = new THREE.PMREMGenerator(renderer)
    const texture = pmrem.fromScene(scene, 0, 0.1, 50).texture
    texture.name = 'vm-env'
    pmrem.dispose()
    dome.geometry.dispose()
    material.dispose()
    return texture
}

// ---- rigs ---------------------------------------------------------------------------------------------------------
// Gun coordinates: x right, y up, f meters forward of the grip (the barrel runs down -Z). The eye is above, behind
// and to the left of the weapon, so detail goes on the top, the back and the left flank.

type Rig = {
    group: THREE.Group
    muzzle: THREE.Object3D
    flash: THREE.Mesh
    glow: GlowSet
    partA: THREE.Object3D // Stitch bolt, Kickshot sled, Thumper drum, Lance upper prong
    partB: THREE.Object3D // Kickshot pump, Lance lower prong
}

type Kit = { lit: THREE.Material; flash: THREE.ShaderMaterial }

function mesh(name: string, geometry: THREE.BufferGeometry, material: THREE.Material): THREE.Mesh {
    const m = new THREE.Mesh(geometry, material)
    m.name = name
    // The layer is a handful of draws that are always on screen, and recoil moves them further than their bounds.
    m.frustumCulled = false
    return m
}

function node(name: string, parent: THREE.Object3D): THREE.Group {
    const g = new THREE.Group()
    g.name = name
    parent.add(g)
    return g
}

/** Mirror helper: runs fn for the left side (-1) and the right side (1). */
function sides(fn: (s: number) => void): void {
    fn(-1)
    fn(1)
}

/** A flat patch facing up at height y: strips, lamps and slots on a top surface. */
function top(b: Builder, x0: number, x1: number, y: number, f0: number, f1: number, mat: Mat): void {
    face(b, [x0, y, -f0, x1, y, -f0, x1, y, -f1, x0, y, -f1], mat, 0, 1, 0)
}

/** A flat patch on the flank at x, facing outward. `rake` slides its top edge toward the muzzle. */
function flank(b: Builder, x: number, y0: number, y1: number, f0: number, f1: number, mat: Mat, rake = 0): void {
    face(b, [x, y0, -f0, x, y0, -f1, x, y1, -(f1 + rake), x, y1, -(f0 + rake)], mat, x, 0, 0)
}

/** A toothed rail on a top surface: the row of blocks that says "machine" at a glance and catches the sun. */
function rail(b: Builder, halfW: number, y0: number, y1: number, f0: number, f1: number, pitch: number): void {
    fbox(b, -halfW * 0.8, halfW * 0.8, y0, y0 + (y1 - y0) * 0.5, f0, f1, 0, IRON)
    for (let f = f0; f + pitch * 0.55 <= f1 + 1e-6; f += pitch) {
        fbox(b, -halfW, halfW, y0, y1, f, f + pitch * 0.55, 0.0012, IRON, STEEL)
    }
}

/** A hex bolt head on the flank at x (the sign picks the side). */
function hex(b: Builder, x: number, y: number, f: number, r: number): void {
    const saved = b.m.clone()
    b.m.multiply(_bm.makeTranslation(x, y, -f))
    b.m.multiply(_bm.makeRotationY(x < 0 ? Math.PI / 2 : -Math.PI / 2))
    tube(b, 0, 0, [-0.001, r, 0.0018, r, 0.0028, r * 0.72], 6, STEEL)
    b.m.copy(saved)
}

/**
 * The right hand on a grip that runs from (0, topY, topF) down to (0, botY, botF), and the forearm leaving the
 * frame. Blocky on purpose: an armored glove, read in the corner of the eye when the gun kicks or comes up.
 */
function addGripAndHand(b: Builder, topY: number, topF: number, botY: number, botF: number): void {
    const dy = botY - topY
    const dz = -(botF - topF)
    const len = Math.sqrt(dy * dy + dz * dz)
    const saved = b.m.clone()
    b.m.multiply(new THREE.Matrix4().makeRotationX(-Math.atan2(dz, -dy)).setPosition(0, topY, -topF))
    // Grip-local from here: the grip runs down -Y and +Z is the back strap.
    box(b, -0.016, -len, -0.022, 0.016, 0, 0.022, 0.006, GRIP)
    box(b, -0.006, -0.088, -0.012, 0.036, -0.012, 0.04, 0.011, CLOTH)
    for (let i = 0; i < 3; i++) {
        const y = -0.03 - i * 0.02
        box(b, -0.031, y - 0.009, -0.04, 0.024, y + 0.009, -0.012, 0.006, CLOTH)
    }
    box(b, -0.034, -0.024, -0.014, -0.014, -0.006, 0.032, 0.006, CLOTH)
    box(b, 0.03, -0.08, 0.0, 0.04, -0.02, 0.034, 0.004, CERAMIC, CERAMIC_EDGE)
    // Forearm from the wrist (w) to the elbow (e), a bracer plate on top and a cuff. beam() takes f forward, and
    // grip-local +Z is backward, hence the negative f values.
    const wx = 0.016
    const wy = -0.07
    const ex = 0.13
    const ey = -0.24
    beam(b, wx, wy, -0.03, ex, ey, -0.4, 0.064, 0.058, 0.014, CLOTH)
    beam(b, wx - 0.012, wy + 0.03, -0.07, ex - 0.012, ey + 0.03, -0.4, 0.05, 0.014, 0.005, CERAMIC, CERAMIC_EDGE)
    beam(b, wx, wy, -0.025, wx + 0.012, wy - 0.018, -0.065, 0.072, 0.066, 0.01, IRON, STEEL)
    b.m.copy(saved)
}

function finishRig(
    name: string,
    kit: Kit,
    weapon: number,
    parent: THREE.Object3D,
    body: Builder,
    bodyGlow: Builder | null,
    muzzle: number[], // y, f
    flashGeo: THREE.BufferGeometry,
): Rig {
    const group = node(name, parent)
    const glowSet = makeGlow(`${name}-glow`, HEX_ACCENT[weapon])
    group.add(mesh(`${name}-body`, litGeometry(body), kit.lit))
    if (bodyGlow !== null) group.add(mesh(`${name}-glow`, glowGeometry(bodyGlow), glowSet.material))
    const muzzleNode = node(`${name}-muzzle`, group)
    muzzleNode.position.set(0, muzzle[0], -muzzle[1])
    const flash = mesh(`${name}-flash`, flashGeo, kit.flash)
    flash.visible = false
    flash.renderOrder = 10
    muzzleNode.add(flash)
    const partA = node(`${name}-part-a`, group)
    const partB = node(`${name}-part-b`, group)
    return { group, muzzle: muzzleNode, flash, glow: glowSet, partA, partB }
}

function addPart(rig: Rig, part: THREE.Object3D, name: string, kit: Kit, lit: Builder, glowB: Builder | null): void {
    part.add(mesh(name, litGeometry(lit), kit.lit))
    if (glowB !== null) part.add(mesh(`${name}-glow`, glowGeometry(glowB), rig.glow.material))
}

// Stitch: a compact carbine whose long slotted shroud is its outline. The slots strobe with every shot.
function buildStitch(kit: Kit, parent: THREE.Object3D): Rig {
    const b = newBuilder()
    const g = newBuilder()
    const slide = newBuilder()
    const axis = 0.03
    const bead = lit(HEX_ACCENT[WEAPON_STITCH], 0.5, 0, 3)

    // Receiver: one ceramic plate with a stepped top line, an optic rail and two sight ears.
    const receiver = [-0.115, 0, -0.115, 0.04, -0.085, 0.06, 0.06, 0.06, 0.075, 0.052, 0.215, 0.052]
    receiver.push(0.215, 0.004, 0.15, -0.006, 0.02, -0.006, 0, 0)
    extrude(b, receiver, -0.024, 0.024, 0.005, CERAMIC, 0, CERAMIC_EDGE)
    rail(b, 0.0085, 0.06, 0.0665, -0.046, 0.056, 0.0145)
    sides((s) => {
        fbox(b, s * 0.0115, s * 0.0165, 0.06, 0.08, -0.076, -0.058, 0.0018, IRON, STEEL)
        // Cheek plate with two bolts, and the accent strip on an iron inlay.
        fbox(b, s * 0.0238, s * 0.0246, 0.024, 0.05, -0.106, -0.03, 0, IRON)
        hex(b, s * 0.0246, 0.037, -0.092, 0.0038)
        hex(b, s * 0.0246, 0.037, -0.044, 0.0038)
        fbox(b, s * 0.0238, s * 0.0243, 0.008, 0.021, -0.095, 0.195, 0, IRON)
        flank(g, s * 0.0246, 0.012, 0.017, -0.09, 0.19, glow(0))
    })
    fbox(b, -0.019, 0.019, -0.03, -0.004, 0.02, 0.165, 0.004, IRON, STEEL)
    // Trigger guard.
    fbox(b, -0.006, 0.006, -0.052, -0.046, -0.01, 0.06, 0.002, IRON, STEEL)
    fbox(b, -0.006, 0.006, -0.05, -0.028, 0.054, 0.06, 0.002, IRON, STEEL)
    // Magazine, raked forward, with a lit round counter down each face: the top rounds go first.
    beam(b, 0, -0.02, 0.105, 0, -0.15, 0.137, 0.03, 0.05, 0.005, IRON, STEEL)
    beam(b, 0, -0.146, 0.136, 0, -0.158, 0.139, 0.036, 0.056, 0.004, CERAMIC, CERAMIC_EDGE)
    for (let i = 0; i < 8; i++) {
        const t = 0.12 + i * 0.1
        const y = -0.02 - 0.13 * t
        const f = 0.105 + 0.032 * t
        sides((s) => flank(g, s * 0.0155, y - 0.008, y, f - 0.011, f + 0.013, glow(3, 1 - (i + 0.5) / 8)))
    }
    // Shroud: the slotted rail. Iron frame, ceramic spine, raked slots that lean the way the gun shoots.
    fbox(b, -0.019, 0.019, 0.002, 0.058, 0.215, 0.5, 0.005, IRON, STEEL)
    fbox(b, -0.013, 0.013, 0.0575, 0.064, 0.225, 0.49, 0.003, CERAMIC, CERAMIC_EDGE)
    fbox(b, -0.0045, 0.0045, 0.0638, 0.0648, 0.235, 0.48, 0, IRON)
    for (let i = 0; i < 7; i++) {
        const f = 0.243 + i * 0.035
        sides((s) => flank(g, s * 0.0193, 0.014, 0.046, f, f + 0.014, glow(1), 0.008))
        top(g, -0.0035, 0.0035, 0.0651, f + 0.004, f + 0.018, glow(1))
    }
    // Barrel and muzzle device; the device's sleeve is the part that heats.
    tube(b, 0, axis, [0.5, 0.0085, 0.59, 0.0085], 8, IRON, { capFront: false })
    const brake = [0.585, 0.0105, 0.592, 0.0138, 0.632, 0.0138, 0.638, 0.012]
    tube(b, 0, axis, brake, 6, IRON, { bore: 0.0065, capMat: STEEL })
    tube(g, 0, axis, [0.593, 0.0142, 0.631, 0.0142], 6, glow(2), { capBack: false, capFront: false })
    // Front sight: a hooded post with one accent bead.
    fbox(b, -0.0018, 0.0018, 0.064, 0.079, 0.462, 0.47, 0.0008, IRON, STEEL)
    sides((s) => fbox(b, s * 0.007, s * 0.0095, 0.064, 0.082, 0.456, 0.476, 0.001, IRON, STEEL))
    fbox(b, -0.0018, 0.0018, 0.079, 0.0815, 0.463, 0.469, 0, bead)
    // Foregrip and the stub of a stock.
    extrude(b, [0.26, 0.004, 0.405, 0.004, 0.388, -0.034, 0.3, -0.046, 0.266, -0.022], -0.016, 0.016, 0.004, GRIP)
    beam(b, 0, 0.036, -0.112, 0, 0.03, -0.27, 0.016, 0.016, 0.004, IRON, STEEL)
    beam(b, 0, 0.006, -0.112, 0, -0.03, -0.27, 0.012, 0.012, 0.003, IRON, STEEL)
    fbox(b, -0.018, 0.018, -0.052, 0.05, -0.288, -0.268, 0.005, GRIP)
    // Ejection port on the left, where the bolt runs.
    fbox(b, -0.0246, -0.0238, 0.027, 0.047, 0.0, 0.115, 0, BORE)
    addGripAndHand(b, -0.01, -0.02, -0.125, -0.066)

    fbox(slide, -0.031, -0.0242, 0.03, 0.044, 0.03, 0.062, 0.002, STEEL)
    fbox(slide, -0.043, -0.031, 0.033, 0.041, 0.036, 0.05, 0.002, STEEL)

    const flash = flashGeometry(4, 0.07, 0.011, 1, 0.7, 0.22)
    const rig = finishRig('vm-stitch', kit, WEAPON_STITCH, parent, b, g, [axis, 0.645], flash)
    addPart(rig, rig.partA, 'vm-stitch-bolt', kit, slide, null)
    return rig
}

// Kickshot: a short fat twin block on a sled. The gap behind the block, bridged by two rods and a spring, is where
// it slams back; the lug on the left flank is the pump.
function buildKickshot(kit: Kit, parent: THREE.Object3D): Rig {
    const b = newBuilder()
    const sled = newBuilder()
    const sledGlow = newBuilder()
    const pump = newBuilder()
    const axis = 0.036
    const paint = lit(HEX_ACCENT[WEAPON_KICKSHOT], 0.55, 0, 0, 0.7)
    const bead = lit(HEX_ACCENT[WEAPON_KICKSHOT], 0.5, 0, 3)

    // Bed and rear housing. The housing is the biggest thing on screen, so it carries plates, bolts and a notch.
    fbox(b, -0.036, 0.036, -0.024, 0, -0.06, 0.34, 0.005, IRON, STEEL)
    const housing = [-0.15, -0.012, -0.15, 0.04, -0.122, 0.072, -0.012, 0.072, 0, 0.062, 0, -0.012]
    extrude(b, housing, -0.046, 0.046, 0.008, CERAMIC, 0, CERAMIC_EDGE)
    fbox(b, -0.041, 0.041, 0.002, 0.06, -0.002, 0.007, 0.002, IRON, STEEL)
    fbox(b, -0.028, 0.028, -0.01, 0.066, -0.168, -0.148, 0.006, GRIP)
    fbox(b, -0.027, 0.027, 0.0715, 0.074, -0.116, -0.018, 0.001, IRON, STEEL)
    fbox(b, -0.004, 0.004, 0.0738, 0.0748, -0.11, -0.024, 0, paint)
    sides((s) => {
        fbox(b, s * 0.009, s * 0.019, 0.074, 0.088, -0.112, -0.096, 0.002, IRON, STEEL)
        fbox(b, s * 0.0455, s * 0.0466, 0.004, 0.046, -0.132, -0.018, 0, IRON)
        for (let i = 0; i < 3; i++) hex(b, s * 0.0466, 0.025, -0.118 + i * 0.043, 0.0042)
        fbox(b, s * 0.0456, s * 0.0464, 0.05, 0.056, -0.128, -0.022, 0, paint)
        // Guide rods: the sled rides them.
        tube(b, s * 0.031, axis, [0, 0.0058, 0.2, 0.0058], 8, STEEL)
    })
    // The buffer spring that the sled compresses.
    tube(b, 0, axis, [0, 0.0045, 0.2, 0.0045], 8, IRON)
    for (let i = 0; i < 5; i++) coil(b, 0, axis, 0.012 + i * 0.011, 0.0115, 0.0028, STEEL)
    // Pump rail under the bed.
    tube(b, 0, -0.032, [0.06, 0.005, 0.32, 0.005], 6, STEEL)
    fbox(b, -0.008, 0.008, -0.04, -0.022, 0.31, 0.33, 0.003, IRON, STEEL)
    // Trigger guard.
    fbox(b, -0.006, 0.006, -0.056, -0.05, -0.02, 0.056, 0.002, IRON, STEEL)
    fbox(b, -0.006, 0.006, -0.054, -0.022, 0.05, 0.056, 0.002, IRON, STEEL)
    addGripAndHand(b, -0.02, -0.03, -0.135, -0.078)

    // The sled: twin block, at rest 6 cm ahead of the housing.
    fbox(sled, -0.056, 0.056, 0.004, 0.068, 0.06, 0.3, 0.009, CERAMIC, CERAMIC_EDGE)
    fbox(sled, -0.058, 0.058, 0.002, 0.07, 0.292, 0.304, 0.004, IRON, STEEL)
    fbox(sled, -0.052, 0.052, 0.008, 0.064, 0.054, 0.062, 0.003, IRON, STEEL)
    const barrel = [0.3, 0.0275, 0.385, 0.0275, 0.392, 0.03, 0.408, 0.03]
    sides((s) => {
        tube(sled, s * 0.028, axis, barrel, 8, IRON, { bore: 0.0215, boreDepth: 0.06, capMat: STEEL })
        // The hot band behind each muzzle ring: the bores stay hot.
        const band = [0.36, 0.0281, 0.383, 0.0281]
        tube(sledGlow, s * 0.028, axis, band, 8, glow(1), { capBack: false, capFront: false })
        fbox(sled, s * 0.0555, s * 0.061, 0.008, 0.022, 0.075, 0.285, 0.002, IRON, STEEL)
        // Vent cuts across each barrel's back, and a ready lamp at the back of the block.
        for (let i = 0; i < 4; i++)
            fbox(sled, s * 0.016, s * 0.044, 0.0675, 0.0688, 0.11 + i * 0.03, 0.122 + i * 0.03, 0, BORE)
        fbox(sled, s * 0.012, s * 0.03, 0.0675, 0.0688, 0.07, 0.086, 0, BORE)
        top(sledGlow, s * 0.014, s * 0.028, 0.0691, 0.073, 0.083, glow(2))
    })
    // Spine between the barrels, with the accent strip and a bead at the front.
    fbox(sled, -0.008, 0.008, 0.066, 0.075, 0.068, 0.3, 0.003, IRON, STEEL)
    top(sledGlow, -0.003, 0.003, 0.0753, 0.08, 0.285, glow(0))
    fbox(sled, -0.003, 0.003, 0.075, 0.083, 0.286, 0.296, 0.001, bead)

    // The pump: a forend that wraps the bed, with a lug standing out of the left flank.
    fbox(pump, -0.042, 0.042, -0.066, -0.026, 0.16, 0.29, 0.007, GRIP)
    for (let i = 0; i < 5; i++) {
        fbox(pump, -0.0435, 0.0435, -0.062, -0.03, 0.172 + i * 0.024, 0.18 + i * 0.024, 0.002, IRON, STEEL)
    }
    fbox(pump, -0.076, -0.036, -0.03, 0.0, 0.18, 0.25, 0.006, IRON, STEEL)
    fbox(pump, -0.0768, -0.0752, -0.024, -0.006, 0.19, 0.24, 0, paint)

    const flash = flashGeometry(9, 0.1, 0.03, 1.35, 0.45, 0.2)
    const rig = finishRig('vm-kickshot', kit, WEAPON_KICKSHOT, parent, b, null, [axis, 0.415], flash)
    addPart(rig, rig.partA, 'vm-kickshot-sled', kit, sled, sledGlow)
    addPart(rig, rig.partB, 'vm-kickshot-pump', kit, pump, null)
    // The flash leaves the barrels, and the barrels ride the sled.
    rig.partA.add(rig.muzzle)
    return rig
}

// Thumper: a six-chamber drum hanging under a stub barrel. The drum indexes a sixth of a turn per shot.
function buildThumper(kit: Kit, parent: THREE.Object3D): Rig {
    const b = newBuilder()
    const g = newBuilder()
    const drum = newBuilder()
    const drumGlow = newBuilder()
    const axis = 0.062
    const drumY = 0.018

    // Rear frame, its side plates, the latch, and the shield plate the drum turns against.
    const frame = [-0.13, -0.012, -0.13, 0.05, -0.1, 0.086, 0.02, 0.086, 0.02, -0.03, -0.02, -0.03]
    extrude(b, frame, -0.032, 0.032, 0.006, CERAMIC, 0, CERAMIC_EDGE)
    sides((s) => {
        fbox(b, s * 0.0315, s * 0.0326, 0.0, 0.066, -0.116, 0.006, 0, IRON)
        hex(b, s * 0.0326, drumY, -0.03, 0.0075)
        hex(b, s * 0.0326, 0.052, -0.098, 0.0036)
        hex(b, s * 0.0326, 0.052, -0.012, 0.0036)
    })
    fbox(b, -0.009, 0.009, 0.104, 0.113, -0.028, 0.002, 0.002, STEEL)
    tube(b, 0, drumY, [0.02, 0.066, 0.03, 0.066], 12, IRON, { capMat: IRON })
    // Top strap and its accent strip; a bridge down to the barrel root.
    fbox(b, -0.014, 0.014, 0.086, 0.104, -0.03, 0.215, 0.004, IRON, STEEL)
    top(g, -0.004, 0.004, 0.1043, 0.006, 0.195, glow(0))
    fbox(b, -0.022, 0.022, 0.064, 0.104, 0.19, 0.215, 0.004, IRON, STEEL)
    // Lower frame: spine under the drum, the post that carries the barrel, the axle.
    fbox(b, -0.012, 0.012, -0.062, -0.048, -0.01, 0.3, 0.004, IRON, STEEL)
    fbox(b, -0.012, 0.012, -0.062, 0.034, 0.192, 0.214, 0.004, IRON, STEEL)
    tube(b, 0, drumY, [0.03, 0.007, 0.2, 0.007], 8, STEEL)
    // Stub barrel: ceramic sleeve, iron muzzle ring that glows after a shot, three vents on top.
    const sleeve = [0.19, 0.037, 0.206, 0.037, 0.206, 0.033, 0.345, 0.033]
    tube(b, 0, axis, sleeve, 10, CERAMIC, { capFront: false })
    const ring = [0.34, 0.0375, 0.372, 0.0375, 0.378, 0.035]
    tube(b, 0, axis, ring, 10, IRON, { bore: 0.027, boreDepth: 0.1, capMat: STEEL })
    for (let i = 0; i < 3; i++) fbox(b, -0.009, 0.009, 0.0935, 0.0955, 0.235 + i * 0.03, 0.251 + i * 0.03, 0, BORE)
    tube(g, 0, axis, [0.343, 0.0381, 0.37, 0.0381], 10, glow(2), { capBack: false, capFront: false })
    // Leaf sight: a tilted ladder on the strap.
    sides((s) => beam(b, s * 0.011, 0.104, 0.1, s * 0.011, 0.15, 0.085, 0.003, 0.004, 0.001, IRON, STEEL))
    for (let i = 0; i < 3; i++) {
        const y = 0.118 + i * 0.012
        const f = 0.096 - i * 0.004
        beam(b, -0.011, y, f, 0.011, y, f, 0.003, 0.0025, 0.0008, IRON, STEEL)
    }
    // Foregrip, trigger guard, stock.
    beam(b, 0, -0.06, 0.262, 0, -0.15, 0.244, 0.03, 0.036, 0.007, GRIP)
    fbox(b, -0.006, 0.006, -0.066, -0.06, -0.03, 0.05, 0.002, IRON, STEEL)
    beam(b, 0, 0.04, -0.128, 0, 0.03, -0.3, 0.022, 0.022, 0.005, IRON, STEEL)
    fbox(b, -0.02, 0.02, -0.04, 0.06, -0.318, -0.298, 0.006, GRIP)
    addGripAndHand(b, -0.03, -0.04, -0.142, -0.086)

    // The drum, built around its own axis so the part can spin: fluted iron, a ceramic plate between chambers and a
    // window on each chamber showing the round inside.
    const shell = [0.035, 0.06, 0.04, 0.066, 0.05, 0.066, 0.054, 0.062]
    shell.push(0.166, 0.062, 0.17, 0.066, 0.18, 0.066, 0.185, 0.06)
    tube(drum, 0, 0, shell, 12, IRON, { capMat: STEEL, phase: Math.PI / 12 })
    for (let i = 0; i < 6; i++) {
        const saved = drum.m.clone()
        drum.m.multiply(_bm.makeRotationZ((i / 6) * TAU))
        fbox(drum, -0.0125, 0.0125, 0.0595, 0.0645, 0.06, 0.16, 0.002, CERAMIC, CERAMIC_EDGE)
        drum.m.multiply(_bm.makeRotationZ(TAU / 12))
        fbox(drum, -0.0075, 0.0075, 0.06, 0.0627, 0.064, 0.156, 0, BORE)
        drumGlow.m.copy(drum.m)
        top(drumGlow, -0.005, 0.005, 0.063, 0.07, 0.15, glow(1, (i + 0.5) / 6))
        drum.m.copy(saved)
    }

    const flash = flashGeometry(7, 0.075, 0.034, 1, 0.55, 0.14)
    const rig = finishRig('vm-thumper', kit, WEAPON_THUMPER, parent, b, g, [axis, 0.385], flash)
    rig.partA.position.set(0, drumY, 0)
    addPart(rig, rig.partA, 'vm-thumper-drum', kit, drum, drumGlow)
    return rig
}

// Lance: a long two-prong fork fed by a row of charge coils. Charge lights the coils one by one, burns in the gap
// and pushes the prongs apart.
function buildLance(kit: Kit, parent: THREE.Object3D): Rig {
    const b = newBuilder()
    const g = newBuilder()
    const axis = 0.03
    const lens = lit(HEX_ACCENT[WEAPON_LANCE], 0.4, 0, 3)

    // Receiver with capacitor fins down both flanks.
    const receiver = [-0.14, 0, -0.14, 0.05, -0.11, 0.066, 0, 0.066, 0.015, 0.058, 0.015, -0.004]
    receiver.push(-0.02, -0.012, -0.1, -0.012)
    extrude(b, receiver, -0.022, 0.022, 0.005, CERAMIC, 0, CERAMIC_EDGE)
    sides((s) => {
        for (let i = 0; i < 5; i++) {
            const f = -0.125 + i * 0.02
            fbox(b, s * 0.0215, s * 0.03, 0.006, 0.046, f, f + 0.009, 0.002, IRON, STEEL)
        }
        fbox(b, s * 0.0218, s * 0.0223, 0.05, 0.059, -0.105, 0.005, 0, IRON)
        flank(g, s * 0.0226, 0.0525, 0.0565, -0.1, 0.0, glow(0))
        hex(b, s * 0.0222, 0.03, -0.006, 0.0036)
        // Two of the three rails of the cage around the coils.
        beam(b, s * 0.029, 0.013, 0.015, s * 0.029, 0.013, 0.245, 0.006, 0.006, 0.0015, IRON, STEEL)
        // The burn in the gap: a sheet of light between the prongs, seen through the slot from either side.
        flank(g, s * 0.0002, 0.0255, 0.0345, 0.285, 0.77, glow(2))
    })
    // Coil core, six coils (dark, so their light is all charge), and the top rail of the cage.
    tube(b, 0, axis, [0.015, 0.0135, 0.245, 0.0135], 10, IRON, { capFront: false })
    for (let i = 0; i < 6; i++) {
        const f = 0.042 + i * 0.035
        coil(b, 0, axis, f, 0.0215, 0.0062, IRON)
        coil(g, 0, axis, f, 0.0215, 0.0068, glow(1, (i + 0.5) / 6))
    }
    fbox(b, -0.004, 0.004, 0.06, 0.066, 0.015, 0.245, 0.0015, IRON, STEEL)
    tube(b, 0, axis, [0.24, 0.036, 0.262, 0.036, 0.275, 0.03], 8, CERAMIC, { capMat: IRON })
    // Scope: iron tube, steel rims, a lit eyepiece facing the eye.
    const scope = [-0.07, 0.011, -0.062, 0.014, -0.04, 0.014, -0.034, 0.011, 0.07, 0.011, 0.078, 0.0155, 0.11, 0.0155]
    tube(b, 0, 0.09, scope, 8, IRON, { bore: 0.012, boreDepth: 0.01, capMat: STEEL })
    tube(b, 0, 0.09, [-0.0705, 0.0085, -0.07, 0.0085], 8, lens, { capFront: false })
    fbox(b, -0.005, 0.005, 0.064, 0.08, -0.03, -0.014, 0.002, IRON, STEEL)
    fbox(b, -0.005, 0.005, 0.064, 0.08, 0.04, 0.056, 0.002, IRON, STEEL)
    // Trigger guard and a long skeleton stock with a cheek rest.
    fbox(b, -0.006, 0.006, -0.056, -0.05, -0.04, 0.04, 0.002, IRON, STEEL)
    fbox(b, -0.006, 0.006, -0.054, -0.012, 0.034, 0.04, 0.002, IRON, STEEL)
    beam(b, 0, 0.046, -0.138, 0, 0.04, -0.37, 0.016, 0.016, 0.004, IRON, STEEL)
    beam(b, 0, -0.004, -0.138, 0, -0.045, -0.37, 0.012, 0.012, 0.003, IRON, STEEL)
    fbox(b, -0.013, 0.013, 0.048, 0.058, -0.3, -0.18, 0.004, CERAMIC, CERAMIC_EDGE)
    fbox(b, -0.017, 0.017, -0.066, 0.058, -0.388, -0.368, 0.005, GRIP)
    addGripAndHand(b, -0.012, -0.05, -0.128, -0.096)

    // One prong, built pointing up from its pivot; the lower one is the same shape turned over.
    const prong = (flip: number): Builder => {
        const p = newBuilder()
        if (flip < 0) p.m.makeScale(1, -1, 1)
        const blade = [0, -0.004, 0, 0.018, 0.07, 0.024, 0.44, 0.011, 0.515, -0.004]
        extrude(p, blade, -0.0115, 0.0115, 0.004, CERAMIC, 0, CERAMIC_EDGE)
        // The conductor on the inner face, with studs: the surface the charge runs along.
        fbox(p, -0.006, 0.006, -0.0062, -0.0035, 0.02, 0.5, 0, IRON)
        for (let i = 0; i < 8; i++) {
            fbox(p, -0.008, 0.008, -0.0075, -0.0035, 0.05 + i * 0.055, 0.062 + i * 0.055, 0.001, STEEL)
        }
        // A dark inlay down the back, so the prong keeps a line when the sun blows the ceramic out.
        fbox(p, -0.003, 0.003, 0.0, 0.0245, 0.09, 0.2, 0, IRON)
        return p
    }

    const flash = flashGeometry(4, 0.09, 0.011, 1, 0.3, 0.3)
    const rig = finishRig('vm-lance', kit, WEAPON_LANCE, parent, b, g, [axis, 0.8], flash)
    rig.partA.position.set(0, axis + 0.014, -0.262)
    rig.partB.position.set(0, axis - 0.014, -0.262)
    addPart(rig, rig.partA, 'vm-lance-prong-up', kit, prong(1), null)
    addPart(rig, rig.partB, 'vm-lance-prong-down', kit, prong(-1), null)
    return rig
}

type Gauntlet = { group: THREE.Group; emitter: THREE.Object3D; reel: THREE.Object3D; glow: GlowSet }

// The left arm: an armored forearm carrying the grapple launcher. Magenta means "this flings you" (ART).
function buildGauntlet(kit: Kit, parent: THREE.Object3D): Gauntlet {
    const b = newBuilder()
    const g = newBuilder()
    const reel = newBuilder()
    const reelGlow = newBuilder()

    // Forearm, bracer plates and cuff.
    const forearm = [-0.4, -0.07, -0.4, 0.04, -0.06, 0.03, 0, 0.022, 0, -0.04, -0.06, -0.052]
    extrude(b, forearm, -0.04, 0.04, 0.01, CLOTH)
    sides((s) => {
        fbox(b, s * 0.039, s * 0.047, -0.04, 0.026, -0.3, -0.08, 0.004, CERAMIC, CERAMIC_EDGE)
        fbox(b, s * 0.024, s * 0.038, 0.03, 0.043, -0.32, -0.07, 0.004, CERAMIC, CERAMIC_EDGE)
    })
    fbox(b, -0.043, 0.043, -0.05, 0.03, -0.075, -0.045, 0.006, IRON, STEEL)
    // Fist: a block, a knuckle guard, four fingers and a thumb.
    fbox(b, -0.038, 0.038, -0.042, 0.022, 0.0, 0.076, 0.011, CLOTH)
    fbox(b, -0.036, 0.036, 0.02, 0.031, 0.01, 0.078, 0.004, CERAMIC, CERAMIC_EDGE)
    for (let i = 0; i < 4; i++) {
        const x = -0.036 + i * 0.0185
        fbox(b, x, x + 0.0165, -0.04, 0.004, 0.07, 0.094, 0.005, CLOTH)
        fbox(b, x + 0.002, x + 0.0145, 0.003, 0.009, 0.072, 0.09, 0.002, CERAMIC, CERAMIC_EDGE)
    }
    fbox(b, 0.036, 0.052, -0.024, 0.008, 0.012, 0.066, 0.006, CLOTH)
    // Launcher: iron housing with a ceramic lid on the forearm, a steel nozzle over the knuckles.
    fbox(b, -0.022, 0.022, 0.04, 0.073, -0.24, -0.05, 0.006, IRON, GAUNTLET_STEEL)
    fbox(b, -0.016, 0.016, 0.072, 0.0785, -0.232, -0.085, 0.003, CERAMIC, CERAMIC_EDGE)
    fbox(b, -0.0095, 0.0095, 0.0783, 0.0791, -0.216, -0.096, 0, BORE)
    const nozzle = [-0.05, 0.0165, -0.012, 0.0165, -0.004, 0.02, 0.02, 0.02, 0.026, 0.017]
    tube(b, 0, 0.056, nozzle, 8, GAUNTLET_STEEL, { bore: 0.01, boreDepth: 0.03, capMat: IRON })
    tube(g, 0, 0.056, [-0.044, 0.0171, -0.03, 0.0171], 8, glow(0), { capBack: false, capFront: false })
    // Readiness pips on the lid: they fill as the cooldown runs out.
    for (let i = 0; i < 4; i++) {
        const f = -0.21 + i * 0.028
        top(g, -0.008, 0.008, 0.0793, f, f + 0.018, glow(2, (i + 0.5) / 4))
    }
    // The reel, on the side of the arm the eye sees; built around its own axle (along X) so the part can spin.
    reel.m.makeRotationY(-Math.PI / 2)
    tube(reel, 0, 0, [-0.012, 0.022, -0.009, 0.029, 0.009, 0.029, 0.012, 0.022], 10, IRON, { capMat: STEEL })
    for (let i = 0; i < 5; i++) {
        const saved = reel.m.clone()
        reel.m.multiply(_bm.makeRotationZ((i / 5) * TAU))
        fbox(reel, -0.003, 0.003, 0.006, 0.027, 0.012, 0.014, 0, IRON)
        reelGlow.m.copy(reel.m)
        const spoke = [-0.002, 0.012, -0.0145, 0.002, 0.012, -0.0145, 0.002, 0.025, -0.0145, -0.002, 0.025, -0.0145]
        face(reelGlow, spoke, glow(1), 0, 0, -1)
        reel.m.copy(saved)
    }

    const group = node('vm-gauntlet', parent)
    const glowSet = makeGlow('vm-gauntlet-glow', HEX_MAGENTA)
    group.add(mesh('vm-gauntlet-body', litGeometry(b), kit.lit))
    group.add(mesh('vm-gauntlet-glow', glowGeometry(g), glowSet.material))
    const reelNode = node('vm-gauntlet-reel', group)
    reelNode.position.set(0.034, 0.056, 0.15)
    reelNode.add(mesh('vm-gauntlet-reel-body', litGeometry(reel), kit.lit))
    reelNode.add(mesh('vm-gauntlet-reel-glow', glowGeometry(reelGlow), glowSet.material))
    const emitter = node('vm-gauntlet-emitter', group)
    emitter.position.set(0, 0.056, -0.03)
    return { group, emitter, reel: reelNode, glow: glowSet }
}

// ---- the system ---------------------------------------------------------------------------------------------------

function isCollisionWorld(c: unknown): c is CollisionWorld {
    return typeof c === 'object' && c !== null && 'nodeBox' in c && 'planes' in c
}

export function createViewmodel(game: Game): System {
    const viewCamera = game.viewCamera
    // The renderer builds this camera with the fixed lens already; said again here because this layer is authored
    // against exactly these numbers.
    viewCamera.fov = 58
    viewCamera.near = 0.01
    viewCamera.far = 20
    viewCamera.updateProjectionMatrix()
    if (viewCamera.parent === null) game.viewScene.add(viewCamera)

    const kit: Kit = {
        lit: makeLitMaterial(),
        flash: new THREE.ShaderMaterial({
            name: 'vm-flash',
            uniforms: { uColor: { value: new THREE.Color() }, uLevel: { value: 0 }, uCoreEdge: { value: 0.55 } },
            vertexShader: FLASH_VERTEX,
            fragmentShader: FLASH_FRAGMENT,
            blending: THREE.AdditiveBlending,
            transparent: true,
            depthWrite: false,
            side: THREE.DoubleSide,
        }),
    }
    const flashUniforms = kit.flash.uniforms

    // ---- scene graph ----
    const root = node('vm-root', viewCamera)
    const kickPivot = node('vm-kick', root) // turns about the eye, against the camera's kick
    const right = node('vm-right', kickPivot)
    const left = node('vm-left', kickPivot)
    right.rotation.order = 'YXZ'
    left.rotation.order = 'YXZ'

    const rigs: Rig[] = []
    rigs[WEAPON_STITCH] = buildStitch(kit, right)
    rigs[WEAPON_KICKSHOT] = buildKickshot(kit, right)
    rigs[WEAPON_THUMPER] = buildThumper(kit, right)
    rigs[WEAPON_LANCE] = buildLance(kit, right)
    // Each weapon's own place in the hand: heavier ones sit lower and nearer the middle.
    rigs[WEAPON_STITCH].group.position.set(0, 0, 0)
    rigs[WEAPON_KICKSHOT].group.position.set(-0.012, -0.012, 0.02)
    rigs[WEAPON_THUMPER].group.position.set(-0.008, -0.03, 0.03)
    rigs[WEAPON_LANCE].group.position.set(0.004, 0.004, 0.03)
    for (let i = 0; i < WEAPON_COUNT; i++) rigs[i].group.visible = false
    const gauntlet = buildGauntlet(kit, left)

    // ---- lights ----
    // In the view scene, not under the camera: they keep the world's directions (the sun rakes the gun from where
    // the sun is), turned into this scene's space every frame.
    const sun = new THREE.DirectionalLight(HEX_SUN, SUN_INTENSITY)
    sun.name = 'vm-sun'
    sun.target.name = 'vm-sun-target'
    // A weak cool key fixed to the lens from over the left shoulder: the top planes never go flat, whatever the sun.
    const key = new THREE.DirectionalLight('#BFD3FF', 0.55)
    key.name = 'vm-key'
    key.target.name = 'vm-key-target'
    const flashLight = new THREE.PointLight('#FFFFFF', 0, 2.5, 2)
    flashLight.name = 'vm-flash-light'
    game.viewScene.add(sun, sun.target, key, key.target)
    const fallbackEnv = bakeSkyEnvironment(game.renderer)

    // ---- the rope and the two markers, in the world ----
    const ropeUniforms = {
        uA: { value: new THREE.Vector3() },
        uB: { value: new THREE.Vector3() },
        uWave: { value: new THREE.Vector4(0, 3, 0, 0) },
        uWidth: { value: 0.012 },
        uViewH: { value: 1080 },
        uColor: { value: new THREE.Color(HEX_MAGENTA) },
        uLevel: { value: 3 },
        uTension: { value: 0 },
        uTime: { value: 0 },
    }
    const ropeMaterial = new THREE.ShaderMaterial({
        name: 'vm-rope',
        uniforms: ropeUniforms,
        vertexShader: ROPE_VERTEX,
        fragmentShader: ROPE_FRAGMENT,
        side: THREE.DoubleSide,
    })
    const worldRoot = node('vm-world', game.scene)
    const rope = mesh('vm-rope', ropeGeometry(), ropeMaterial)
    rope.visible = false
    const hookColor = new THREE.Color(HEX_MAGENTA).multiplyScalar(5)
    const hook = mesh(
        'vm-rope-hook',
        new THREE.OctahedronGeometry(1, 0),
        new THREE.MeshBasicMaterial({ color: hookColor, fog: false }),
    )
    hook.scale.set(0.035, 0.035, 0.13)
    hook.visible = false
    worldRoot.add(rope, hook)
    const muzzleWorld = node('vm-muzzle-world', worldRoot)
    const emitterWorld = node('vm-emitter-world', worldRoot)

    // ---- state ----
    const rng = rngMake(0x51ed270b) // feedback has its own generator: never world.rng (FEEL 4)
    const trace = makeTrace()
    let clock = 0
    let shown = WEAPON_STITCH
    let switchTo = WEAPON_STITCH
    let switchT = 1 // seconds into the switch
    let switchDur = 0 // 0: no switch running
    let stripWipe = 1
    let dryT = 0
    let sinceFire = 10
    let pumpStage = 3 // 0 waiting, 1 racked back, 2 home; 3 idle
    let strobe = 0
    let heat = 0
    let boreHeat = 0
    let lanceFlash = 0
    let chargeSmooth = 0
    let drumTarget = 0
    let flashAge = 1
    let flashDur = 0
    let flashGain = 1
    let flashMirror = 1
    let lastYaw = 0
    let lastPitch = 0
    let hasLast = false
    let rateYaw = 0
    let ratePitch = 0
    let bobPhase = 0.5
    let bobAmount = 0
    let sunVis = 1
    let worldSun: THREE.DirectionalLight | null = null
    let sunSearch = 0
    let ropeState = GRAPPLE_IDLE
    let ropeRetract = 1 // seconds since release
    let ropePhase = 0
    let reelAngle = 0
    let grappleFlash = 0

    const kick = spring()
    const twist = spring()
    const nudge = spring() // roll in radians, for knocks that are not shots
    const heave = spring()
    const lagYaw = spring()
    const lagPitch = spring()
    const driftX = spring()
    const driftY = spring()
    const land = spring()
    const slide = spring()
    const wall = spring()
    const mantle = spring()
    const lowered = spring()
    const bolt = spring()
    const sled = spring()
    const drum = spring()
    const spread = spring()
    const thrust = spring()
    const aimYaw = spring()
    const aimPitch = spring()
    const ropeAmp = spring()
    const allSprings = [kick, twist, nudge, heave, lagYaw, lagPitch, driftX, driftY, land, slide, wall, mantle]
    allSprings.push(lowered, bolt, sled, drum, spread, thrust, aimYaw, aimPitch, ropeAmp)

    const qCam = new THREE.Quaternion()
    const qView = new THREE.Quaternion()
    const qRel = new THREE.Quaternion()
    const v1 = new THREE.Vector3()
    const v2 = new THREE.Vector3()
    const sunDir = new THREE.Vector3().copy(SUN_DIR).normalize()
    const ropeEnd = new THREE.Vector3()
    const ropeLast = new THREE.Vector3()
    const keyDir = new THREE.Vector3(-0.45, 0.8, 0.4).normalize()
    const zAxis = new THREE.Vector3(0, 0, 1)
    const white = new THREE.Color(1, 1, 1)
    const accents: THREE.Color[] = []
    const flashColors: THREE.Color[] = []
    for (let i = 0; i < WEAPON_COUNT; i++) {
        accents.push(new THREE.Color(HEX_ACCENT[i]))
        // ART law 4: player fire is the accent mixed halfway to white.
        flashColors.push(new THREE.Color(HEX_ACCENT[i]).lerp(white, 0.5))
    }
    const heatCold = new THREE.Color('#B02A0C')
    const heatHot = new THREE.Color('#FFD24A')

    function localActor(): Actor | undefined {
        return game.world?.actors[game.localActor]
    }

    function show(weapon: number): void {
        for (let i = 0; i < WEAPON_COUNT; i++) rigs[i].group.visible = i === weapon
        shown = weapon
        rigs[weapon].muzzle.add(flashLight)
        flashLight.color.copy(flashColors[weapon])
    }

    function beginSwitch(weapon: number): void {
        switchTo = weapon
        if (weapon === shown) {
            // Back to the weapon still in view: no swap to hide, the spring just brings it home.
            switchDur = 0
            return
        }
        // Start the drop from wherever the hands are (the drop curve is t squared), so a switch during a switch
        // never jumps.
        switchDur = WEAPONS[weapon].raiseTicks * DT
        switchT = Math.sqrt(saturate(lowered.x)) * switchDur * SWITCH_DROP_SHARE
    }

    function reset(): void {
        for (const s of allSprings) {
            s.x = 0
            s.v = 0
        }
        const a = localActor()
        show(a !== undefined ? a.weapon : WEAPON_STITCH)
        switchTo = shown
        // Come up from below, as after any switch: a spawn should feel like taking the weapon in hand.
        switchDur = WEAPONS[shown].raiseTicks * DT
        switchT = switchDur * SWITCH_DROP_SHARE
        lowered.x = 1
        stripWipe = 0
        dryT = 0
        sinceFire = 10
        pumpStage = 3
        strobe = 0
        heat = 0
        boreHeat = 0
        lanceFlash = 0
        chargeSmooth = 0
        drumTarget = 0
        flashAge = 1
        flashDur = 0
        hasLast = false
        rateYaw = 0
        ratePitch = 0
        ropeState = GRAPPLE_IDLE
        ropeRetract = 1
        grappleFlash = 0
        rope.visible = false
        hook.visible = false
    }

    function fire(weapon: number, charge: number): void {
        if (weapon < 0 || weapon >= WEAPON_COUNT) return
        if (shown !== weapon || switchDur > 0) {
            // The simulation says this weapon just fired, so it is up: the animation gives way to the fact.
            show(weapon)
            switchTo = weapon
            switchDur = 0
            lowered.x = 0
            lowered.v = 0
            stripWipe = 1
        }
        const feel = FEEL[weapon]
        const gain = weapon === WEAPON_LANCE ? (0.04 + 0.12 * charge) / 0.16 : 1
        // Most of the way back on the frame of the shot, the rest carried by speed: it peaks half a time constant
        // later at 0.97 of the table's value and is under a tenth of it at the settle time.
        kick.x = Math.min(kick.x + 0.8 * gain, feel.stack)
        kick.v += 0.8 * gain * feel.omega
        const r = rngNext(rng) * 2 - 1
        twist.x += 0.5 * r * gain
        twist.v += 16 * r * gain
        heave.v += feel.heave * gain
        flashAge = 0
        flashDur = feel.flashS
        flashGain = (0.85 + 0.3 * rngNext(rng)) * (weapon === WEAPON_LANCE ? 0.55 + 0.45 * charge : 1)
        rigs[weapon].flash.rotation.z = (rngNext(rng) - 0.5) * 0.8
        flashMirror = rngNext(rng) < 0.5 ? -1 : 1
        sinceFire = 0
        strobe = 1
        if (weapon === WEAPON_STITCH) {
            bolt.x = 1
            bolt.v = 0
            heat = Math.min(1, heat + 0.085)
        } else if (weapon === WEAPON_KICKSHOT) {
            sled.x = 1
            sled.v = 0
            boreHeat = 1
            pumpStage = 0
        } else if (weapon === WEAPON_THUMPER) {
            drumTarget += TAU / 6
        } else {
            lanceFlash = 0.35 + 0.65 * charge
        }
    }

    function onEvent(e: SimEvent): void {
        switch (e.type) {
            case 'fire':
                if (e.actor === game.localActor) fire(e.weapon, e.charge)
                break
            case 'weaponSwitch':
                if (e.actor === game.localActor) beginSwitch(e.weapon)
                break
            case 'dryFire':
                if (e.actor !== game.localActor) break
                dryT = 0.3
                kick.x += 0.1 // the click of a trigger with nothing behind it
                break
            case 'land': {
                if (e.actor !== game.localActor) break
                // FEEL 4.4: the model dips a quarter of what the camera does, and half of that into a slide.
                const s = saturate((e.impact - 4) / 16)
                const a = localActor()
                const intoSlide = a !== undefined && (a.sliding || (game.lastCmd.buttons & BTN_CROUCH) !== 0)
                const dipM = (e.impact > 4 ? 0.01 + 0.065 * s : 0.004) * (intoSlide ? 0.5 : 1)
                land.v -= dipM * 14 * Math.E
                // Start the stride on a footfall, as the camera rig does, so hands and head stay in step.
                if (bobAmount < 0.15) bobPhase = Math.floor(bobPhase) + 0.5
                break
            }
            case 'jump':
                if (e.actor !== game.localActor) break
                land.v -= e.kind === 'double' ? 0.5 : 0.3
                if (e.kind === 'wall') {
                    // Kicked off a wall: the gun rocks away from it.
                    const a = localActor()
                    if (a !== undefined) nudge.v += 2.5 * a.wallSide
                }
                break
            case 'mantle':
                if (e.actor === game.localActor) land.v -= 0.3
                break
            case 'grappleFire':
                if (e.actor !== game.localActor) break
                thrust.x = Math.max(thrust.x, 0.45)
                thrust.v += 16
                grappleFlash = 1
                ropeAmp.x = 0.02
                ropeAmp.v = 3
                break
            case 'grappleAttach':
                if (e.actor !== game.localActor) break
                thrust.v -= 9 // the line snaps taut and tugs the arm
                grappleFlash = 1
                land.v += 0.25
                break
            case 'grappleRelease':
                if (e.actor !== game.localActor) break
                thrust.v -= 5
                ropeRetract = 0
                break
            case 'actorHurt':
                if (e.actor !== game.localActor) break
                nudge.v += (rngNext(rng) * 2 - 1) * 3
                land.v -= 0.25
                break
            case 'actorSpawn':
                if (e.actor === game.localActor) reset()
                break
            default:
                break
        }
    }

    /** Carries a point of the first-person layer to the world point that covers the same pixel at the same depth. */
    function viewToWorld(object: THREE.Object3D, out: THREE.Vector3): void {
        object.getWorldPosition(out)
        viewCamera.worldToLocal(out)
        const pv = viewCamera.projectionMatrix.elements
        const pw = game.camera.projectionMatrix.elements
        out.x *= pv[0] / pw[0]
        out.y *= pv[5] / pw[5]
        out.applyMatrix4(game.camera.matrixWorld)
    }

    const pickSun = (o: THREE.Object3D): void => {
        if (worldSun === null && o instanceof THREE.DirectionalLight) worldSun = o
    }

    function updateLights(dt: number): void {
        if (worldSun === null && --sunSearch <= 0) {
            // The level may be built after this system, and a new world may bring a new sun.
            game.scene.traverse(pickSun)
            sunSearch = 240
        }
        let intensity = SUN_INTENSITY
        const light: THREE.DirectionalLight | null = worldSun
        if (light !== null) {
            light.getWorldPosition(v1)
            light.target.getWorldPosition(v2)
            if (v1.sub(v2).lengthSq() > 1e-8) sunDir.copy(v1).normalize()
            sun.color.copy(light.color)
            intensity = light.intensity
        }
        // One ray toward the sun: the gun goes dark and blue as you cross a shadow (ART, "Viewmodel").
        const col: unknown = game.world?.level.col
        let lit01 = 1
        if (isCollisionWorld(col)) {
            v1.setFromMatrixPosition(game.camera.matrixWorld)
            v2.copy(v1).addScaledVector(sunDir, 150)
            traceRay(col, trace, v1, v2)
            if (trace.fraction < 1 || trace.startSolid) lit01 = 0
        }
        sunVis += (lit01 - sunVis) * (1 - Math.exp(-dt / 0.08))
        sun.intensity = intensity * (0.06 + 0.94 * sunVis)

        game.camera.getWorldQuaternion(qCam)
        viewCamera.getWorldQuaternion(qView)
        // World directions into the view scene: undo the world camera, apply the view camera.
        qRel.copy(qCam).invert().premultiply(qView)
        sun.position.copy(sunDir).applyQuaternion(qRel)
        key.position.copy(keyDir).applyQuaternion(qView)
        const worldEnv = game.scene.environment
        const env = worldEnv ?? fallbackEnv
        if (game.viewScene.environment !== env) game.viewScene.environment = env
        game.viewScene.environmentIntensity = worldEnv !== null ? game.scene.environmentIntensity : 1
        game.viewScene.environmentRotation.setFromQuaternion(qRel)
    }

    function setChan(g: GlowSet, i: number, level: number, wipe: number, hot: number, dim: number): void {
        g.chan[i].set(level, wipe, hot, dim)
    }

    function frame(f: Frame): void {
        const dt = Math.min(f.dt, 0.1)
        const a = localActor()
        if (a === undefined) {
            root.visible = false
            rope.visible = false
            hook.visible = false
            return
        }
        root.visible = true
        clock += dt
        if (viewCamera.aspect !== game.camera.aspect) {
            viewCamera.aspect = game.camera.aspect
            viewCamera.updateProjectionMatrix()
        }
        const set = game.settings

        // ---- what the body is doing
        const sy = Math.sin(game.viewYaw)
        const cy = Math.cos(game.viewYaw)
        const sideSpeed = a.vel.x * cy - a.vel.z * sy
        const flatSpeed = Math.sqrt(a.vel.x * a.vel.x + a.vel.z * a.vel.z)
        const alive = a.alive

        // ---- sway: the hands trail the eyes
        if (hasLast && dt > 1e-5) {
            const k = 1 - Math.exp(-dt / 0.03)
            rateYaw += (clamp(angleDelta(lastYaw, game.viewYaw) / dt, -14, 14) - rateYaw) * k
            ratePitch += (clamp((game.viewPitch - lastPitch) / dt, -14, 14) - ratePitch) * k
        }
        lastYaw = game.viewYaw
        lastPitch = game.viewPitch
        hasLast = true
        springTo(lagYaw, clamp(-rateYaw * LAG_S, -LAG_MAX, LAG_MAX), LAG_OMEGA, 0.72, dt)
        springTo(lagPitch, clamp(-ratePitch * LAG_S, -LAG_MAX, LAG_MAX), LAG_OMEGA, 0.72, dt)
        // And the body's own velocity: strafing leaves the gun behind, rising drops it, falling floats it.
        springTo(driftX, clamp(sideSpeed * 0.0014, -0.016, 0.016), 16, 0.8, dt)
        springTo(driftY, clamp(a.vel.y * 0.0028, -0.03, 0.034), 15, 0.6, dt)

        // ---- bob, in step with the camera's stride
        const striding = alive && a.onGround && !a.sliding && !a.mantling
        if (striding) bobPhase += (flatSpeed * dt) / BOB_STRIDE_M
        if (bobPhase > 64) bobPhase -= 64
        const bobGoal = striding ? saturate(flatSpeed / BOB_FULL_SPEED) * (1 - smoothstep(11, 15, flatSpeed)) : 0
        bobAmount += (bobGoal - bobAmount) * (1 - Math.exp(-dt * (bobGoal > bobAmount ? 10 : 22)))
        const bob = bobAmount * set.viewBob
        const stride = bobPhase - (flatSpeed * BOB_LAG_S) / BOB_STRIDE_M
        const bobSway = Math.sin(Math.PI * stride)
        const bobUp = Math.cos(TAU * stride)

        // ---- poses
        springTo(land, 0, 14, 0.8, dt)
        springTo(slide, a.sliding ? 1 : 0, 16, 0.7, dt)
        springTo(wall, a.wallRunning ? a.wallSide : 0, 14, 0.8, dt)
        springTo(mantle, a.mantling ? 1 : 0, 20, 1, dt)

        // ---- weapon switch: down fast, swap below the frame, up with a little overshoot
        const want = a.weapon
        if (switchDur <= 0 && want !== shown && want >= 0 && want < WEAPON_COUNT) beginSwitch(want)
        let lower = alive ? 0 : 1
        if (switchDur > 0) {
            switchT += dt
            const dropS = switchDur * SWITCH_DROP_SHARE
            if (switchT < dropS && shown !== switchTo) {
                const t = switchT / dropS
                lower = t * t
            } else {
                if (shown !== switchTo) {
                    show(switchTo)
                    stripWipe = 0
                    kick.x = 0
                    kick.v = 0
                    sinceFire = 10
                    pumpStage = 3
                }
                const t = saturate((switchT - dropS) / (switchDur - dropS))
                // Ease-out-back: arrives a touch high and settles, and is home exactly when the weapon can fire.
                const u = t - 1
                if (alive) lower = -(u * u * u * 2.2 + u * u * 1.2)
                if (t >= 1) switchDur = 0
            }
            lowered.x = lower
            lowered.v = 0
        } else {
            springTo(lowered, lower, alive ? 28 : 12, 1, dt)
        }
        stripWipe = Math.min(1, stripWipe + dt / STRIP_WIPE_S)
        dryT = Math.max(0, dryT - dt)
        // "Blinks dim twice": two dark halves in 300 ms.
        const blink = dryT > 0 && Math.floor(dryT / 0.075) % 2 === 1 ? 0.15 : 1

        // ---- recoil
        const feel = FEEL[shown]
        springTo(kick, 0, feel.omega, 1, dt)
        springTo(twist, 0, 26, 0.45, dt)
        springTo(nudge, 0, 22, 0.5, dt)
        springTo(heave, 0, 11, 0.42, dt)
        sinceFire += dt
        strobe *= Math.exp(-dt / 0.045)
        heat = Math.max(0, heat - dt * 0.5)
        boreHeat *= Math.exp(-dt / 0.9)
        lanceFlash *= Math.exp(-dt / 0.13)

        // ---- Lance charge: the hold tightens and the whole gun hums
        const charge = shown === WEAPON_LANCE && a.weapon === WEAPON_LANCE ? a.charge : 0
        chargeSmooth += (charge - chargeSmooth) * (1 - Math.exp(-dt / (charge > chargeSmooth ? 0.03 : 0.012)))
        const hum = chargeSmooth * chargeSmooth
        const shakeT = clock * 61

        // ---- Kickshot pump: rack back, a beat, slam home
        let pump = 0
        let pumpPose = 0
        if (shown === WEAPON_KICKSHOT && pumpStage < 3) {
            if (sinceFire < PUMP_BACK_S) pump = smoothstep(PUMP_START_S, PUMP_BACK_S, sinceFire)
            else if (sinceFire < PUMP_HOLD_S) pump = 1
            else {
                const t = saturate((sinceFire - PUMP_HOLD_S) / (PUMP_END_S - PUMP_HOLD_S))
                pump = 1 - t * t
            }
            pumpPose = Math.sin(Math.PI * saturate((sinceFire - 0.2) / 0.44))
            if (pumpStage === 0 && sinceFire >= PUMP_BACK_S) {
                pumpStage = 1
                kick.v += 1.6 // the forend hits its back stop
            } else if (pumpStage === 1 && sinceFire >= PUMP_END_S) {
                pumpStage = 2
                kick.v -= 2.4 // and home: a shove forward
                heave.v += 1.5
            } else if (pumpStage === 2 && sinceFire >= PUMP_END_S + 0.1) {
                pumpStage = 3
            }
        }

        // ---- compose the right hand
        const breathe = 1 - 0.7 * saturate(flatSpeed / 6)
        const k = kick.x
        let px = RIGHT_REST.x
        let py = RIGHT_REST.y
        let pz = RIGHT_REST.z
        let rx = 1.2 * DEG
        let ry = 3.2 * DEG
        let rz = 0
        // breathing
        py += Math.sin(clock * 1.7) * 0.0022 * breathe
        px += Math.sin(clock * 0.85 + 1) * 0.0012 * breathe
        rx += Math.sin(clock * 1.7 + 0.7) * 0.0045 * breathe
        // sway and drift
        ry += lagYaw.x
        rx += lagPitch.x
        rz += lagYaw.x * 0.7 + driftX.x * 3.4
        px -= lagYaw.x * 0.05 + driftX.x
        py += lagPitch.x * 0.04 - driftY.x
        rx -= driftY.x * 1.4
        // bob
        px += BOB_SIDE_M * bobSway * bob
        py += BOB_UP_M * bobUp * bob
        rz -= 0.011 * bobSway * bob
        rx += 0.006 * Math.cos(TAU * stride + 0.6) * bob
        // landing, jumps
        py += land.x
        rx += land.x * 1.8
        // speed tucks the gun in
        const tuck = smoothstep(10, 24, flatSpeed)
        pz += 0.018 * tuck
        py -= 0.008 * tuck
        // slide: the gun cants over and drops; it stays clear of the reticle and the speed readout under it
        rz += 22 * DEG * slide.x
        px -= 0.012 * slide.x
        py -= 0.01 * slide.x
        ry += 3 * DEG * slide.x
        // wall-run: lean away from the wall
        rz += 12.5 * DEG * wall.x
        px -= 0.028 * wall.x
        py += 0.006 * Math.abs(wall.x)
        // mantle: the hands are busy
        py -= 0.11 * mantle.x
        rx -= 20 * DEG * mantle.x
        rz += 10 * DEG * mantle.x
        // switch, death
        const low = lowered.x
        py -= 0.24 * low
        px += 0.03 * low
        rx -= 38 * DEG * low
        rz -= 16 * DEG * low
        // recoil
        pz += feel.backM * k
        py += feel.backM * 0.1 * k - 0.012 * heave.x
        rx += feel.pitchRad * k - 0.02 * heave.x
        rz += feel.rollRad * twist.x + nudge.x
        ry += feel.yawRad * twist.x
        // pump pose: roll the gun to show the working side
        rz += 9 * DEG * pumpPose
        rx += 3 * DEG * pumpPose
        py -= 0.01 * pumpPose
        px -= 0.012 * pumpPose
        // charge
        pz += 0.02 * chargeSmooth
        px -= 0.012 * chargeSmooth
        py += 0.006 * chargeSmooth
        px += wobble(shakeT, 1) * 0.0011 * hum
        py += wobble(shakeT, 5) * 0.0011 * hum
        rz += wobble(shakeT, 9) * 0.007 * hum
        rx += wobble(shakeT, 13) * 0.003 * hum
        right.position.set(px, py, pz)
        right.rotation.set(rx, ry, rz)

        // The hands follow only part of the camera's kick and shake: the head moves, the gun mostly stays.
        kickPivot.rotation.set(
            -KICK_COUNTER * game.kickPitch,
            -KICK_COUNTER * game.kickYaw,
            -ROLL_COUNTER * game.kickRoll,
        )

        // ---- parts and glow of the weapon in hand
        const rig = rigs[shown]
        const gl = rig.glow
        const ammoShare = saturate(a.ammo[shown] / WEAPONS[shown].ammo)
        setChan(gl, 0, 2 * blink, stripWipe, 0, 0.04)
        if (shown === WEAPON_STITCH) {
            springTo(bolt, 0, 75, 1, dt)
            rig.partA.position.z = 0.04 * bolt.x
            setChan(gl, 1, (0.8 + 5 * strobe) * blink, 1, 0.6 * strobe, 0)
            gl.color[2].lerpColors(heatCold, heatHot, heat)
            setChan(gl, 2, 5 * heat * heat, 1, 0.4 * heat * heat, 0)
            setChan(gl, 3, 2.2 * blink, ammoShare, 0, 0.05)
        } else if (shown === WEAPON_KICKSHOT) {
            springTo(sled, 0, 13, 1, dt)
            rig.partA.position.z = 0.05 * sled.x
            rig.partB.position.z = 0.058 * pump
            gl.color[1].lerpColors(heatCold, heatHot, saturate(boreHeat * 1.4))
            setChan(gl, 1, 0.25 + 5 * boreHeat, 1, 0.6 * boreHeat * boreHeat, 0)
            const ready = pumpStage === 3 && a.refireTicks === 0 && a.switchTicks === 0 && a.ammo[shown] > 0
            setChan(gl, 2, (ready ? 3 : 0.12) * blink, 1, 0, 0)
        } else if (shown === WEAPON_THUMPER) {
            // Index with a click: under-damped, so the drum overshoots the detent and snaps back.
            springTo(drum, drumTarget, 30, 0.5, dt)
            if (drumTarget > TAU && Math.abs(drum.x - drumTarget) < 0.01) {
                drumTarget -= TAU
                drum.x -= TAU
            }
            rig.partA.rotation.z = drum.x
            setChan(gl, 1, (2 + 5 * strobe) * blink, ammoShare, 0.5 * strobe, 0.03)
            setChan(gl, 2, 5 * strobe + 1.5 * Math.exp(-sinceFire / 0.5), 1, strobe, 0)
        } else {
            // The prongs open with charge and slap shut on the shot.
            springTo(spread, chargeSmooth, 48, 0.32, dt)
            rig.partA.rotation.x = 2.4 * DEG * spread.x
            rig.partB.rotation.x = -2.4 * DEG * spread.x
            const full = chargeSmooth > 0.97 ? 0.75 + 0.25 * Math.sin(clock * 50) : 0
            const coilWipe = lanceFlash > 0.05 ? 1 : chargeSmooth
            // The shot empties the coils from the level they were charged to. Only the wipe front may cross the
            // bloom threshold of 1.0: any hotter and, with the gun kicked into the lens, the whole model goes white.
            const coilLevel = (0.9 + 1.1 * Math.max(chargeSmooth, lanceFlash)) * blink
            setChan(gl, 1, coilLevel, coilWipe, Math.max(0.5 * lanceFlash, 0.5 * full), 0.07)
            const flicker = 0.8 + 0.2 * wobble(clock * 47, 3)
            setChan(
                gl,
                2,
                5 * hum * flicker + 2 * lanceFlash,
                1,
                saturate(0.4 * chargeSmooth + full * 0.4 + 0.5 * lanceFlash),
                0,
            )
        }

        // ---- muzzle flash: on from the frame of the shot, for FEEL's time or one frame, whichever is longer
        const flashing = flashAge < flashDur
        // The Lance's star sits right under the crosshair, so it is gone before the eye looks for the hit; the light
        // on the gun keeps the full time.
        rig.flash.visible = flashing && (shown !== WEAPON_LANCE || flashAge < LANCE_FLASH_MESH_S)
        let flashNow = 0
        if (flashing) {
            const t = flashAge / flashDur
            flashNow = 1 - t * t
            const size = flashGain * (0.7 + 0.5 * t)
            rig.flash.scale.set(size * flashMirror, size, size)
            flashUniforms['uColor'].value.copy(flashColors[shown])
            flashUniforms['uLevel'].value = (shown === WEAPON_LANCE ? 4 : 7) * flashNow
            flashAge += Math.max(dt, 1e-4)
        }
        // The same light is the Lance's charge glow on its own prongs.
        flashLight.intensity = feel.flashLight * flashNow + 0.2 * hum + 0.15 * lanceFlash

        // ---- the gauntlet
        const grappling = alive && a.grapple !== GRAPPLE_IDLE
        const attached = alive && a.grapple === GRAPPLE_ATTACHED
        springTo(thrust, grappling ? 0.62 : 0, 20, 0.55, dt)
        let goalYaw = 0
        let goalPitch = 0
        if (grappling) {
            // Point the arm where the line goes, as far as an arm turns.
            v2.setFromMatrixPosition(game.camera.matrixWorld)
            v1.set(a.grapplePoint.x - v2.x, a.grapplePoint.y - v2.y, a.grapplePoint.z - v2.z)
            v1.applyQuaternion(game.camera.getWorldQuaternion(qCam).invert())
            goalYaw = clamp(Math.atan2(-v1.x, -v1.z), -0.5, 0.45)
            goalPitch = clamp(Math.atan2(v1.y, Math.sqrt(v1.x * v1.x + v1.z * v1.z)), -0.25, 0.6)
        }
        springTo(aimYaw, goalYaw, 16, 0.9, dt)
        springTo(aimPitch, goalPitch, 16, 0.9, dt)
        grappleFlash *= Math.exp(-dt / 0.09)
        const th = thrust.x
        const strain = attached ? saturate(flatSpeed / 18) : 0
        left.position.set(
            LEFT_REST.x + 0.05 * th - lagYaw.x * 0.05 - driftX.x - BOB_SIDE_M * bobSway * bob + 0.02 * low,
            LEFT_REST.y +
                0.085 * th +
                lagPitch.x * 0.04 -
                driftY.x -
                BOB_UP_M * bobUp * bob * 0.8 +
                land.x * 1.2 -
                0.2 * low +
                wobble(clock * 53, 2) * 0.0012 * strain -
                0.05 * mantle.x,
            LEFT_REST.z - 0.11 * th + 0.016 * tuck,
        )
        left.rotation.set(
            7 * DEG + lagPitch.x + aimPitch.x * th * 1.2 + land.x * 1.5 - 14 * DEG * low - 0.3 * mantle.x,
            -11 * DEG + lagYaw.x + aimYaw.x * th * 1.2,
            -14 * DEG +
                lagYaw.x * 0.6 +
                driftX.x * 3 +
                8 * DEG * slide.x +
                9 * DEG * wall.x +
                wobble(clock * 41, 7) * 0.01 * strain,
        )
        if (a.grapple === GRAPPLE_FLYING) reelAngle += dt * 60
        else if (attached) reelAngle -= dt * (8 + 30 * strain)
        if (reelAngle > TAU) reelAngle -= TAU
        else if (reelAngle < -TAU) reelAngle += TAU
        gauntlet.reel.rotation.x = reelAngle
        const ready = a.grappleCooldown <= 0 && !grappling
        const cool = 1 - saturate(a.grappleCooldown / MOVE.grappleCooldownTicks)
        // ART: magenta rests at 2 and goes to 5 when it is doing something.
        setChan(gauntlet.glow, 0, grappling ? 4 + 4 * grappleFlash : ready ? 2 : 0.25, 1, 0.7 * grappleFlash, 0)
        setChan(gauntlet.glow, 1, grappling ? 4 : ready ? 1 : 0.15, 1, 0, 0)
        setChan(gauntlet.glow, 2, ready ? 2 : 1.2, grappling ? 0 : cool, 0, 0.05)

        updateLights(dt)

        // ---- markers and the rope, in the world
        viewToWorld(rig.muzzle, muzzleWorld.position)
        viewToWorld(gauntlet.emitter, emitterWorld.position)
        ropeRetract += dt
        const start = emitterWorld.position
        let visible = false
        let ampGoal = 0
        let tension = 0
        let sag = 0
        if (grappling) {
            visible = true
            ropeEnd.set(a.grapplePoint.x, a.grapplePoint.y, a.grapplePoint.z)
            if (a.grapple === GRAPPLE_FLYING) {
                // The hook moves a fixed step per tick: draw it between the last tick and this one, like everything.
                const back = MOVE.grappleHookSpeedMps * DT * (1 - f.alpha)
                ropeEnd.x -= a.grappleDir.x * back
                ropeEnd.y -= a.grappleDir.y * back
                ropeEnd.z -= a.grappleDir.z * back
                ampGoal = Math.min(0.25, 0.03 + 0.035 * start.distanceTo(ropeEnd))
                ropePhase += dt * 40
            } else {
                // Taut: the throw's wave rings out in about 120 ms; what is left is slack, shown as sag and a ripple.
                const dx = a.grapplePoint.x - a.pos.x
                const dy = a.grapplePoint.y - (a.pos.y + MOVE.grappleChestM)
                const dz = a.grapplePoint.z - a.pos.z
                const dist = Math.sqrt(dx * dx + dy * dy + dz * dz)
                const slack = saturate((a.grappleLen - dist) / Math.max(1, a.grappleLen))
                ampGoal = 0.006 + 0.12 * slack
                sag = dist * (0.008 + 0.25 * slack)
                tension = 0.35 + 0.65 * saturate(flatSpeed / 18)
                ropePhase += dt * 16
            }
            ropeState = a.grapple
            ropeLast.copy(ropeEnd)
        } else if (ropeState !== GRAPPLE_IDLE && ropeRetract < ROPE_RETRACT_S && alive) {
            // Let go: the line whips back to the hand.
            visible = true
            const t = ropeRetract / ROPE_RETRACT_S
            ropeEnd.copy(ropeLast).lerp(start, t * t)
            ampGoal = 0.3
            ropePhase += dt * 50
        } else {
            ropeState = GRAPPLE_IDLE
        }
        springTo(ropeAmp, ampGoal, 34, 0.3, dt)
        rope.visible = visible
        hook.visible = visible
        if (visible) {
            if (ropePhase > 1e4) ropePhase -= 1e4
            ropeUniforms.uA.value.copy(start)
            ropeUniforms.uB.value.copy(ropeEnd)
            ropeUniforms.uWave.value.set(ropeAmp.x, 3.2, ropePhase, sag)
            ropeUniforms.uViewH.value = game.renderer.domElement.height
            ropeUniforms.uLevel.value = attached ? 3.2 + 5 * grappleFlash : 2.6
            ropeUniforms.uTension.value = tension
            ropeUniforms.uTime.value = clock % 1000
            hook.position.copy(ropeEnd)
            v1.copy(ropeEnd).sub(start)
            if (v1.lengthSq() > 1e-6) hook.quaternion.setFromUnitVectors(zAxis, v1.normalize())
        }
    }

    function onWorld(): void {
        worldSun = null
        sunSearch = 0
        sunVis = 1
        reset()
    }

    function resize(): void {
        if (viewCamera.aspect !== game.camera.aspect) {
            viewCamera.aspect = game.camera.aspect
            viewCamera.updateProjectionMatrix()
        }
    }

    reset()
    return { onEvent, frame, onWorld, resize }
}
