import { beatSec } from './clock.ts'
import { standard } from './bodies.ts'
import { clamp } from './mesh.ts'

// A strike lasts a tick and a half. Values are hand height, reach, shaft angle from vertical,
// forward weight transfer, twist at the waist and torso pitch. Hold the two identical contact keys.
type Key = [number, number, number, number, number, number]
const times = [0, 0.21, 0.32, 0.46, 0.53, 0.64, 0.8, 1]
export const impact = 0.46
export const shoulderLadder = 6
export const lampPose = 11
export const period = beatSec * 1.5
const ready: Key = [1.09, 0.43, 0.64, 0, 0, 0.03]
const chop: Key = [1.05, 0.45, 1.87, 0.096, -0.28, 0.21]
const mine: Key = [0.94, 0.45, 2.09, 0.12, -0.07, 0.28]
const forge: Key = [1.15, 0.45, 1.42, 0.074, -0.13, 0.12]
const slash: Key = [1.17, 0.51, 1.22, 0.11, -0.41, 0.16]
const block: Key = [0.96, 0.65, 0.72, -0.04, 0.17, -0.08]
const swings: Key[][] = [
    [],
    [
        ready,
        [1.76, 0.31, -0.47, -0.09, 0.54, -0.17],
        [1.8, 0.4, 0.04, -0.031, 0.19, -0.06],
        chop,
        chop,
        [1.22, 0.49, 1.46, 0.07, -0.27, 0.16],
        [1.04, 0.45, 1.18, 0.02, 0.03, 0.08],
        ready,
    ],
    [
        ready,
        [1.82, 0.31, -0.65, -0.12, 0.32, -0.21],
        [1.89, 0.36, -0.35, -0.02, 0.09, -0.04],
        mine,
        mine,
        [0.98, 0.46, 1.92, 0.09, -0.06, 0.28],
        [1.23, 0.42, 0.93, -0.02, 0.12, 0.01],
        ready,
    ],
    [],
    [
        ready,
        [1.49, 0.15, -0.54, -0.09, 0.71, -0.09],
        [1.52, 0.32, 0.31, 0.01, 0.23, 0.07],
        slash,
        slash,
        [1.13, 0.44, 1.47, 0.066, -0.56, 0.15],
        [0.97, 0.36, 1.14, 0, 0.11, 0.02],
        ready,
    ],
    [
        ready,
        [1.47, 0.39, -0.28, -0.06, 0.27, -0.08],
        [1.6, 0.42, 0.16, 0.02, 0.05, 0.04],
        forge,
        forge,
        [1.35, 0.45, 0.84, 0.03, -0.06, 0.05],
        [1.13, 0.48, 0.72, 0, 0, 0.02],
        ready,
    ],
    [
        ready,
        [1.17, 0.38, 0.31, 0.03, -0.24, 0],
        [1.03, 0.52, 0.45, 0.02, 0.08, 0.01],
        block,
        block,
        [1.1, 0.43, 0.24, -0.15, 0.38, -0.14],
        [1.01, 0.34, 0.23, -0.09, 0.23, -0.09],
        ready,
    ],
]
export function swingTime(t: number, id: number) {
    return t / period + (id === 16 || id === 22 ? 0 : (id * 0.61803399) % 1)
}
export function parries(t: number, id: number) {
    return (id === 22 && Math.floor(t / period) % 2 === 0) || (id === 16 && Math.floor(t / period) % 2 === 1)
}
export const traitsRow = 37
export const bones = 39
export const maxRigs = 256
const stride = bones * 12

// Each joint is three affine rows. Both passes fetch the same rows, so the blade casts the
// exact pose of the color pass. All kinematics are evaluated once, outside the vertex shader.
export class Rig {
    data = new Float32Array(stride * maxRigs)
    count = 0
    offset = 0
    key = new Float32Array(6)
    sample(tool: number, phase: number) {
        const keys = swings[tool]
        let j = 1
        while (j < 7 && phase > (times[j] ?? 1)) {
            j++
        }
        const a = keys?.[j - 1] ?? ready,
            b = keys?.[j] ?? ready
        const t = times[j - 1] ?? 0
        const u = clamp((phase - t) / ((times[j] ?? 1) - t))
        for (let i = 0; i < 6; i++) {
            const start = a[i] ?? 0
            this.key[i] = start + ((b[i] ?? 0) - start) * u
        }
    }
    // Map a downward limb in the bind pose to the segment between two joint positions.
    segment(
        bone: number,
        x: number,
        y: number,
        z: number,
        len: number,
        ax: number,
        ay: number,
        az: number,
        bx: number,
        by: number,
        bz: number,
        girth = 1,
    ) {
        const i = this.offset + bone * 12
        const d = this.data
        const u = (ax - bx) / len,
            v = (ay - by) / len,
            w = (az - bz) / len
        const r = Math.hypot(v, w) || 1
        const l = Math.hypot(u, r)
        const k = girth / r
        const h = (k * u) / l
        d[i] = (girth * r) / l
        d[i + 1] = u
        d[i + 2] = 0
        d[i + 4] = -h * v
        d[i + 5] = v
        d[i + 6] = -k * w
        d[i + 8] = -h * w
        d[i + 9] = w
        d[i + 10] = k * v
        d[i + 3] = ax - (x * girth * r) / l - y * u
        d[i + 7] = ay + x * h * v - y * v + z * k * w
        d[i + 11] = az + x * h * w - y * w - z * k * v
    }
    // Map one horizontal part of the tailor's pattern about a shared spine.
    trunk(
        bone: number,
        width: number,
        height: number,
        depth: number,
        pivot: number,
        x: number,
        y: number,
        z: number,
        cy: number,
        sy: number,
        cp: number,
        sp: number,
        shift = 0,
    ) {
        const d = this.data,
            i = this.offset + bone * 12
        d[i] = cy * width
        d[i + 1] = (shift + sy * sp) * height
        d[i + 2] = sy * cp * depth
        d[i + 3] = x - (shift + sy * sp) * height * pivot
        d[i + 4] = 0
        d[i + 5] = cp * height
        d[i + 6] = -sp * depth
        d[i + 7] = y - cp * height * pivot
        d[i + 8] = -sy * width
        d[i + 9] = cy * sp * height
        d[i + 10] = cy * cp * depth
        d[i + 11] = z - cy * sp * height * pivot
    }
    // Use the rail's own axes for both palms. The near fingers hook over the top
    // between two rungs, the other hand cups the underside one opening ahead.
    private wrist: [number, number, number] = [0, 0, 0]
    private holdRail(index: number, side: number, arm: number) {
        const front = side === 1
        const x = front ? 0.066 : -0.042
        const y = front ? -0.046 : 0.074
        const z = front ? clamp(0.49 * arm, 0.432, 0.57) : 0.196
        const d = this.data
        for (let k = 0; k < 3; k++) {
            const src = this.offset + 36 * 12 + k * 4
            const i = this.offset + (11 + index) * 12 + k * 4
            const a = d[src] ?? 0, b = d[src + 1] ?? 0, c = d[src + 2] ?? 0
            const p = a * x + b * y + c * z + (d[src + 3] ?? 0)
            this.wrist[k] = p
            // Roll the near palm thirty degrees over the outer corner of the wood.
            const palm = front ? a : 0.866 * a - 0.5 * b
            const up = front ? b : -0.5 * a - 0.866 * b
            d[i] = palm
            d[i + 1] = up
            d[i + 2] = c * side
            d[i + 3] = p - 0.278 * side * palm - 0.798 * up - 0.095 * side * c
        }
    }
    // Horizontal rings below the belt. The upper cape follows chest twist. The lower
    // panels trail independently and stop at the swept volume of the knees and heels.
    ring(index: number, x: number, y: number, z: number, scale = 1, twist = 0, width = 1) {
        const i = this.offset + index * 12
        const d = this.data
        d[i] = width
        d[i + 1] = 0
        d[i + 2] = 0
        d[i + 3] = x
        d[i + 4] = 0
        d[i + 5] = 1
        d[i + 6] = 0
        d[i + 7] = y
        d[i + 8] = twist
        d[i + 9] = 0
        d[i + 10] = scale
        d[i + 11] = z
    }
    // Only the seam rings use two weights. Preblend their matrices once here so
    // the depth and color paths still take exactly three texture reads per vertex.
    blend(to: number, a: number, b: number, t: number) {
        const d = this.data
        for (let k = 0; k < 12; k++) {
            const i = this.offset + k
            d[i + to * 12] = (d[i + a * 12] ?? 0) * (1 - t) + (d[i + b * 12] ?? 0) * t
        }
    }
    fall(amount: number) {
        // Pivot around the heel, leaving room for the shoulder blades at rest.
        const tilt = amount * amount * 1.466
        this.tip(tilt, 0, -0.092 * Math.sin(tilt))
        // The island and figure study raise the root separately.
        this.data[this.offset + traitsRow * 12 + 4] = -0.197 * amount
    }
    // Rotate the palette as a unit. The traits row is data, not a joint.
    tip(tilt: number, bank: number, rise: number) {
        const c = Math.cos(tilt), s = Math.sin(tilt)
        const u = Math.cos(bank), v = Math.sin(bank)
        const d = this.data
        for (let j = this.offset; j < this.offset + stride; j += 12) {
            if (j === this.offset + traitsRow * 12) continue
            for (let i = j; i < j + 4; i++) {
                const x = d[i] ?? 0, y = d[i + 4] ?? 0, z = d[i + 8] ?? 0
                const high = y * c + z * s
                d[i] = x * u - high * v
                d[i + 4] = x * v + high * u
                d[i + 8] = z * c - y * s
            }
            d[j + 7] = (d[j + 7] ?? 0) + rise
        }
    }
    pose(
        step: number,
        left: number,
        right: number,
        tool: number,
        phase: number,
        time = 0,
        turn = 0,
        trail = 0,
        load = 0,
        body = standard,
        look = 0,
        gesture = 0,
        dairy = false,
        fall = 0,
    ) {
        // Release the fighting stance before the shoulders land. Both hands
        // and the grip still use the same sampled key throughout the fall.
        const brace = 1 - clamp(fall * 1.5)
        if (fall) {
            phase *= brace
            step *= brace
            left *= brace
            right *= brace
            trail *= brace
            turn *= brace
        }
        const row = this.count++
        this.offset = row * stride
        this.sample(tool, phase)
        const strike = tool > 0 && tool !== 3
        const lamp = load === lampPose
        const ladder = load === shoulderLadder
        const raising = load === 7
        const climbing = load === 8
        const sit = load === 4
        const pack = load === 2
        const pole = load === 5
        const sack = load === 1 || pole
        const basket = load === 3
        const free = !load && !tool
        const rest = free ? Math.max(0, 1 - 3 * Math.abs(step) - trail) : 0
        const support = body.lean * rest
        const hipX = support * 0.056 + step * 0.041
        const shift = ladder ? 0.116 : basket ? -0.087 : sack ? -0.033 : -hipX * 0.68
        const weight = ladder ? 0.06 : pack ? 0.077 : strike ? (this.key[3] ?? 0) : 0
        let lean = (0.024 + body.weight * 0.088) * Math.abs(step)
        if (lamp) lean = 0.16 - left * 0.42
        else if (ladder) lean = 0.228
        else if (pack) lean = 0.34
        else if (sack) lean = 0.116
        else if (sit) lean = 0.09
        else if (strike) lean = this.key[5] ?? 0
        const pitch = body.pitch * (strike || load ? 0.42 : 1) + lean
        const yaw = strike ? (this.key[4] ?? 0)
            : ladder ? -0.198 + step * 0.125 - turn * 0.08
            : step * (0.23 - body.weight * 0.07) + support * 0.095
        const cp = Math.cos(pitch),
            cy = Math.cos(yaw),
            sp = Math.sin(pitch),
            sy = Math.sin(yaw)
        const torso = (body.height - body.head - 0.068 - body.legs) / 0.687
        const drop = strike ? 0.058 + 0.28 * Math.abs(weight) : (0.17 + 0.09 * body.weight) * step * step * body.legs
        const pelvis = sit ? 0.474 : body.legs - drop - (ladder ? 0.04 : 0)
        const lift = pelvis - 0.85
        const span = body.shoulder
        const shoulder = pelvis + 0.577 * cp * torso
        const shoulderX = hipX + 0.577 * torso * (shift + sp * sy)
        const shoulderZ = weight + 0.577 * torso * sp * cy
        this.trunk(0, span, torso, body.chest, 0.85, hipX, pelvis, weight, cy, sy, cp, sp, shift)
        const belly = 0.072 * Math.max(0, body.waist - 0.95)
        this.trunk(33, body.waist, torso, body.waist, 0.85, hipX, pelvis, weight + belly, cy, sy, cp, sp, shift)
        this.trunk(
            34,
            body.hip,
            torso,
            0.5 * (body.hip + body.waist),
            0.85,
            hipX,
            pelvis,
            weight,
            cy,
            sy,
            cp,
            sp,
            shift,
        )
        // Keep the chin above the collar. The eyes level out against a tilted spine.
        const neck = 0.11 * torso + 0.068
        const chin = shoulder + cp * neck
        const chinX = shoulderX + sy * sp * neck
        const chinZ = shoulderZ + cy * sp * neck + 0.032 + body.pitch * 0.32
        this.segment(
            35,
            0,
            1.656,
            0.022,
            0.196,
            chinX,
            chin + 0.071,
            chinZ,
            shoulderX,
            shoulder,
            shoulderZ,
            0.79 + 0.15 * body.weight,
        )
        const faceScale = body.head / 0.302
        const turnHead = yaw * 0.48 + (ladder ? Math.max(-0.16, look) : look)
        const nod = lamp ? 0.39 - left * 1.41 : pitch * 0.45
        this.trunk(
            32,
            faceScale * 0.93,
            faceScale,
            faceScale,
            1.59,
            chinX,
            chin,
            chinZ,
            Math.cos(turnHead),
            Math.sin(turnHead),
            Math.cos(nod),
            Math.sin(nod),
        )
        if (ladder) {
            // Rotate about the pad, so a trailing turn moves the tips but never lifts the load.
            const seat = Math.max(0.202, 0.255 * span)
            const sway = 0.052 + 0.079 * step - 0.18 * turn
            const dip = 0.151 + 0.038 * step + 0.009 * Math.sin(time * 3)
            this.trunk(36, 1, 1, 1, 0, shoulderX - seat * cy, shoulder + 0.077 * torso + 0.06,
                shoulderZ + seat * sy, Math.cos(sway), Math.sin(sway), Math.cos(dip), -Math.sin(dip))
            // Cant the top rail away from the temple, especially on a narrow frame.
            const roll = 0.135 + 0.05 * turn
            const c = Math.cos(roll), s = Math.sin(roll)
            for (let row = 0; row < 3; row++) {
                const i = this.offset + 36 * 12 + row * 4
                const x = this.data[i] ?? 0, y = this.data[i + 1] ?? 0
                this.data[i] = x * c + y * s
                this.data[i + 1] = y * c - x * s
            }
        }
        if (pack || sack) {
            this.trunk(36, pack ? 0.74 + 0.31 * span : 1, 1, 1, 1.427, shoulderX, shoulder, shoulderZ, cy, sy, cp, sp)
        }
        // One row carries age, facial mass, nose profile, gesture and the floor during a fall.
        const can = dairy && !sit && !pack && !strike
        if (dairy && !can) {
            // Put the pail down when both hands are needed for work.
            const i = this.offset + 38 * 12
            this.data.fill(0, i, i + 12)
        }
        const meta = this.offset + traitsRow * 12
        this.data[meta + 4] = 0
        this.data[meta] = body.age
        this.data[meta + 1] = body.weight
        this.data[meta + 2] = body.nose
        const both = ladder || pack || tool === 1 || tool === 2 || tool === 5
        this.data[meta + 3] = both ? 2 : lamp || tool || basket || sack ? 3 : gesture
        if (can) {
            this.data[meta + 3] = free && gesture !== 2 ? 4 + gesture : 2
        }
        const sweep = step * body.legs * (0.73 - 0.102 * body.weight)
        const y = this.key[0] ?? 0,
            z = this.key[1] ?? 0
        const angle = this.key[2] ?? 0
        const sword = tool === 4 || tool === 6
        const windup = clamp((0.46 - phase) / 0.14) * clamp(phase / 0.18)
        const hx = tool === 3 ? 0.293 : sword ? (tool === 6 ? 0.205 : 0.1 + 0.255 * windup) : 0.015
        const bend = sword ? (tool === 6 ? -0.41 : -0.19 + 0.37 * windup) : 0
        const vy = Math.cos(angle),
            vz = Math.sin(angle)
        for (let side = -1; side <= 1; side += 2) {
            const index = side === 1 ? 0 : 1
            const hip = side * 0.102
            const relaxed = side * support < 0 ? rest : 0
            const ankleY = 0.112 + (0.145 - 0.048 * body.weight) * Math.max(0, -step * side)
            const ankleZ = sit ? 0.487 : strike ? 0.235 * brace * side - 0.135 * (1 - brace) : -sweep * side + relaxed * 0.044
            const kneeY = sit ? 0.48 : (ankleY + pelvis) * 0.5 - 0.018 * relaxed
            const kneeZ = sit ? 0.41 : (ankleZ + weight) * 0.5 + (ladder ? 0.104 : 0.048) + 0.088 * Math.abs(step) + 0.017 * relaxed
            const leg = 0.64 + 0.36 * body.hip
            const thigh = hipX + hip * body.hip
            const foot = hip * leg + side * (relaxed * 0.041 + 0.015 * body.weight)
            const knee = (foot + thigh) * 0.5
            this.segment(1 + index, hip, 0.85, 0, 0.43, thigh, pelvis, weight, knee, kneeY, kneeZ, leg)
            this.segment(7 + index, hip, 0.42, 0, 0.31, knee, kneeY, kneeZ, foot, ankleY, ankleZ, leg)
            this.segment(14 + index, hip, 0.112, 0, 1, foot, ankleY, ankleZ, foot, ankleY - 1, ankleZ, leg)
            const u = side * 0.278
            const sx = shoulderX + u * cy * span
            const sz = shoulderZ - u * sy * span
            const carry = can && side === -1
            const point = free && gesture === 1 && side === 1
            const arm = 0.68 * body.arm
            const ease = Math.max(0.278 * span + 0.042, 0.219 * body.hip + 0.114, 0.19 * body.waist + 0.106)
            const grip = tool === 3 ? side === 1 : strike && (!sword || side === 1)
            const a = (side === 1 ? left : right) + side * support * 0.103
            const slide = sword ? 0 : side * 0.091
            const hold = side === 1
            // Choose one wrist target in world space, then solve the two arm segments together.
            let wx: number
            let wy: number
            let wz: number
            const braceRail = ladder && (!hold || !tool)
            if (braceRail) {
                this.holdRail(index, side, body.arm)
                wx = this.wrist[0]
                wy = this.wrist[1]
                wz = this.wrist[2]
            } else if (lamp) {
                wx = hold ? 0.045 : -0.226
                wy = (hold ? 1.665 : 1.15 + right) + left
                wz = hold ? 0.64 : 0.61
            } else if (load === 9) {
                wx = side * 0.265
                wy = 1.97
                wz = 0.17
            } else if (load === 10) {
                wx = side * 0.18
                wy = shoulder - 0.31 + 0.085 * side * Math.sin(phase * Math.PI * 2)
                wz = shoulderZ + 0.44
            } else if (raising || climbing) {
                wx = side * 0.33
                wy = shoulder + (climbing ? step * side * 0.65 : -0.24 + 0.71 * Math.sin(phase * Math.PI))
                wz = shoulderZ + 0.48
            } else if (carry) {
                wx = hipX - Math.max(ease + 0.112, 0.298 * body.hip + 0.147)
                wy = shoulder - arm + 0.052
                wz = 0.101 + 0.14 * step
            } else if (point) {
                wx = sx
                wy = shoulder + 0.025
                wz = sz + arm
            } else if (basket && hold) {
                wx = 0.58 + 0.24 * Math.max(0, body.hip - 1)
                wy = shoulder - arm + 0.08
                wz = 0.108
            } else if (sack && hold) {
                wx = pole ? 0.315 : shoulderX + 0.362 * cy + 0.275 * sy
                wy = shoulder + (pole ? 0.105 : 0.05) - 0.27 * sp
                wz = shoulderZ + 0.313 * cy - 0.335 * sy
            } else if (pack) {
                // The grip follows the shoulder strap through the forward lean.
                const across = 0.224 * side * (0.74 + 0.31 * span)
                const forward = 0.201 * cp - 0.239 * sp
                wx = shoulderX + across * cy + forward * sy + side * 0.032
                wy = shoulder - 0.239 * cp - 0.201 * sp
                wz = shoulderZ + forward * cy - across * sy
            } else if (sit) {
                wx = 0.215 * side
                wy = 0.62
                wz = 0.337
            } else if (grip) {
                wx = hx + side * 0.032
                wy = tool === 3 ? 1.15 : y + slide * vy
                wz = tool === 3 ? 0.59 : z + slide * vz
            } else {
                wx = hipX + side * (sack ? ease + 0.09 : ease)
                wy = shoulder - arm * Math.cos(a)
                wz = sz - arm * Math.sin(a) + 0.082
            }
            const dy = wy - shoulder,
                dz = wz - sz
            let ex = (sx + wx) * 0.5
            let ey = (shoulder + wy) * 0.5
            let ez = (sz + wz) * 0.5
            if (braceRail) {
                // Project an elbow direction onto the circle allowed by the two bones.
                // The close elbow points out, the far one comes forward under the beam.
                const dx = wx - sx
                const length2 = dx * dx + dy * dy + dz * dz
                const px = hold ? 0.24 : -1, py = hold ? -1 : -1.28, pz = hold ? 0.52 : 0.36
                const along = (px * dx + py * dy + pz * dz) / length2
                const x = px - along * dx, y = py - along * dy, z = pz - along * dz
                const r = Math.sqrt(Math.max(0, (0.355 * body.arm) ** 2 - length2 / 4)) / Math.hypot(x, y, z)
                ex += x * r
                ey += y * r
                ez += z * r
            } else {
                const reach = Math.hypot(dy, dz) || 1
                const bendArm =
                    Math.sqrt(Math.max(0.001, (0.355 * body.arm) ** 2 - (reach ** 2 + (wx - sx) ** 2) * 0.25)) / reach
                ex += side * (grip ? 0.164 : 0.026 + 0.047 * Math.abs(step))
                ey -= dz * bendArm
                ez += dy * bendArm
            }
            this.segment(3 + index, u, 1.427, 0, 0.343, sx, shoulder, sz, ex, ey, ez, body.thickness)
            this.segment(9 + index, u, 1.084, -0.038, 0.286, ex, ey, ez, wx, wy, wz, 0.32 + 0.68 * body.thickness)
            const hand = lamp ? (hold ? 0 : -1.45)
                : carry
                ? 0
                : point
                  ? -1.59
                  : (basket || pole) && hold
                    ? pole
                        ? 0.18
                        : 0
                    : grip
                      ? (tool === 3 ? Math.atan2(0.82, 0.58) : angle) + Math.PI * 0.5
                      : Math.atan2(ez - wz, ey - wy) + support * side * 0.18
            if (!braceRail) {
                this.segment(11 + index, u, 0.798, 0.095, 1, wx, wy, wz, wx, wy - Math.cos(hand), wz - Math.sin(hand))
            }
            this.blend(23 + index, 0, 1 + index, 0.54)
            this.blend(25 + index, 1 + index, 7 + index, 0.5)
            this.blend(27 + index, 0, 3 + index, 0.62)
            this.blend(29 + index, 3 + index, 9 + index, 0.5)
            // The basket handle stays upright, even when the free arm swings.
            if (carry) {
                this.ring(38, wx + 0.031, wy, wz)
            }
            if (basket && hold) {
                this.ring(31, wx - 0.032, wy, wz)
            }
        }
        if (tool === 3) {
            this.segment(13, 0.28, 0.79, 0.092, 1, 0.293, 1.15, 0.59, 0.293, 1.73, 1.41)
        } else {
            this.segment(13, 0.28, 0.79, 0.092, 1, hx, y, z, hx + bend, y + vy, z + vz)
        }
        const wind = 0.038 * Math.sin(time * 2.41) + 0.016 * Math.cos(time * 5.13)
        const drift = wind + 0.115 * turn
        const strideZ = strike ? 0.235 * brace : Math.abs(sweep) + 0.025 * rest
        const knee = (weight + strideZ) * 0.5 + 0.06 + 0.088 * Math.abs(step)
        const flare = Math.max(0.04 * trail + 0.52 * strideZ, 0.09 * trail)
        this.ring(
            16,
            hipX - sy * 0.137,
            lift + 0.3 * (torso - 1),
            weight + 0.31 * sp - 0.055 * trail - 0.047,
            1,
            -sy * 0.71,
            span,
        )
        this.ring(
            17,
            hipX + drift * 0.11 - sy * 0.064,
            lift,
            weight * 0.61 - 0.063 * trail - 0.053 + 0.047 * rest,
            1,
            -sy * 0.43,
        )
        this.ring(
            18,
            drift * 0.48,
            lift * 0.69,
            Math.min(0.39 * weight, -flare * 0.53) - 0.037 * trail - 0.049 + 0.097 * rest,
            1,
            -sy * 0.14,
        )
        this.ring(
            19,
            drift,
            lift * 0.29 + flare * 0.42,
            0.138 * rest - flare - 0.088 * trail + wind * 0.52,
            1,
            0.15 * turn,
        )
        const drape = 0.43 + 0.57 * body.hip
        this.ring(20, hipX, lift, weight, 0.61 + 0.4 * body.hip + 0.29 * strideZ, 0, body.hip)
        this.ring(
            21,
            hipX * 0.55 + drift * 0.16,
            lift * 0.59,
            knee - strideZ * 0.5 - 0.046 * rest,
            0.99 + 2.27 * strideZ,
            0,
            drape,
        )
        this.ring(
            22,
            hipX * 0.24 + drift * 0.24,
            0.29 * strideZ + 0.13 * lift,
            0.049 - 0.03 * trail + 0.017 * trail * Math.sin(time * 5.24 - 1.15),
            1 + 2.26 * strideZ,
            0.09 * turn - 0.32 * step,
            drape,
        )
        if (fall) {
            // Fold the trailing cape and the back of the skirt under the legs.
            for (let j = 16; j <= 22; j++) {
                const i = this.offset + 12 * j
                this.data[i + 10] = (this.data[i + 10] ?? 1) * brace + (1 - brace) * (j <= 19 ? 0.5 : 0.67)
                this.data[i + 11] = (this.data[i + 11] ?? 0) * brace
            }
        }
        if (sit) {
            this.ring(20, 0, -0.154, 0.245, 1.91, 0, 1.21)
            this.ring(21, 0, -0.066, 0.33, 1.45, 0, 1.044)
            this.ring(22, 0, 0, 0.423, 1.15)
        }
        return -row - 2
    }
}
