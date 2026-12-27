import { fabric } from './materials.ts'
import type { Mesh, Point } from './mesh.ts'
import { cut, white } from './tailoring.ts'

// Shallow planes under the brim. The middle of the lid, iris and brow all lie on
// the same sloping plane. Their part numbers let an instance emote without a new draw.
function eye(m: Mesh, s: number) {
    const p = (x: number, y: number, z = 0): Point => [s * x, y, 0.168 - 0.36 * (x - 0.022) + z]
    const ink = 0x2c1915
    m.dye = 0
    m.part = 24
    m.quad(p(0.015, 1.744), p(0.047, 1.765), p(0.11, 1.756), p(0.078, 1.719), ink, 0x512718, ink, 0x873f28)
    m.tri(p(0.015, 1.744), p(0.078, 1.719), p(0.033, 1.725), ink)

    m.quad(
        p(0.021, 1.742, 0.002),
        p(0.045, 1.754, 0.002),
        p(0.1, 1.749, 0.002),
        p(0.078, 1.723, 0.002),
        0xfad6a2,
        white,
        0xffedd2,
        0xffefce,
    )
    m.tri(p(0.021, 1.742, 0.002), p(0.078, 1.723, 0.002), p(0.034, 1.728, 0.002), 0xffedce)
    m.part = 25
    m.quad(
        p(0.037, 1.754, 0.004),
        p(0.074, 1.754, 0.004),
        p(0.071, 1.729, 0.004),
        p(0.044, 1.726, 0.004),
        0x1b1010,
        0x1d1312,
        0x693723,
        0x331d10,
    )
    m.tri(p(0.044, 1.75, 0.006), p(0.057, 1.75, 0.006), p(0.046, 1.739, 0.006), white)

    m.part = 23
    m.quad(p(0.015, 1.769, 0.003), p(0.07, 1.778, 0.004), p(0.105, 1.773, 0.004), p(0.061, 1.797, 0.003), ink)
    m.tri(p(0.015, 1.769, 0.003), p(0.061, 1.797, 0.003), p(0.014, 1.79, 0.004), ink)
    m.part = 26
    m.quad(
        [0, 1.662, 0.169],
        [s * 0.053, 1.661, 0.153],
        [s * 0.039, 1.654, 0.16],
        [0, 1.65, 0.171],
        0x512019,
        ink,
        0x5d241d,
        0x7c3224,
    )
    m.tri([0, 1.65, 0.171], [s * 0.039, 1.654, 0.16], [0, 1.64, 0.167], 0xb05b42)
    m.part = 27
    m.tri(p(0.043, 1.719, -0.002), p(0.102, 1.712, -0.001), p(0.082, 1.705, 0.001), 0x914529, 0x723423, 0xcb7654)
}

function locks(m: Mesh, style: number) {
    m.dye = 4
    m.part = 28
    cut(
        m,
        0xd5c9c3,
        8,
        [1.622, 0.111, 0.081, 0, -0.068],
        [1.795, 0.15, 0.123, 0, -0.051],
        [1.854, 0.114, 0.126, 0, -0.031],
    )
    if (style === 0 || style === 5) {
        cut(
            m,
            white,
            8,
            [1.803, 0.161, 0.17, 0, -0.01],
            [1.911, 0.149, 0.154, -0.014, -0.019],
            [1.965, 0.061, 0.081, -0.024, -0.02],
        )
    }
    // Overlapping ridges, with the points of adjacent locks at different heights.
    const n = 8
    for (let j = 0; j <= n; j++) {
        const a = (j / n - 0.5) * 3.46
        const x = Math.sin(a),
            z = -Math.cos(a)
        const length = 0.08 + 0.05 * Math.cos(7 * a)
        m.tube(
            [x * 0.113, style === 0 || style === 5 ? 1.887 : 1.801, z * 0.125 - 0.026],
            [x * 0.143 - 0.023, 1.7 - length, z * 0.168 - 0.032],
            0.065,
            0,
            j % 2 ? white : 0xd3c6b4,
            4,
        )
    }
    for (const s of [-1, 1]) {
        m.tube([s * 0.116, 1.792, 0.063], [s * 0.123, 1.652, 0.07], 0.042, 0, white, 4)
        if (style === 0 || style === 5) {
            for (let j = 0; j < 3; j++) {
                m.tube(
                    [s * (0.044 + j * 0.034), 1.91 - j * 0.014, 0.086 - j * 0.018],
                    [s * (0.08 + j * 0.03) - 0.045, 1.809 - j * 0.022, 0.172 - j * 0.041],
                    0.072,
                    0,
                    j % 2 ? 0xddc5b9 : white,
                    5,
                )
            }
        }
    }
    if (style === 0 || style === 5) {
        m.tube([-0.019, 1.929, 0.041], [0.133, 2.004, -0.044], 0.092, 0, white, 5)
    }
    m.part = 6
    for (const s of [-1, 1]) {
        m.tube([s * 0.112, 1.695, 0.067], [s * 0.056, 1.558, 0.128], 0.043, 0.031, white, 4)
        m.tube([s * 0.009, 1.685, 0.174], [s * 0.088, 1.658, 0.152], 0.02, 0.009, 0xffecdf, 4)
        m.tube([s * 0.073, 1.598, 0.113], [s * 0.043, 1.482, 0.161], 0.065, 0, 0xd5c9c6, 5)
    }
    m.tube([0, 1.606, 0.107], [-0.009, 1.445, 0.181], 0.087, 0, white, 6)
}
export function portrait(m: Mesh, style: number) {
    m.surface = fabric.plain
    m.dye = 3
    m.bone = 35
    cut(m, white, 7, [1.46, 0.092, 0.084, 0, 0], [1.656, 0.078, 0.088, 0, 0.022])
    m.bone = 32
    m.part = 29
    // Chin, jaw, high cheek, socket, temple.
    cut(
        m,
        white,
        10,
        [1.59, 0.069, 0.079, 0, 0.052],
        [1.646, 0.116, 0.135, 0, 0.023],
        [1.709, 0.147, 0.154, 0, 0.01],
        [1.755, 0.146, 0.145, 0, 0.009],
        [1.84, 0.141, 0.14, 0, 0],
        [1.892, 0.096, 0.097, 0, 0],
    )
    for (const s of [-1, 1]) {
        m.part = 29
        m.dye = 3
        m.tube([s * 0.113, 1.709, 0.006], [s * 0.164, 1.741, -0.016], 0.04, 0.025, 0xffdfce, 5)
        m.tri([s * 0.134, 1.697, 0.036], [s * 0.171, 1.747, 0.003], [s * 0.15, 1.734, 0.031], 0xbc6b53)
        m.tri([0, 1.775, 0.153], [s * 0.03, 1.691, 0.161], [0, 1.695, 0.207], white, 0xdaa58e, white)
        m.tri([0, 1.695, 0.207], [s * 0.03, 1.691, 0.161], [0, 1.681, 0.163], 0xad7561, 0x965744, 0x884d44)
        m.tri([s * 0.034, 1.709, 0.16], [s * 0.107, 1.725, 0.12], [s * 0.1, 1.675, 0.118], 0xffe8cc, white, 0xc88a74)
        eye(m, s)
    }
    locks(m, style)
    m.dye = 0
    m.part = 0
}
