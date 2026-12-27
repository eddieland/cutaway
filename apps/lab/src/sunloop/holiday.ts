import { BoxGeometry } from 'three'

import { cream, ink, Paint } from './paint.ts'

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
    const start = p.positions.length
    p.rock(dry, 0.95, 0.505, 1.098, 0.066, 0.065, 0.006)
    p.rock(faint, 0.89, 0.46, 1.097, 0.089, 0.044, 0.005)
    p.rod(dry, 0.904, 0.506, 1.099, 0.845, 0.549, 1.1, 0.016)
    for (let i = 0; i < 4; i++) {
        const x = 0.907 + i * 0.03
        const y = 0.61 - 0.009 * (i - 1) ** 2
        p.rod(dry, x, 0.532, 1.101, x + (i - 1) * 0.013, y, 1.101, 0.011)
        p.rock(dry, x + (i - 1) * 0.013, y, 1.101, 0.014, 0.018, 0.005)
        p.tri(faint, x, 0.483, 1.1, x - 0.081, 0.412, 1.1, x - 0.043, 0.456, 1.1)
        p.tri(i % 2 === 0 ? faint : dry, x, 0.641, 1.095, x + 0.024, 0.641, 1.095, x + 0.19, 0.641, 1.058 - i * 0.021)
    }
    p.rock(faint, 1.17, 0.642, 1.054, 0.13, 0.003, 0.03)
    for (let j = start; j < p.positions.length; j += 3) {
        p.positions[j] = (p.positions[j] ?? 0) + cx - 0.95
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
