import { clamp } from './mesh.ts'

// A strike lasts a tick and a half. Values are hand height, reach, shaft angle from vertical,
// forward weight transfer, twist at the waist and torso pitch. Hold the two identical contact keys.
type Key = [number, number, number, number, number, number]
const times = [0, 0.21, 0.32, 0.46, 0.53, 0.64, 0.8, 1]
export const impact = 0.46
export const period = 0.9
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
export const bones = 32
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
    ) {
        const i = this.offset + bone * 12
        const d = this.data
        const u = (ax - bx) / len,
            v = (ay - by) / len,
            w = (az - bz) / len
        const r = Math.hypot(v, w) || 1
        const l = Math.hypot(u, r)
        d[i] = r / l
        d[i + 1] = u
        d[i + 2] = 0
        d[i + 4] = (-u * v) / (l * r)
        d[i + 5] = v
        d[i + 6] = -w / r
        d[i + 8] = (-u * w) / (l * r)
        d[i + 9] = w
        d[i + 10] = v / r
        d[i + 3] = ax - (x * r) / l - y * u
        d[i + 7] = ay + (x * u * v) / (l * r) - y * v + (z * w) / r
        d[i + 11] = az + (x * u * w) / (l * r) - y * w - (z * v) / r
    }
    // Horizontal rings below the belt. The upper cape follows chest twist. The lower
    // panels trail independently and stop at the swept volume of the knees and heels.
    ring(index: number, x: number, y: number, z: number, scale = 1, twist = 0) {
        const i = this.offset + index * 12
        const d = this.data
        d[i] = 1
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
        const tilt = amount * amount * 1.51
        const c = Math.cos(tilt),
            s = Math.sin(tilt)
        for (let j = this.offset; j < this.offset + stride; j += 12) {
            for (let i = j + 4; i < j + 8; i++) {
                const y = this.data[i] ?? 0,
                    z = this.data[i + 4] ?? 0
                this.data[i] = y * c + z * s
                this.data[i + 4] = z * c - y * s
            }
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
    ) {
        const row = this.count++
        this.offset = row * stride
        this.sample(tool, phase)
        const strike = tool > 0 && tool !== 3
        const sit = load === 4
        const pack = load === 2
        const pole = load === 5
        const sack = load === 1 || pole
        const basket = load === 3
        const shift = basket ? -0.087 : sack ? -0.033 : 0
        const weight = pack ? 0.077 : strike ? (this.key[3] ?? 0) : 0
        const pitch = pack ? 0.34 : sack ? 0.116 : sit ? 0.09 : strike ? (this.key[5] ?? 0) : 0.042 * Math.abs(step)
        const yaw = strike ? (this.key[4] ?? 0) : step * 0.21
        const cp = Math.cos(pitch),
            cy = Math.cos(yaw),
            sp = Math.sin(pitch),
            sy = Math.sin(yaw)
        const lift = sit ? -0.376 : strike ? -0.058 - 0.28 * Math.abs(weight) : -0.21 * step * step
        const d = this.data,
            i = this.offset
        d[i] = cy
        d[i + 1] = shift + sy * sp
        d[i + 2] = sy * cp
        d[i + 3] = -shift * 0.85 - sy * sp * 0.85
        d[i + 4] = 0
        d[i + 5] = cp
        d[i + 6] = -sp
        d[i + 7] = lift + 0.85 * (1 - cp)
        d[i + 8] = -sy
        d[i + 9] = cy * sp
        d[i + 10] = cy * cp
        d[i + 11] = weight - cy * sp * 0.85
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
            const ankleY = 0.106 + 0.118 * Math.max(0, -step * side)
            const ankleZ = sit ? 0.487 : strike ? 0.235 * side : -0.68 * step * side
            const kneeY = sit ? 0.48 : (ankleY + 0.85 + lift) * 0.5
            const kneeZ = sit ? 0.41 : (ankleZ + weight) * 0.5 + 0.06 + 0.088 * Math.abs(step)
            this.segment(1 + index, hip, 0.85, 0, 0.43, hip, 0.85 + lift, weight, hip, kneeY, kneeZ)
            this.segment(7 + index, hip, 0.42, 0, 0.31, hip, kneeY, kneeZ, hip, ankleY, ankleZ)
            this.segment(14 + index, hip, 0.112, 0, 1, hip, ankleY, ankleZ, hip, ankleY - 1, ankleZ)
            const u = side * 0.278
            const sx = 0.577 * shift + u * cy + 0.577 * sp * sy
            const shoulder = 0.85 + lift + 0.577 * cp
            const sz = weight - u * sy + 0.577 * sp * cy
            const grip = tool === 3 ? side === 1 : strike && (!sword || side === 1)
            const a = side === 1 ? left : right
            const slide = sword ? 0 : side * 0.091
            const hold = side === 1
            const wx =
                basket && hold
                    ? 0.602
                    : sack && hold
                      ? pole
                          ? 0.315
                          : 0.36
                      : pack
                        ? 0.248 * side
                        : sit
                          ? 0.215 * side
                          : grip
                            ? hx + side * 0.032
                            : sx + side * (sack ? 0.13 : 0.046)
            const wy =
                basket && hold
                    ? 0.89
                    : sack && hold
                      ? 1.49
                      : pack
                        ? 1.293
                        : sit
                          ? 0.62
                          : tool === 3 && grip
                            ? 1.15
                            : grip
                              ? y + slide * vy
                              : shoulder - 0.605 * Math.cos(a)
            const wz =
                basket && hold
                    ? 0.108
                    : sack && hold
                      ? 0.334
                      : pack
                        ? 0.427
                        : sit
                          ? 0.337
                          : tool === 3 && grip
                            ? 0.59
                            : grip
                              ? z + slide * vz
                              : sz - 0.605 * Math.sin(a) + 0.082
            const dy = wy - shoulder,
                dz = wz - sz
            const reach = Math.hypot(dy, dz) || 1
            const bendArm = Math.sqrt(Math.max(0.001, 0.327 ** 2 - (reach ** 2 + (wx - sx) ** 2) * 0.25)) / reach
            const ex = (sx + wx) * 0.5 + side * (grip ? 0.143 : 0.038)
            const ey = (shoulder + wy) * 0.5 - dz * bendArm
            const ez = (sz + wz) * 0.5 + dy * bendArm
            this.segment(3 + index, u, 1.427, 0, 0.343, sx, shoulder, sz, ex, ey, ez)
            this.segment(9 + index, u, 1.084, -0.038, 0.286, ex, ey, ez, wx, wy, wz)
            const hand =
                (basket || pole) && hold
                    ? pole
                        ? 0.18
                        : 0
                    : grip
                      ? (tool === 3 ? Math.atan2(0.82, 0.58) : angle) + Math.PI * 0.5
                      : Math.atan2(ez - wz, ey - wy)
            this.segment(11 + index, u, 0.798, 0.095, 1, wx, wy, wz, wx, wy - Math.cos(hand), wz - Math.sin(hand))
            this.blend(23 + index, 0, 1 + index, 0.54)
            this.blend(25 + index, 1 + index, 7 + index, 0.5)
            this.blend(27 + index, 0, 3 + index, 0.62)
            this.blend(29 + index, 3 + index, 9 + index, 0.5)
            // The basket handle stays upright, even when the free arm swings.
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
        const strideZ = strike ? 0.235 : Math.abs(0.68 * step)
        const knee = (weight + strideZ) * 0.5 + 0.06 + 0.088 * Math.abs(step)
        const flare = Math.max(0.04 * trail + 0.52 * strideZ, 0.09 * trail)
        this.ring(16, -sy * 0.137, lift, weight + 0.31 * sp - 0.055 * trail, 1, -sy * 0.71)
        this.ring(17, drift * 0.11 - sy * 0.064, lift, weight * 0.61 - 0.063 * trail, 1, -sy * 0.43)
        this.ring(18, drift * 0.48, lift * 0.69, Math.min(0.39 * weight, -flare * 0.53) - 0.037 * trail, 1, -sy * 0.14)
        this.ring(19, drift, lift * 0.29 + flare * 0.42, -flare - 0.088 * trail + wind * 0.52, 1, 0.15 * turn)
        this.ring(20, 0, lift, weight, 0.98 + 0.29 * strideZ)
        this.ring(21, drift * 0.16, lift * 0.53, knee - strideZ * 0.5, 1.02 + 2.02 * strideZ)
        this.ring(
            22,
            drift * 0.24,
            0.3 * strideZ,
            0.065 - 0.03 * trail + 0.017 * trail * Math.sin(time * 5.24 - 1.15),
            1 + 2.26 * strideZ,
            0.09 * turn - 0.32 * step,
        )
        if (sit) {
            this.ring(20, 0, -0.245, 0.197, 1.49)
            this.ring(21, 0, -0.067, 0.324, 1.36)
            this.ring(22, 0, 0, 0.423, 1.15)
        }
        return -row - 2
    }
}
