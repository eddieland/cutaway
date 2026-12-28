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

// One impression in metres. Both hands slip the same way, but different
// ridges of wet paint break through the old and fresh transfers.
function print(p: Paint, cx: number, dry: number, faint: number) {
    let pass = 0
    const wipe = (x: number, y: number, dx: number, dy: number, width: number, bend: number, pressure = 1) => {
        const count = Math.ceil(width * 430)
        const z = 1.096 + ++pass * 0.000094
        const len = Math.hypot(dx, dy)
        for (let i = 0; i < count; i++) {
            const seed = dry * 0.017 + pass * 712 + i * 83
            const u = (i + 0.5) / count - 0.5
            const strength = hash(seed)
            const reach = (0.62 + 0.48 * strength) * (1 - u * u * 1.15)
            const start = 0.113 * hash(seed + 3) + u * u * 0.97
            const center = u * width
            const half = ((0.42 + 0.23 * hash(seed + 4)) * width) / count
            const tip = hash(seed + 7) * 0.113
            for (let j = 0; j < 11; j++) {
                const a = start + (reach * j) / 11
                const b = start + (reach * (j + 1)) / 11
                const weight = strength * 0.31 + pressure * 0.82 - a * 0.29 - u * u * 0.79
                if (weight < 0.29 * hash(seed + j + 13)) {
                    continue
                }
                const pigment = weight > 0.28 + 0.34 * hash(seed + j + 23) ? dry : faint
                const first = p.positions.length / 3
                for (const t of [a, b]) {
                    const f = center * (0.67 + 0.38 * Math.sin(3 * t)) + bend * t * (1 - t) * 4
                    const w = half * (1 - t * t * 0.71) * (t < 0.065 ? 0.48 : 1)
                    for (const side of [-1, 1]) {
                        const d = f + w * side
                        p.vertex(
                            cx + x + dx * t - (dy * d) / len,
                            y + dy * t + (dx * d) / len,
                            z + 0.0005 * tip,
                            pigment,
                        )
                    }
                }
                p.indices.push(first, first + 2, first + 1, first + 1, first + 2, first + 3)
            }
        }
    }
    // Heel drag, two palm pads and the broken outside edge of the thumb.
    wipe(-0.005, 0.507, -0.104, -0.086, 0.064, -0.008, 0.61)
    wipe(0.04, 0.494, -0.11, -0.081, 0.022, -0.006, 0.48)
    wipe(-0.017, 0.537, -0.029, -0.079, 0.049, 0.004)
    wipe(0.023, 0.537, -0.034, -0.075, 0.038, 0.014)
    wipe(0.043, 0.515, -0.089, -0.002, 0.031, 0.011, 0.89)
    wipe(-0.102, 0.553, 0.035, -0.037, 0.019, 0.002, 0.87)
    wipe(-0.065, 0.516, 0.023, -0.035, 0.022, 0.002)
    // Three fingers leave tapering streaks. The little finger never lands.
    wipe(-0.05, 0.609, 0.007, -0.061, 0.014, 0.003, 0.77)
    wipe(-0.044, 0.563, 0.008, -0.036, 0.016, 0.001, 0.84)
    wipe(-0.009, 0.622, -0.014, -0.083, 0.017, 0.005)
    wipe(-0.014, 0.554, -0.005, -0.024, 0.015, 0, 0.68)
    wipe(0.036, 0.599, -0.019, -0.046, 0.012, -0.001, 0.54)
    wipe(0.021, 0.561, -0.013, -0.035, 0.014, -0.002, 0.74)
    for (let i = 0; i < 17; i++) {
        const x = cx + hash(i + 53) * 0.12 - 0.061
        const y = 0.639 + i * 0.00006
        p.tri(
            i % 3 ? faint : dry,
            x,
            y,
            1.094,
            x + 0.003 + 0.011 * hash(i),
            y,
            1.094,
            x + 0.09 + hash(i + 7) * 0.18,
            y,
            1.069 - hash(i + 2) * 0.072,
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
