import { skirt, collar, hand, workwear } from './clothes.ts'
import { fabric } from './materials.ts'
import { Mesh, gold, iron, shade, timber } from './mesh.ts'
import type { Point } from './mesh.ts'
import { portrait } from './portrait.ts'
import type { Batch } from './renderer.ts'
import { cut, white } from './tailoring.ts'
function face(m: Mesh, style: number) {
    portrait(m, style)
    if (style === 1) {
        m.surface = fabric.cloth
        m.dye = 1
        m.part = 22
        cut(
            m,
            white,
            7,
            [1.828, 0.291, 0.263, 0, 0],
            [1.85, 0.291, 0.263, 0, 0],
            [1.864, 0.17, 0.176, 0, 0],
            [2.185, 0.093, 0.104, -0.043, -0.046],
            [2.289, 0, 0, -0.15, -0.167],
        )
        m.part = 0
        m.dye = 0
        m.surface = fabric.metal
        cut(m, 0xd8a659, 7, [1.863, 0.183, 0.194, 0, 0], [1.907, 0.164, 0.18, -0.01, -0.005])
    } else if (style === 2 || style === 3) {
        m.surface = fabric.metal
        m.dye = 0
        m.part = 22
        cut(
            m,
            0xabb6bc,
            7,
            [1.771, 0.155, 0.176, 0, 0],
            [1.909, 0.16, 0.17, 0, 0],
            [1.994, 0.052, 0.065, 0, 0],
            [2.005, 0, 0, 0, 0],
        )
        m.part = 0
        cut(m, gold, 7, [1.788, 0.173, 0.186, 0, 0], [1.825, 0.171, 0.183, 0, 0])
        for (const s of [-1, 1]) {
            m.tri(
                [s * 0.154, 1.807, 0.054],
                [s * 0.095, 1.817, 0.15],
                [s * 0.114, 1.597, 0.072],
                0xbac2cd,
                0x828b95,
                iron,
            )
        }
        if (style === 3) {
            m.tube([0, 1.94, 0], [0, 2.18, -0.065], 0.045, 0.068, 0xe4250e, 5)
            m.tube([0, 2.18, -0.065], [0, 2.028, -0.287], 0.073, 0.012, 0xbf1808, 5)
        }
    }
}
// Creases run down the full panel. The hem and device share its joints.
function mantle(m: Mesh, hero: boolean) {
    m.part = 5
    m.dye = 0
    m.surface = fabric.cloth
    const heights = [1.52, 1.31, 1.15, 0.99, 0.706, 0.408, 0.372]
    const widths = [0.149, 0.186, 0.193, 0.198, 0.237, 0.292, 0.295]
    const back = [-0.142, -0.251, -0.261, -0.269, -0.295, -0.367, -0.372]
    const point = (i: number, j: number): Point => [
        ((widths[j] ?? 0) * i) / 3,
        heights[j] ?? 0,
        (back[j] ?? 0) + Math.abs(i) * 0.005 + (i % 2 === 0 ? 0 : -0.018),
    ]
    for (let i = -3; i < 3; i++) {
        for (let j = 0; j < 6; j++) {
            const c = hero ? 0xe52c10 : 0x9c1a11
            const tone = j === 5 ? gold : shade(c, (0.96 - j * 0.076) * (i % 2 === 0 ? 0.95 : 0.77))
            const a = point(i, j),
                b = point(i + 1, j),
                d = point(i, j + 1),
                e = point(i + 1, j + 1)
            if (hero && Math.abs(i + 0.5) < 1 && (j === 1 || j === 2)) {
                if ((i === -1) === (j === 1)) {
                    m.tri(a, b, d, j === 1 ? tone : gold)
                    m.tri(b, e, d, j === 1 ? gold : tone)
                } else {
                    m.tri(a, b, e, j === 1 ? tone : gold)
                    m.tri(a, e, d, j === 1 ? gold : tone)
                }
            } else {
                m.quad(a, b, e, d, tone)
            }
        }
    }
}
// bind rings on both sides of a hinge use the same preblended joint.
function garmentJoints(m: Mesh) {
    const v = m.vertices
    for (let i = 0; i < v.length; i += 9) {
        const y = v[i + 1] ?? 0
        const part = v[i + 6]
        const code = v[i + 8] ?? 0
        const bone = Math.floor(code / 32)
        if (part === 1 || part === 2) {
            const side = part - 1
            if (y > 0.82) v[i + 8] = (code % 32) + (23 + side) * 32
            else if (y >= 0.4 && y <= 0.46) v[i + 8] = (code % 32) + (25 + side) * 32
            else if (y < 0.4 && bone === part) v[i + 8] = code + 6 * 32
        }
        if (part === 3 || part === 4) {
            const side = part - 3
            if (y >= 1.38) v[i + 8] = (code % 32) + (27 + side) * 32
            else if (y >= 1.045 && y <= 1.11) v[i + 8] = (code % 32) + (29 + side) * 32
        }
        if (part !== 5 && part !== 21) {
            continue
        }
        const joint =
            part === 5
                ? y >= 1.3
                    ? 0
                    : y > 1.1
                      ? 16
                      : y > 0.92
                        ? 17
                        : y > 0.63
                          ? 18
                          : 19
                : y > 0.92
                  ? 0
                  : y > 0.68
                    ? 20
                    : y > 0.4
                      ? 21
                      : 22
        v[i + 8] = (v[i + 8] ?? 0) + joint * 32
    }
}
function cloak(m: Mesh, hero: boolean) {
    m.surface = fabric.cloth
    m.part = 5
    m.dye = 0
    for (const s of [-1, 1]) {
        m.quad(
            [0, 1.56, -0.155],
            [s * 0.203, 1.476, -0.141],
            [s * 0.291, 0.393, -0.352],
            [0, 0.365, -0.407],
            hero ? 0xff3613 : 0x901814,
            0x8a0c05,
            0x650501,
            hero ? 0xed2812 : 0xbc1f12,
        )
        m.quad([0, 0.365, -0.409], [s * 0.291, 0.393, -0.354], [s * 0.291, 0.432, -0.349], [0, 0.4, -0.404], gold)
        if (hero) {
            m.tri([0, 1.31, -0.229], [s * 0.093, 1.162, -0.247], [0, 0.974, -0.298], gold)
        }
    }
}
/** Same four joints for a distant outline, an uncovered head, a robe, mail and the red guard. */
export function figure(style: number, close = false) {
    const m = new Mesh()
    m.surface = fabric.cloth
    const long = style === 1 || style === 4
    const armor = style === 2 || style === 3
    const far = style === -1
    m.dye = 1
    if (far) {
        cut(m, white, 4, [0.78, 0.191, 0.182, 0, 0], [1.51, 0.319, 0.213, 0, 0])
        m.dye = 3
        cut(m, white, 4, [1.55, 0.132, 0.138, 0, 0], [1.823, 0.178, 0.171, 0, 0])
        m.dye = 5
        cut(m, white, 4, [1.798, 0.21, 0.21, 0, 0], [2.025, 0, 0, 0, 0])
    } else {
        cut(
            m,
            white,
            6,
            [long && close ? 0.938 : 0.759, long ? 0.16 : 0.205, long ? 0.13 : 0.169, 0, 0],
            [1.051, 0.151, 0.127, 0, 0],
            [1.402, 0.244, 0.179, 0, 0.018],
            [1.474, 0.248, 0.167, 0, 0],
            [1.537, 0.089, 0.102, 0, 0],
        )
        if (long) {
            m.part = 21
            if (close) {
                skirt(m, style === 4)
            } else {
                cut(m, white, 6, [0.196, 0.341, 0.314, 0, 0], [0.54, 0.247, 0.206, 0, 0], [0.976, 0.173, 0.153, 0, 0])
            }
            m.part = 0
        }
        m.dye = 0
        cut(m, 0x452c1b, 6, [0.931, 0.197, 0.174, 0, 0], [1.014, 0.183, 0.152, 0, 0])
        m.box(0, 0.932, 0.164, 0.083, 0.075, 0.019, gold)
        if (armor) {
            m.surface = fabric.mail
            cut(m, 0xa2aeb6, 6, [1.053, 0.177, 0.153, 0, 0], [1.362, 0.263, 0.204, 0, 0], [1.49, 0.212, 0.158, 0, 0])
            if (close) {
                mantle(m, style === 3)
            } else {
                cloak(m, style === 3)
            }
        }
        m.part = 0
        face(m, style)
        collar(m, style)
        workwear(m, style)
        if (close) {
            m.dye = 0
            m.surface = fabric.plank
            if (!long) {
                m.box(-0.184, 0.815, 0.102, 0.124, 0.18, 0.133, 0x714527, 0.85)
                m.box(-0.184, 0.936, 0.117, 0.144, 0.068, 0.136, 0x94562b)
                m.surface = fabric.metal
                m.box(-0.18, 0.916, 0.188, 0.036, 0.042, 0.024, gold)
            }
            for (const sign of [-1, 1]) {
                m.tube([sign * 0.072, 0.967, 0.142], [sign * 0.143, 0.967, 0.101], 0.014, 0.015, gold, 4)
            }
        }
    }
    for (const s of [-1, 1]) {
        m.surface = fabric.cloth
        const x = s * 0.102
        m.part = s === 1 ? 1 : 2
        m.bone = m.part
        m.dye = 2
        if (far) {
            cut(m, white, 4, [0.018, 0.074, 0.084, x, 0], [0.91, 0.13, 0.143, x, 0])
        } else {
            if (!long || !close) {
                cut(
                    m,
                    white,
                    5,
                    [0.324, 0.078, 0.093, x, -0.025],
                    [0.42, 0.087, 0.102, x, 0.009],
                    [0.513, 0.087, 0.105, x, 0.013],
                    [0.894, 0.113, 0.124, x, 0],
                )
            }
            m.dye = 0
            m.bone += 6
            cut(
                m,
                0x55331c,
                5,
                [0.082, 0.074, 0.096, x, 0],
                [0.372, 0.098, 0.105, x, -0.012],
                [0.428, 0.117, 0.117, x, 0],
            )
            m.bone = m.part + 13
            cut(
                m,
                0x4c301d,
                5,
                [0.015, 0.109, 0.182, x, 0.063],
                [0.112, 0.102, 0.173, x, 0.056],
                [0.197, 0.066, 0.105, x, -0.012],
            )
        }
        if (close) {
            m.surface = fabric.plain
            cut(m, 0x301e16, 5, [0.006, 0.112, 0.187, x, 0.073], [0.047, 0.113, 0.19, x, 0.075])
            m.bone = m.part + 6
            cut(m, 0x935826, 5, [0.326, 0.104, 0.12, x, -0.015], [0.365, 0.12, 0.121, x, -0.012])
        }
        m.surface = fabric.cloth
        m.part += 2
        m.bone = m.part
        m.dye = 1
        const u = s * 0.278
        if (style === 6) m.dye = 0
        if (far) {
            cut(m, white, 4, [0.84, 0.061, 0.061, u, 0.073], [1.462, 0.104, 0.112, u, 0])
        } else {
            cut(
                m,
                style === 6 ? 0x365574 : white,
                5,
                [1.059, 0.071, 0.085, u, -0.024],
                [1.159, 0.076, 0.091, u, -0.014],
                [1.384, armor ? 0.071 : 0.094, armor ? 0.082 : 0.109, u, 0],
                [armor ? 1.42 : 1.492, 0.079, 0.086, u * 0.81, 0],
            )
            if (armor) {
                m.surface = fabric.metal
                m.dye = 0
                cut(
                    m,
                    0xb3b9ba,
                    5,
                    [1.292, 0.148, 0.14, u, 0],
                    [1.453, 0.126, 0.129, u * 0.93, 0],
                    [1.522, 0.033, 0.066, u * 0.79, 0],
                )
            }
            m.surface = long || style === 6 ? fabric.cloth : fabric.plain
            m.bone = m.part + 6
            m.dye = long || style === 6 ? 1 : 3
            cut(
                m,
                white,
                4,
                [0.772, 0.056, 0.058, u, -0.038],
                [0.901, 0.062, 0.063, u, -0.038],
                [1.102, 0.081, 0.095, u, -0.038],
            )
            m.dye = 0
            m.surface = fabric.plain
            if (style !== 5) cut(m, timber, 4, [0.822, 0.075, 0.077, u, -0.038], [0.978, 0.093, 0.096, u, -0.038])
            m.bone = m.part + 8
            m.surface = fabric.plain
            m.dye = 3
            hand(m, s)
        }
        if (close) {
            m.dye = 1
            m.bone = m.part + 6
            m.surface = fabric.cloth
            cut(m, white, 5, [1.03, 0.085, 0.105, u, -0.032], [1.108, 0.097, 0.105, u, -0.033])
            if (armor) {
                m.bone = m.part
                m.dye = 0
                m.surface = fabric.metal
                cut(m, 0xb2b8bb, 5, [1.255, 0.143, 0.142, u, 0], [1.313, 0.149, 0.15, u, 0])
            }
        }
    }
    if (close) {
        garmentJoints(m)
    }
    return m
}

export function fragments(tool: number) {
    const m = new Mesh()
    m.part = tool === 1 ? 17 : tool === 2 ? 18 : 19
    for (let j = 0; j < 12; j++) {
        m.dye = j
        const c = tool === 1 ? (j % 2 ? 0xffcb73 : 0xaa692d) : tool === 2 && j < 7 ? 0xb9956b : 0xffd563
        const r = tool === 1 ? 0.034 : tool === 2 && j < 7 ? 0.052 : 0.017
        m.tri([-r, 0, 0], [0, r * 1.6, 0], [r * 0.7, -r, 0], c)
        m.tri([0, 0, -r], [0, r * 1.6, 0], [0, -r, r], c)
    }
    return m
}
export function tools() {
    const m = new Mesh()
    m.part = 3
    m.bone = 13
    for (let i = 1; i <= 5; i++) {
        m.dye = 8 + i
        m.surface = fabric.plank
        m.box(0.28, i === 4 ? 0.59 : 0.14, 0.092, 0.047, i === 4 ? 0.34 : 0.831, 0.048, timber)
        m.surface = fabric.metal
        if (i === 1) {
            m.box(0.28, 0.103, 0.062, 0.118, 0.172, 0.22, iron)
            for (const s of [-1, 1]) {
                m.quad(
                    [0.28 + s * 0.057, 0.116, 0.052],
                    [0.28 + s * 0.057, 0.245, 0.052],
                    [0.28, 0.34, -0.157],
                    [0.28, 0.035, -0.157],
                    0x7e8b93,
                    0x525c66,
                    0xcad1d1,
                    0xe6dfbd,
                )
            }
        } else if (i === 2) {
            for (const s of [-1, 1]) {
                m.tube([0.28, 0.142, 0.092], [0.28, 0.187, 0.092 + s * 0.24], 0.082, 0.047, 0x7f8994, 4)
                m.tube([0.28, 0.187, 0.092 + s * 0.24], [0.28, 0.327, 0.092 + s * 0.37], 0.05, 0.003, 0xb1bdc4, 4)
            }
        } else if (i === 3) {
            m.box(0.28, -1.09, 0.092, 0.035, 1.31, 0.036, timber)
        } else if (i === 4) {
            m.box(0.28, 0.568, 0.094, 0.07, 0.052, 0.34, gold)
            m.box(0.28, 0.89, 0.092, 0.082, 0.08, 0.086, gold, 0.62)
            cut(
                m,
                0xe1e4ed,
                4,
                [-0.11, 0, 0, 0.28, 0.092],
                [0.066, 0.036, 0.058, 0.28, 0.092],
                [0.58, 0.041, 0.081, 0.28, 0.092],
            )
        } else {
            m.box(0.28, 0.115, 0.092, 0.178, 0.174, 0.369, 0x777885)
            m.box(0.28, 0.111, 0.092, 0.19, 0.18, 0.087, gold)
        }
    }
    return m
}
export function pose(
    b: Batch,
    x: number,
    y: number,
    z: number,
    a: number,
    coat: number,
    pants: number,
    skin: number,
    hair: number,
    step: number,
    left: number,
    right: number,
    hat: number,
    variant = 0,
    mood = 0,
) {
    const i = b.size++ * 12
    const d = b.data
    d[i] = x
    d[i + 1] = y
    d[i + 2] = z
    d[i + 3] = a
    d[i + 4] = coat
    d[i + 5] = pants
    d[i + 6] = skin
    d[i + 7] = hair
    d[i + 8] = step
    d[i + 9] = left
    d[i + 10] = right
    d[i + 11] = hat + variant * 32 + mood * 262144
}
