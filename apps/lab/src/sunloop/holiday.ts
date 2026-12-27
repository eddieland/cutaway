import { BoxGeometry } from 'three'

import { cream, ink, Paint, hash } from './paint.ts'

const lemon = 0xf6b33d
export const marine = 0x348eb8
const cork = 0xc08148
const hemp = 0xb58b57

function towel(p: Paint, x: number, z: number, color: number, angle: number) {
    const dx = Math.sin(angle)
    const dz = Math.cos(angle)
    p.shape(new BoxGeometry(0.65, 0.021, 1.44).rotateY(angle), color, x, 0.682, z)
    for (let i = -3; i <= 3; i++) {
        if (i !== 0) {
            const d = i * 0.204
            p.shape(new BoxGeometry(0.65, 0.004, 0.069).rotateY(angle), cream, x + dx * d, 0.694, z + dz * d)
        }
    }
    for (let i = -6; i <= 6; i++) {
        const u = i * 0.048
        const end = 0.76 + (i % 3) * 0.008
        p.tri(
            cream,
            x + u * dz - dx * 0.7,
            0.686,
            z - u * dx - dz * 0.7,
            x + u * dz - dx * end,
            0.686,
            z - u * dx - dz * end,
            x + (u + 0.03) * dz - dx * 0.7,
            0.686,
            z - u * dx - dz * 0.7,
        )
    }
}
function sandal(p: Paint, x: number, z: number, c: number, a: number) {
    const dx = Math.sin(a)
    const dz = Math.cos(a)
    p.shape(new BoxGeometry(0.116, 0.022, 0.281).rotateY(a), cork, x, 0.679, z)
    for (const side of [-1, 1]) {
        const d = 0.132 * side
        p.rock(cork, x + d * dx, 0.681, z + d * dz, 0.064, 0.014, 0.064)
        p.rod(
            c,
            x + 0.082 * dx,
            0.733,
            z + 0.082 * dz,
            x + 0.052 * dz * side - 0.046 * dx,
            0.694,
            z - 0.052 * dx * side - 0.046 * dz,
            0.021,
        )
    }
}
export function forTwo(p: Paint) {
    towel(p, -0.81, 2.52, lemon, 0.047)
    towel(p, 0.76, 2.27, marine, 0.25)
    sandal(p, -0.92, 1.46, lemon, 0)
    sandal(p, -0.71, 1.49, lemon, -0.07)
    sandal(p, 0.53, 1.29, marine, 0.95)
    sandal(p, 1.334, 1.67, marine, -1.06)
}

// A pair of pale bands identifies both blades. Only one is still in its rowlock.
export function blade(p: Paint, x: number, y: number, z: number) {
    p.box(cork, x, y, z, 0.57, 0.053, 0.226)
    p.box(cream, x - 0.114, y, z, 0.097, 0.055, 0.229)
    p.box(marine, x - 0.122, y, z, 0.044, 0.058, 0.23)
    p.box(cream, x - 0.209, y, z, 0.028, 0.057, 0.228)
}
export function gunwale(p: Paint) {
    p.box(cream, 0, 0.522, 1.018, 3.86, 0.232, 0.153)
    p.box(cream, 0, 0.522, -1.018, 3.86, 0.232, 0.153)
    for (const sign of [-1, 1]) {
        p.rod(ink, -0.51, 0.57, sign * 1.02, -0.51, 0.72, sign * 1.02, 0.036)
        p.rod(ink, -0.53, 0.72, sign * 1.02, -0.53, 0.82, sign * 1.12, 0.025)
        p.rod(ink, -0.53, 0.72, sign * 1.02, -0.53, 0.82, sign * 0.92, 0.025)
    }
    blade(p, -1.47, 0.776, -1.02)
    p.rod(cork, -1.23, 0.78, -1.02, 1.36, 0.78, -1.02, 0.035)
    // A short frayed join catches a piece of the yellow cloth.
    p.rod(hemp, -1.89, 0.63, 1, 0.24, 0.65, 1, 0.023)
    p.rod(hemp, 0.24, 0.65, 1, 1.79, 0.66, 1, 0.022)
    for (let i = 0; i < 5; i++) {
        p.rock(i % 2 === 0 ? hemp : cork, 0.2 + i * 0.033, 0.664, 1 + Math.sin(i) * 0.022, 0.059, 0.048, 0.056)
    }
    for (const side of [-1, 1]) {
        p.rod(hemp, 0.29, 0.668, 1, 0.29 + side * 0.18, 0.69, 1 + side * 0.098, 0.016)
        for (let j = 0; j < 4; j++) {
            p.rod(
                hemp,
                0.29 + side * 0.18,
                0.69,
                1 + side * 0.098,
                0.29 + side * 0.25,
                0.67 + j * 0.017,
                1 + side * (0.09 + j * 0.013),
                0.005,
            )
        }
    }
    p.tri(lemon, 0.1, 0.69, 0.99, 0.21, 0.69, 1.05, 0.045, 0.702, 1.16)
    p.tri(lemon, 0.04, 0.704, 1.16, 0.18, 0.685, 1.08, 0.084, 0.5, 1.123)
    // Old print outside the coaming, with the palm skidding over the edge.
    print(p, 0.95, 0x835840, 0xb49069)
}

// One impression in metres. The heel slips diagonally before the fingertips lose contact.
function print(p: Paint, cx: number, dry: number, faint: number) {
    // Very thin dabs lie in the plane of the painted rail. The lighter
    // heel and broken edges catch where an open hand slips sideways.
    const dab = (u: number, y: number, w: number, h: number, r: number, c: number, offset: number) => {
        const z = 1.0966 + offset
        for (let j = 0; j < 17; j++) {
            const a = (j * 2 * Math.PI) / 17
            const b = ((j + 1) * 2 * Math.PI) / 17
            const x = cx + u
            const ax = w * Math.cos(a)
            const ay = h * Math.sin(a)
            const bx = w * Math.cos(b)
            const by = h * Math.sin(b)
            const sn = Math.sin(r)
            const cs = Math.cos(r)
            p.tri(
                c,
                x,
                y,
                z,
                x + ax * cs - ay * sn,
                y + ax * sn + ay * cs,
                z,
                x + bx * cs - by * sn,
                y + bx * sn + by * cs,
                z,
            )
        }
    }
    dab(-0.046, 0.471, 0.071, 0.032, 0.41, faint, 0)
    dab(-0.014, 0.486, 0.048, 0.031, 0.18, dry, 0.0003)
    dab(0.002, 0.518, 0.055, 0.031, 0.087, dry, 0.0005)
    dab(-0.063, 0.521, 0.038, 0.012, -0.59, dry, 0.0004)
    dab(-0.094, 0.542, 0.016, 0.011, -0.64, dry, 0.0002)
    for (let i = 0; i < 4; i++) {
        const x = (i - 1.5) * 0.029
        const y = 0.609 - 0.011 * (i - 1) ** 2
        const a = 0.17 - 0.159 * i
        dab(x, 0.547 + (y - 0.55) * 0.28, 0.01, (y - 0.523) * 0.363, a, dry, 0.0008)
        dab(x - 0.054 * a, y, 0.011, 0.014, a, dry, 0.0009)
        for (let j = 0; j < 12; j++) {
            const u = x - 0.008 * j
            const v = 0.483 - 0.0054 * j + hash(i * 13 + j) * 0.014
            dab(u, v, 0.011, 0.0031, 0.62, j % 3 ? faint : dry, 0.0002 + j * 0.000085)
        }
        p.tri(
            i % 2 ? faint : dry,
            cx + x,
            0.639 + i * 0.0003,
            1.095,
            cx + x + 0.017,
            0.639 + i * 0.0003,
            1.095,
            cx + 0.27,
            0.639 + i * 0.0003,
            1.058 - i * 0.021,
        )
    }
}
export function impression() {
    const p = new Paint()
    print(p, 0, 0x9b3a24, 0xb1603e)
    for (let i = 0; i < p.positions.length; i += 3) {
        p.positions[i + 1] = (p.positions[i + 1] ?? 0) - 0.505
        p.positions[i + 2] = (p.positions[i + 2] ?? 0) - 1.095
    }
    return p.geometry()
}
