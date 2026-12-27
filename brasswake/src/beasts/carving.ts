import { fabric } from '../materials.ts'
import { Mesh, gold, oak, timber, iron } from '../mesh.ts'
import { cut } from '../tailoring.ts'

// Warm chestnut guard hairs over a cool blue-black coat. Keep the mask lighter than the sockets.
const hide = 0x332c37
const coat = 0x523635
const mane = 0x995437
const skin = 0x806057
const black = 0x1c1420
const ivory = 0xffdf9a

function mask(m: Mesh, close: boolean) {
    m.bone = 2
    cut(
        m,
        coat,
        close ? 8 : 4,
        [-0.69, 0.58, 0.57, 0, 0.21],
        [0.24, 0.94, 0.83, 0, 0],
        [0.85, 0.58, 0.59, 0, -0.18],
        [1, 0.25, 0.28, 0, -0.21],
    )
    cut(m, skin, close ? 8 : 4, [-0.52, 0.52, 0.41, 0, 0.88], [-0.21, 0.68, 0.58, 0, 0.83], [0.1, 0.42, 0.4, 0, 0.87])
    m.bone = 3
    cut(m, skin, close ? 7 : 4, [-0.29, 0.36, 0.34, 0, -0.13], [-0.12, 0.61, 0.49, 0, 0], [0, 0.6, 0.5, 0, 0])
    m.bone = 2
    if (!close) {
        m.quad([-0.69, 0.16, 1], [0.69, 0.16, 1], [0.72, 0.48, 0.82], [-0.72, 0.48, 0.82], mane)
        m.quad([-0.31, -0.1, 1.39], [0.31, -0.1, 1.39], [0.28, 0.15, 1.28], [-0.28, 0.15, 1.28], black)
        for (const side of [-1, 1]) {
            m.tri([side * 0.24, 0.04, 1.14], [side * 0.58, 0.07, 1], [side * 0.46, 0.2, 1.09], 0xffc95f)
        }
        return
    }
    cut(m, hide, 7, [-0.17, 0.45, 0.34, 0, 0.69], [0.23, 0.83, 0.41, 0, 0.57], [0.54, 0.62, 0.38, 0, 0.45])
    cut(m, 0x493436, 6, [-0.15, 0.37, 0.25, 0, 1.15], [0.07, 0.43, 0.26, 0, 1.13], [0.22, 0.25, 0.19, 0, 1.06])
    m.box(0, -0.54, 1.06, 1.03, 0.12, 0.54, black, 0.95)
    for (const s of [-1, 1]) {
        m.tube([s * 0.79, 0.16, -0.04], [s * 1.02, 0.21, 0.06], 0.255, 0.188, skin, 4)
        m.tube([s * 0.95, 0.21, 0.15], [s * 1.02, 0.18, 0.23], 0.13, 0.104, hide, 4)
        // Two tilted lintels meet above the bridge of the nose.
        m.tube([0, 0.28, 0.95], [s * 0.74, 0.44, 0.71], 0.181, 0.233, mane, 5)
        m.tube([s * 0.14, 0.19, 1.05], [s * 0.67, 0.28, 0.86], 0.079, 0.134, 0xc88347, 3)
        m.box(s * 0.39, 0.008, 0.94, 0.43, 0.21, 0.2, black, 0.87)
        m.box(s * 0.36, 0.037, 1.045, 0.232, 0.126, 0.11, 0xffb338, 0.87)
        m.quad([s * 0.3, 0.04, 1.12], [s * 0.38, 0.04, 1.12], [s * 0.38, 0.15, 1.12], [s * 0.3, 0.15, 1.12], black)
        m.tri([s * 0.28, 0.11, 1.13], [s * 0.34, 0.14, 1.13], [s * 0.29, 0.16, 1.13], ivory)
        m.tube([s * 0.185, -0.056, 1.29], [s * 0.19, -0.071, 1.431], 0.13, 0.092, black, 5)
        m.tube([s * 0.423, -0.43, 1.22], [s * 0.395, -0.713, 1.25], 0.079, 0, ivory, 5)
        m.tube([s * 0.69, 0.06, 0.54], [s * 0.89, -0.74, 0.32], 0.258, 0, mane, 5)
        m.tube([s * 0.65, 0.03, 0.76], [s * 0.68, -0.53, 0.61], 0.19, 0, 0xb77342, 4)
        m.tube([s * 0.79, 0.53, 0.28], [s * 1.16, -0.18, 0.04], 0.22, 0, coat, 5)
    }
}
function limb(m: Mesh, bone: number, r: number, c: number, close: boolean) {
    m.bone = bone
    if (close) {
        cut(
            m,
            c,
            5,
            [-1.14, 0.73 * r, 0.72 * r, 0, 0],
            [-0.62, r, r, 0, 0.04],
            [-0.12, 1.12 * r, 1.12 * r, 0, 0],
            [0.17, 0.78 * r, 0.76 * r, 0, 0],
        )
    } else {
        m.tube([0, 0.14, 0], [0, -1.13, 0], r * 1.1, 0.86 * r, c, 4)
    }
}
export function ape(close: boolean) {
    const m = new Mesh()
    // The pelvis and ribs bend separately, with a deep overlap at the waist.
    cut(m, coat, close ? 8 : 4, [-0.68, 0.9, 0.74, 0, -0.13], [0.22, 1.24, 0.93, 0, 0], [1.37, 1.04, 0.8, 0, 0])
    m.bone = 1
    cut(
        m,
        coat,
        close ? 8 : 5,
        [-1.46, 1, 0.82, 0, 0],
        [-0.34, 1.8, 1.08, 0, 0],
        [0.39, 1.7, 1.12, 0, 0],
        [0.99, 0.91, 0.66, 0, -0.11],
    )
    if (close) {
        cut(
            m,
            skin,
            8,
            [-1.4, 0.5, 0.29, 0, 0.59],
            [-0.66, 1.35, 0.49, 0, 0.65],
            [0.22, 1.35, 0.44, 0, 0.7],
            [0.56, 0.82, 0.36, 0, 0.59],
        )
        cut(m, 0x9e8774, 8, [-0.92, 0.59, 0.3, 0, -0.73], [0.2, 1.39, 0.52, 0, -0.66], [0.96, 0.86, 0.39, 0, -0.34])
        for (let i = -2; i <= 2; i++) {
            m.tube([i * 0.35, 0.62, -0.63], [i * 0.45, -0.5 + 0.08 * i * i, -1.17], 0.34, 0, 0xbba58b, 5)
        }
    }
    mask(m, close)
    for (const s of [-1, 1]) {
        const j = s === 1 ? 4 : 10
        limb(m, j, 0.67, coat, close)
        if (close) {
            cut(
                m,
                mane,
                8,
                [-0.46, 0.68, 0.7, 0, 0],
                [-0.15, 0.84, 0.84, 0, 0],
                [0.22, 0.74, 0.72, 0, 0],
                [0.38, 0.42, 0.46, 0, 0],
            )
            for (let i = -2; i <= 2; i++) {
                const x = s * Math.cos(i * 0.8),
                    z = Math.sin(i * 0.8)
                m.tube(
                    [0.54 * x, 0.06, 0.54 * z],
                    [x * 0.94, -0.78 + 0.045 * i * i, z * 0.89],
                    0.33,
                    0,
                    i === 1 ? 0xb66e3f : mane,
                    5,
                )
            }
        }
        limb(m, j + 1, 0.585, hide, close)
        if (close) {
            for (let k = 0; k < 3; k++) {
                m.tube([s * 0.42, -0.25 * k, 0.28], [s * 0.78, -0.25 * k - 0.45, 0.15], 0.23, 0, coat, 5)
            }
        }
        m.bone = j + 2
        cut(
            m,
            skin,
            close ? 7 : 4,
            [-0.45, 0.42, 0.39, 0, 0.07],
            [-0.16, 0.58, 0.53, 0, 0.07],
            [0.31, 0.48, 0.43, 0, -0.08],
        )
        if (close) {
            for (let i = -1; i < 3; i++) {
                const x = (i - 0.5) * 0.22
                m.box(x, -0.48, 0.274, 0.212, 0.49, 0.47, 0x674f4b, 0.88, 0, -0.09)
                m.quad(
                    [x - 0.08, -0.29, 0.52],
                    [x + 0.08, -0.29, 0.52],
                    [x + 0.07, -0.12, 0.44],
                    [x - 0.07, -0.12, 0.44],
                    0xaa8170,
                )
            }
            m.tube([-s * 0.39, 0.12, 0.02], [-s * 0.51, -0.27, 0.31], 0.182, 0.135, skin, 5)
        }
        limb(m, j + 3, 0.56, coat, close)
        limb(m, j + 4, 0.416, hide, close)
        m.bone = j + 5
        if (close) {
            m.box(0, 0, 0.16, 0.8, 0.42, 1.23, skin, 0.75, 0, -0.13)
            for (let i = -1; i < 3; i++) {
                m.box((i - 0.5) * 0.18, 0, 0.69, 0.172, 0.235, 0.4, 0x493638, 0.76)
            }
        } else {
            m.tube([0, 0.02, -0.37], [0, 0.15, 0.75], 0.4, 0, skin, 4)
        }
    }
    // Salt bell. The entire fitting can change wrists without a second mesh.
    m.bone = 16
    m.surface = fabric.brass
    m.tube([0, -0.93, 0], [0, -0.68, 0], 0.605, 0.626, 0xe4a942, close ? 8 : 5)
    if (close) {
        m.tube([0, -0.77, 0], [0, -0.73, 0], 0.635, 0.635, 0xffec9b, 8)
        m.tube([0, -0.955, 0], [0, -0.91, 0], 0.612, 0.61, 0x775023, 8)
        m.tube([0, -0.69, 0.53], [0, -0.9, 0.75], 0.178, 0.286, gold, 8)
        m.tube([0, -0.9, 0.75], [0, -0.94, 0.808], 0.263, 0.219, 0x493923)
        m.tube([0, -0.91, 0.75], [0, -1, 0.89], 0.09, 0.08, ivory)
    }
    return m
}

// At fifty pixels keep the slope of the shoulders, two elbows, pale chin and knuckles.
export function outline() {
    const m = new Mesh()
    m.bone = 1
    m.box(0, -2.2, 0, 1.82, 2.76, 1.55, coat, 1.94)
    m.bone = 2
    m.box(0, -0.68, 0.23, 1.48, 1.56, 1.59, mane, 0.84, 0, -0.28)
    m.quad([-0.55, -0.67, 1.15], [0.55, -0.67, 1.15], [0.62, 0.13, 1.11], [-0.62, 0.13, 1.11], skin)
    m.quad([-0.71, 0.13, 1.11], [0.71, 0.13, 1.11], [0.72, 0.39, 1.02], [-0.72, 0.39, 1.02], black)
    for (const j of [4, 10]) {
        for (const k of [0, 1, 3, 4]) {
            m.bone = j + k
            const first = k === 0 || k === 3
            m.tube(
                [0, first ? 0.21 : -1.14, 0],
                [0, first ? -1.51 : 0.5, 0],
                k === 0 ? 1.01 : 0.69,
                0,
                k === 0 ? mane : hide,
                3,
            )
        }
    }
    return m
}

// The pale cutting edges alternate with gaps. Each sail hinges about its root,
// so the widths of the feathers survive the move from hanging to outstretched.
const deep = 0x142e47
const chalk = 0xfff0c9
const lake = 0x238b92
const rust = 0xd34a21
export function fisher(close = false) {
    const m = new Mesh()
    cut(m, deep, 7, [-1.16, 0.39, 0.64, 0, -0.18], [0.05, 1.16, 1.42, 0, 0], [0.77, 0.71, 1, 0, -0.17])
    if (close) {
        cut(m, lake, 7, [-0.93, 0.31, 0.55, 0, 0.28], [0, 0.94, 1.26, 0, 0.29], [0.64, 0.68, 0.81, 0, 0.16])
        for (let k = -2; k <= 2; k++) {
            m.tube([0.3 * k, 0.17, -0.8], [k * 0.58, -0.69, -2.9 + Math.abs(k) * 0.39], 0.42, 0, k % 2 ? lake : deep, 4)
        }
    }
    m.bone = 1
    m.tube([0, 0.14, 0], [0, -1.12, 0], 0.62, 0.36, chalk)
    m.bone = 7
    m.tube([0, 0.13, 0], [0, -1, 0], 0.37, 0.32, chalk)
    m.bone = 2
    cut(m, chalk, 7, [-0.46, 0.35, 0.44, 0, 0.07], [0.13, 0.66, 0.81, 0, 0], [0.58, 0.41, 0.51, 0, -0.13])
    // A dark lower mandible and a flared spoon at the end of the bill.
    m.tube([0, -0.05, 0.49], [0, -0.26, 2.41], 0.32, 0.058, 0xff9827, 5)
    if (close) {
        m.tube([0, -0.23, 0.39], [0, -0.35, 2.42], 0.22, 0.05, 0x702e21, 5)
        m.box(0, -0.38, 2.27, 0.35, 0.18, 0.54, 0xf68926, 0.58)
        m.tube([0, 0.36, 0], [0, 1.42, -1.23], 0.32, 0, rust, 5)
    }
    for (const s of [-1, 1]) {
        m.bone = 2
        m.tube([s * 0.16, 0.14, 0.63], [s * 0.64, 0.3, -0.24], 0.21, 0.14, deep, 4)
        m.tube([s * 0.33, 0.17, 0.41], [s * 0.54, 0.18, 0.57], 0.19, 0.127, gold, 5)
        m.tube([s * 0.16, 0.41, 0], [s * 0.69, 1.12, -1.18], 0.26, 0, rust, 4)
        if (close) {
            m.tube([s * 0.53, 0.18, 0.57], [s * 0.59, 0.18, 0.63], 0.083, 0.088, black)
            m.tube([s * 0.54, 0.24, 0.67], [s * 0.56, 0.25, 0.68], 0.035, 0.033, chalk, 4)
            m.tube([s * 0.44, -0.02, 0.06], [s * 0.84, -0.63, -0.62], 0.18, 0, deep, 4)
        }
        const j = s < 0 ? 8 : 11
        m.bone = j
        m.tube([0, 0, 0], [0, -1.09, 0], 0.29, 0.18, deep, 5)
        m.bone = j + 1
        m.tube([0, 0, 0], [0, -1, 0], 0.173, 0.095, 0xe98827, 5)
        m.bone = j + 2
        for (const k of [-1, 0, 1]) {
            m.tube([0, 0.08, 0], [k * 0.44, -0.08, 0.86 - Math.abs(k) * 0.18], 0.135, 0, 0xcc5a21, 4)
        }
        m.bone = s < 0 ? 5 : 6
        cut(
            m,
            deep,
            6,
            [-0.62, 1.24, 0.49, s * 0.95, -0.33],
            [0.3, 1.35, 0.58, s * 1.27, 0],
            [0.84, 0.6, 0.18, s * 1.34, -0.13],
        )
        for (let i = 0; i < 7; i++) {
            const y = 0.71 - i * 0.265
            const x = s * (3.29 - 0.19 * i + 0.18 * (i % 2))
            const root = s * (1.22 - i * 0.09)
            const z = 0.36 - 0.06 * i
            const c = i % 2 ? 0x2eb3ad : lake
            m.quad(
                [root, y + 0.29, z],
                [x, y + 0.12, z - 0.34],
                [x - s * 0.52, y - 0.29, z - 0.14],
                [root, y - 0.18, z],
                deep,
                c,
                c,
                deep,
            )
            m.tri(
                [x, y + 0.12, z - 0.34],
                [x + s * 0.52, y + 0.19, z - 0.29],
                [x - s * 0.52, y - 0.29, z - 0.14],
                ivory,
                chalk,
                gold,
            )
            if (close) {
                m.tube([root, y, z], [x, y + 0.11, z - 0.34], 0.27, 0.07, c, 4)
                m.tube(
                    [root * 0.54, y * 0.63, z + 0.19],
                    [x * 0.68, y - 0.06, z + 0.05],
                    0.29,
                    0,
                    i % 3 ? deep : 0x54c7be,
                    4,
                )
            }
        }
    }
    return m
}

export const clapperLength = 2.47
const bronze = 0xc58231
const slate = 0x34505c
const seam = 0x739385
export function toll(close = false) {
    const m = new Mesh()
    m.surface = fabric.stone
    // The head is a keystone inside a verdigris hood. The bell swings in open air.
    m.bone = 3
    cut(m, slate, 6, [-0.86, 1.52, 1.06, 0, 0], [0.52, 1.01, 0.95, 0, -0.14], [1.26, 0.21, 0.33, -0.29, -0.33])
    cut(m, 0xdfbd88, 5, [-0.82, 0.37, 0.33, 0, 0.89], [0.22, 0.91, 0.55, 0, 0.69], [0.74, 0.3, 0.29, 0, 0.55])
    m.box(0, -0.27, 1.13, 1.29, 0.38, 0.26, black, 1.19)
    if (close) {
        m.box(0, -0.54, 1.25, 0.47, 0.062, 0.09, black)
        m.box(0, -0.39, 1.33, 0.21, 0.61, 0.24, 0xe7cb93, 0.6)
        m.box(0, 0.33, 1.09, 0.16, 0.53, 0.13, gold, 1.6, 0, -0.27)
        m.box(0, -1.05, 0.46, 2.43, 0.32, 1.52, rust, 0.88)
    }
    m.bone = 0
    m.box(0, -0.46, 0, 3.82, 0.73, 1.74, slate, 1.12)
    for (const s of [-1, 1]) {
        m.bone = 3
        m.box(s * 0.35, -0.19, 1.29, 0.24, 0.24, 0.12, 0xffdb5a)
        if (close) {
            m.tube([0, 0.12, 1.36], [s * 0.89, 0.37, 1.08], 0.112, 0.185, slate, 4)
            m.tube([s * 0.96, 0.38, 0.52], [s * 1.44, -0.93, 0.84], 0.23, 0.36, seam, 5)
            m.box(s * 1.28, -1.24, 0.9, 0.25, 0.51, 0.21, bronze)
        }
        const j = s < 0 ? 4 : 8
        m.bone = j
        m.box(s * 1.27, 0, 0, 1.48, 3.77, 1.98, slate, 0.66, -0.16 * s, -0.31)
        if (close) {
            m.box(s * 1.35, 0, 0.23, 1.54, 0.56, 2.2, 0x746051, 0.94)
            m.box(s * 1.33, 0.62, 0.3, 1.32, 1.91, 1.53, seam, 0.77, -0.18 * s, -0.13)
            m.box(s * 1.28, 0.63, 1.11, 0.15, 1.89, 0.08, bronze, 1, -0.18 * s, -0.38)
            m.box(s * 1.41, 3.1, 0.67, 1.38, 1.12, 1.13, seam, 1.22)
            m.box(s * 1.51, 3.17, 1.26, 1.13, 0.13, 0.19, gold)
            m.box(s * 1.52, 4.16, 0.66, 1.7, 0.26, 1.43, slate, 0.71, -0.1 * s)
            // Old dowel holes on the left, a single bright repair on the right.
            for (let k = 0; k < 3; k++) {
                m.tube(
                    [s * (1.07 + k * 0.4), 3.68, 1.23],
                    [s * (1.07 + k * 0.4), 3.68, 1.38],
                    0.078,
                    0.09,
                    k === 1 && s > 0 ? gold : slate,
                    5,
                )
            }
        }
        m.bone = j + 1
        m.tube([0, 0.11, 0], [0, -1.1, 0], 0.64, 0.39, slate, 5)
        m.bone = j + 2
        m.tube([0, 0.09, 0], [0, -1, 0], 0.49, 0.37, 0x9e856b, 5)
        if (close) {
            m.tube([0, -0.63, 0], [0, -0.9, 0], 0.54, 0.51, bronze)
            m.tube([0, -0.86, 0], [0, -0.96, 0], 0.52, 0.52, gold)
        }
        m.bone = j + 3
        m.box(0, -0.11, 0, 0.88, 0.65, 0.71, 0xb79a76, 1.17)
        m.box(-s * 0.46, 0.22, 0.11, 0.24, 0.57, 0.35, 0xd3b480, 0.85, -s * 0.12, 0.11)
        if (close) {
            for (let k = -1; k <= 1; k++)
                m.box(0.34 * k, 0.51, 0, 0.29, 0.58 - 0.11 * Math.abs(k), 0.51, 0xe2c28f, 0.85, 0, 0.13)
        } else m.box(0, 0.49, 0, 0.95, 0.54, 0.55, 0xc1a380, 0.83)
    }
    m.bone = 1
    m.surface = fabric.brass
    cut(
        m,
        bronze,
        8,
        [-1.95, 1, 1, 0, 0],
        [-1.69, 0.77, 0.77, 0, 0],
        [-0.72, 0.61, 0.61, 0, 0],
        [-0.29, 0.23, 0.23, 0, 0],
    )
    m.tube([0, -0.44, 0], [0, 0, 0], 0.18, 0.19, iron, 4)
    m.tube([0, -2.01, 0], [0, -1.88, 0], 1.04, 1.04, ivory, 8)
    if (close) {
        m.tube([0, -2.03, 0], [0, -2.02, 0], 0.91, 0.91, black, 8)
        m.tube([0, -0.86, 0], [0, -0.73, 0], 0.68, 0.66, gold, 8)
        m.tube([0, -1.7, 0], [0, -1.62, 0], 0.8, 0.78, 0x50341a, 8)
    }
    m.bone = 2
    m.tube([0, -1.34, 0], [0, -clapperLength, 0], 0.088, 0.14, iron, 4)
    m.tube([0, -clapperLength + 0.2, 0], [0, -clapperLength - 0.18, 0], 0.32, 0.23, gold)
    return m
}
export function cart() {
    const m = new Mesh()
    m.surface = fabric.plank
    for (const s of [-1, 1]) {
        m.tube([s * 0.49, 0.44, 0], [s * 0.66, 0.44, 0], 0.44, 0.44, timber, 9)
        m.tube([s * 0.66, 0.44, 0], [s * 0.69, 0.44, 0], 0.138, 0.114, gold)
        m.box(s * 0.443, 0.43, 0.64, 0.103, 0.131, 2.69, oak)
        for (let i = 0; i < 3; i++) {
            m.box(s * 0.507, 0.54 + 0.166 * i, 0, 0.11, 0.154, 1.59, oak)
            m.box(0, 0.54 + 0.166 * i, 0.74 * s, 1, 0.154, 0.106, timber)
        }
    }
    m.box(0, 0.57, 0, 1, 0.57, 1.39, 0xfffae1, 0.65)
    return m
}

// The salt cart always travels with a few freeloaders.
export function gull() {
    const m = new Mesh()
    m.tube([0, 0, -0.24], [0, 0.04, 0.16], 0.031, 0.089, 0xe6ebe7, 4)
    m.tube([0, 0.07, 0.11], [0, 0.1, 0.23], 0.088, 0.063, 0xfffeeb, 4)
    m.tube([0, 0.1, 0.22], [0, 0.09, 0.36], 0.042, 0, 0xffab30, 3)
    for (const s of [-1, 1]) {
        m.bone = s < 0 ? 1 : 2
        m.quad([0, 0, 0.11], [0, 0, -0.18], [0, -0.66, -0.11], [0, -0.57, 0.14], 0xfff8df)
        m.tri([0, -0.66, -0.11], [0, -1, -0.25], [0, -0.57, 0.14], 0x343047)
    }
    return m
}
