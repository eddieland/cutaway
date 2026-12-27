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
        [0.777, 0.237, 0.21, 0.009],
        [0.557, 0.272, 0.257, 0.017],
        [0.253, 0.295, 0.287, 0.027],
        [0.204, 0.302, 0.292, 0.03],
        [0.204, 0.287, 0.271, 0.03],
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
            m.surface = panel ? fabric.linen : fabric.cloth
            m.dye = panel ? 8 : 1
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
    const coat = style === 0
    const armor = style === 2 || style === 3
    m.surface = fabric.linen
    m.dye = coat ? 7 : 0
    const trim = coat ? 0xffb433 : armor ? 0x9f291a : 0xf1dfb1
    cut(m, trim, 8, [1.435, 0.208, 0.196, 0, 0.014], [1.512, 0.163, 0.155, 0, 0], [1.574, 0.13, 0.131, 0, 0])
    for (const s of [-1, 1]) {
        m.dye = coat ? 7 : 0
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

        m.dye = 0

        m.quad([s * 0.009, 1.3, 0.183], [s * 0.018, 1.3, 0.183], [s * 0.014, 1, 0.123], [s * 0.006, 1, 0.123], 0x673c22)
        const stitches = style === 5 ? 0 : 2
        for (let j = 0; j < stitches; j++) {
            const y = 1.427 - 0.039 * j
            const z = 0.206 - j * 0.004
            m.tube([s * 0.038, y, z], [-s * 0.033, y - 0.033, z - 0.002], 0.005, 0.006, 0xe7ba75, 3)
        }
    }
    if (coat) {
        m.dye = 7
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
    m.dye = 0
    m.surface = fabric.brass
    m.tube([0.116, 1.45, 0.168], [0.116, 1.45, 0.196], 0.047, 0.034, 0xffcf61, 6)
    m.tube([0.116, 1.45, 0.196], [0.116, 1.45, 0.203], 0.024, 0.018, 0x523017, 5)
}

// The tool runs along local Z through the hollow of the fist. The curled ends and
// opposing thumb overlap the palm on the outside of that cylinder.
export function hand(m: Mesh, s: number) {
    const x = 0.278 * s
    const arm = m.part
    cut(
        m,
        white,
        6,
        [0.747, 0.033, 0.054, x + 0.022 * s, 0.092],
        [0.778, 0.042, 0.065, x + 0.021 * s, 0.092],
        [0.823, 0.04, 0.059, x + 0.017 * s, 0.092],
        [0.852, 0.033, 0.05, x + 0.007 * s, 0.089],
    )
    for (let j = 0; j < 2; j++) {
        const z = 0.072 + j * 0.047
        const width = j ? 0.024 : 0.037
        m.part = 31 + j * 2
        m.tube([x + 0.026 * s, 0.766, z], [x + 0.026 * s, 0.698, z], width, width * 0.89, 0xffebd9, 5)
        m.part++
        m.tube([x + 0.026 * s, 0.704, z], [x + 0.025 * s, 0.653, z], width * 0.9, width * 0.68, 0xf3d9c5, 5)
    }
    m.part = 35
    m.tube([x, 0.824, 0.13], [x - 0.046 * s, 0.828, 0.149], 0.032, 0.024, white, 5)
    m.tube([x - 0.046 * s, 0.828, 0.149], [x - 0.067 * s, 0.799, 0.131], 0.025, 0.019, 0xffe6d6, 4)
    m.part = arm
}

export const outfits = ['Coat', 'Robe', 'Mail', 'Guard', 'Dairy', 'Forge', 'Ferry'] as const
export function workwear(m: Mesh, style: number) {
    m.dye = 0
    m.surface = fabric.linen
    if (style === 4) {
        // A linen coif and the broad apron leave the dark sides of the skirt showing.
        cut(
            m,
            0xffedc7,
            8,
            [1.811, 0.176, 0.193, 0, -0.017],
            [1.945, 0.15, 0.162, 0, -0.04],
            [1.988, 0.083, 0.092, 0, -0.04],
        )
        for (const s of [-1, 1]) {
            // Fold the linen over the hair, with the selvedge tucked behind the ear.
            const a: Point = [s * 0.177, 1.847, 0.037]
            const b: Point = [s * 0.153, 1.852, -0.159]
            const c: Point = [s * 0.202, 1.676, -0.147]
            const d: Point = [s * 0.198, 1.692, 0.009]
            m.quad(a, b, c, d, 0xffecc9, 0xe6c695, 0xb4946e, 0xe9d8bb)
            m.quad(d, c, [s * 0.177, 1.629, -0.132], [s * 0.184, 1.655, -0.009], 0xd7be9a, 0xb39169, 0xdcc19a, 0xffe7be)
        }
        m.surface = fabric.metal
        // A lidded milk can suspended from a wire bail. Origin at the grip.
        m.bone = 38
        cut(
            m,
            0xafc4c4,
            8,
            [-0.513, 0.103, 0.103, 0, 0],
            [-0.252, 0.109, 0.109, 0, 0],
            [-0.181, 0.067, 0.067, 0, 0],
            [-0.14, 0.067, 0.067, 0, 0],
        )
        cut(m, 0x647378, 8, [-0.514, 0.108, 0.108, 0, 0], [-0.487, 0.111, 0.111, 0, 0])
        cut(m, 0xffdda3, 8, [-0.153, 0.081, 0.081, 0, 0], [-0.126, 0.078, 0.078, 0, 0])
        m.tube([0, 0, -0.084], [0, 0, 0.084], 0.024, 0.024, 0x63381e, 5)
        for (const s of [-1, 1]) {
            m.tube([0, 0, s * 0.079], [0, -0.076, s * 0.139], 0.014, 0.014, 0x829091, 4)
            m.tube([0, -0.076, s * 0.139], [0, -0.26, s * 0.102], 0.014, 0.014, 0x829091, 4)
        }
        m.bone = 0
    }
    if (style === 5) {
        m.surface = fabric.leather
        const bib = 0x45291e
        m.quad(
            [-0.134, 1.409, 0.212],
            [0.134, 1.409, 0.212],
            [0.144, 1.009, 0.151],
            [-0.144, 1.009, 0.151],
            0x69412e,
            bib,
            bib,
            bib,
        )
        m.quad(
            [-0.153, 0.944, 0.185],
            [0.153, 0.944, 0.185],
            [0.227, 0.617, 0.257],
            [-0.227, 0.617, 0.257],
            bib,
            bib,
            0x492f25,
            0x684233,
        )
        for (const s of [-1, 1]) {
            m.tube([s * 0.109, 1.351, 0.214], [s * 0.153, 1.543, 0.045], 0.024, 0.026, bib, 4)
            m.tube([s * 0.153, 1.543, 0.045], [s * 0.14, 1.306, -0.161], 0.026, 0.027, bib, 4)
            m.tube([s * 0.102, 1.372, 0.201], [s * 0.102, 1.372, 0.228], 0.017, 0.017, 0xffca69, 5)
        }
    }
    if (style === 6) {
        // The outer turn and two hanging ends read as a coil from across the quay.
        for (const r of [0.103, 0.142]) {
            for (let i = 0; i < 10; i++) {
                m.tube(loop((i * TAU) / 10, r), loop(((i + 1) * TAU) / 10, r), 0.021, 0.021, 0xe2aa5e, 4)
            }
        }
        m.tube([-0.21, 1.36, 0.192], [-0.179, 1.411, 0.187], 0.035, 0.023, 0xf7d385, 4)
        m.tube([-0.195, 1.135, 0.202], [-0.21, 0.851, 0.245], 0.016, 0.013, 0xd9a463, 4)
        m.tube([-0.156, 1.125, 0.202], [-0.126, 0.929, 0.232], 0.016, 0.013, 0xe6bc74, 4)
        for (const y of [1.037, 1.118, 1.199]) {
            const w = 0.167 + (y - 1) * 0.28
            cut(
                m,
                0x365574,
                6,
                [y, w, 0.152 + 0.16 * (y - 1), 0, 0.011],
                [y + 0.031, w + 0.008, 0.159 + 0.16 * (y - 1), 0, 0.011],
            )
        }
        cut(m, 0x365574, 8, [1.316, 0.253, 0.202, 0, 0.015], [1.476, 0.269, 0.195, 0, 0], [1.529, 0.142, 0.147, 0, 0])
        cut(
            m,
            0x365574,
            8,
            [1.847, 0.197, 0.203, 0, 0],
            [1.94, 0.18, 0.173, 0.016, -0.032],
            [1.971, 0.094, 0.132, 0.027, -0.05],
        )
        cut(m, 0xeee3b8, 8, [1.836, 0.18, 0.193, 0, 0], [1.867, 0.189, 0.195, 0, 0])
    }
}

const loop = (a: number, r: number): Point => [-0.184 + r * Math.sin(a), 1.224 + r * Math.cos(a), 0.188]
