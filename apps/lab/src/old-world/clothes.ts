import { fabric } from './materials.ts'
import { TAU, shade } from './mesh.ts'
import type { Mesh, Point } from './mesh.ts'
import { cut, white } from './tailoring.ts'

// All rows of a pleat have the same angular phase. Ease the extra fabric out of
// the side seams below the hip and make the lining turn back under the last row.
export function skirt(m: Mesh, apron = false) {
    m.part = 21
    m.surface = fabric.cloth
    const n = 24
    const rows = [
        [0.966, 0.183, 0.154, 0],
        [0.777, 0.262, 0.228, 0.011],
        [0.557, 0.336, 0.278, 0.024],
        [0.253, 0.401, 0.327, 0.045],
        [0.204, 0.409, 0.332, 0.05],
        [0.204, 0.392, 0.31, 0.05],
    ] as const
    const hem = (j: number, i: number): Point => {
        const [h, w, d, q] = rows[j] ?? rows[0]
        const a = ((i % n) * TAU) / n
        const pleat = (i % 2 ? -0.67 : 0.34) * q
        return [
            (w + pleat) * Math.sin(a),
            j >= 4 ? h : h + q * (0.23 * Math.cos(3 * a) + 0.12 * Math.sin(5 * a)),
            (d + pleat) * Math.cos(a),
        ]
    }
    for (let i = 0; i < n; i++) {
        for (let j = 0; j < rows.length - 1; j++) {
            const panel = apron && Math.min(i, n - 1 - i) < n / 6
            m.dye = panel ? 0 : 1
            const tone = panel ? 0xffefc7 : j === 3 ? 0xc7c9c8 : white
            const fold = (i % 2 ? 0.74 : 1) * (0.8 + 0.17 * Math.cos((TAU * i) / n + 0.7))
            const top = shade(tone, fold * (j === 0 ? 0.65 : 1))
            const bottom = shade(tone, fold * (j === 4 ? 0.44 : 1))
            m.quad(hem(j, i), hem(j, i + 1), hem(j + 1, i + 1), hem(j + 1, i), top, top, bottom, bottom)
        }
    }
    m.part = 0
}

export function collar(m: Mesh, style: number) {
    const coat = style === 0,
        armor = style === 2 || style === 3
    m.surface = fabric.cloth
    m.dye = 0
    const trim = coat ? 0xffb433 : armor ? 0x9f291a : 0xf1dfb1
    cut(m, trim, 8, [1.435, 0.208, 0.196, 0, 0.014], [1.512, 0.163, 0.155, 0, 0], [1.574, 0.13, 0.131, 0, 0])
    for (const s of [-1, 1]) {
        m.quad(
            [0, 1.468, 0.196],
            [s * 0.154, 1.523, 0.103],
            [s * 0.126, 1.441, 0.177],
            [s * 0.043, 1.349, 0.204],
            trim,
            shade(trim, 1.12),
            trim,
            shade(trim, 0.69),
        )
        m.tri([0, 1.47, 0.196], [s * 0.043, 1.349, 0.204], [0, 1.27, 0.187], 0x523529, 0x2a1812, 0x9e622f)
        m.dye = 1
        m.tri([s * 0.211, 1.47, 0.092], [s * 0.043, 1.346, 0.204], [s * 0.154, 1.258, 0.092], white, 0x898681, 0xb5aea7)
        m.dye = 0

        m.quad([s * 0.009, 1.3, 0.183], [s * 0.018, 1.3, 0.183], [s * 0.014, 1, 0.123], [s * 0.006, 1, 0.123], 0x673c22)
        for (let j = 0; j < 2; j++) {
            const y = 1.427 - 0.039 * j
            const z = 0.206 - j * 0.004
            m.tube([s * 0.038, y, z], [-s * 0.033, y - 0.033, z - 0.002], 0.005, 0.006, 0xe7ba75, 3)
        }
    }
    if (coat) {
        // The player's ocher scarf is visible from behind even when the weapon is down.
        m.quad([-0.128, 1.525, -0.13], [0.123, 1.525, -0.13], [0.046, 1.37, -0.185], [-0.05, 1.324, -0.19], trim)
        m.quad(
            [-0.093, 1.417, -0.181],
            [0.023, 1.425, -0.184],
            [-0.104, 1.094, -0.21],
            [-0.132, 1.178, -0.218],
            trim,
            0xc3681b,
            0xffc335,
            0xf8a524,
        )
    }
    m.surface = fabric.metal
    m.tube([0.116, 1.45, 0.168], [0.116, 1.45, 0.196], 0.047, 0.034, 0xffcf61, 6)
    m.tube([0.116, 1.45, 0.196], [0.116, 1.45, 0.203], 0.024, 0.018, 0x523017, 5)
}

// The tool runs along local Z through the hollow of the fist. The curled ends and
// opposing thumb overlap the palm on the outside of that cylinder.
export function hand(m: Mesh, s: number) {
    const x = 0.278 * s
    m.dye = 3
    m.surface = fabric.plain
    cut(
        m,
        white,
        6,
        [0.727, 0.041, 0.063, x, 0.092],
        [0.775, 0.057, 0.079, x + 0.013 * s, 0.091],
        [0.828, 0.051, 0.073, x + 0.016 * s, 0.092],
        [0.858, 0.035, 0.055, x + 0.008 * s, 0.083],
    )
    for (let j = 0; j < 2; j++) {
        const z = 0.061 + j * 0.056
        m.tube([x + 0.018 * s, 0.761, z], [x - 0.052 * s, 0.741, z], 0.035, 0.032, 0xffebd9, 5)
        m.tube([x - 0.05 * s, 0.742, z], [x - 0.076 * s, 0.795, z], 0.032, 0.026, 0xf0cbb8, 5)
    }
    m.tube([x, 0.837, 0.132], [x - 0.061 * s, 0.831, 0.14], 0.036, 0.028, white, 5)
    m.tube([x - 0.059 * s, 0.831, 0.14], [x - 0.077 * s, 0.805, 0.121], 0.028, 0.02, 0xffe6d6, 4)
}
