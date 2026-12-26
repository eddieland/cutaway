import { fabric } from './materials.ts'
import { Mesh, gold, timber, shade } from './mesh.ts'
import type { Point } from './mesh.ts'
import { band, cut, white } from './tailoring.ts'

// Closed triangular sections share their three corners with the caps. At 30
// pixels the changes of color are more valuable than a fourth side.
function wedge(m: Mesh, x: number, y: number, h: number, w: number, r: number, c: number) {
    const i = m.vertices.length / 9
    for (const top of [false, true]) {
        const a = top ? r : w
        const b = top ? y + h : y
        m.vertex([x - a, b, a * 0.69], shade(c, 0.88))
        m.vertex([x + a, b, a * 0.69], shade(c, 0.69))
        m.vertex([x, b, -a * 1.15], shade(c, 0.57))
    }
    m.indices.push(i, i + 1, i + 2, i + 3, i + 4, i + 5)
    for (let j = 0; j < 3; j++) {
        const a = i + j,
            b = i + ((j + 1) % 3)
        m.indices.push(a, b, b + 3, a, b + 3, a + 3)
    }
}
function silhouette(style: number) {
    const m = new Mesh()
    const robe = style === 1 || style === 4
    const mail = style === 2 || style === 3
    const crew = style === 6
    m.dye = mail ? 0 : 1
    wedge(m, 0, robe ? 0.915 : 0.78, robe ? 0.625 : 0.76, 0.17, 0.246, mail ? 0x9caeb4 : white)
    if (robe) {
        m.part = 21
        wedge(m, 0, 0.04, 0.928, 0.316, 0.187, white)
        m.part = 0
    }
    m.dye = 0
    if (style === 4) {
        m.quad([-0.13, 0.949, 0.225], [0.13, 0.949, 0.225], [0.251, 0.206, 0.27], [-0.251, 0.206, 0.27], 0xffeacc)
    }
    if (style === 5) {
        m.quad([-0.118, 1.425, 0.19], [0.118, 1.425, 0.19], [0.181, 0.65, 0.18], [-0.181, 0.65, 0.18], 0x442819)
    }
    if (mail) {
        m.quad([-0.18, 1.49, -0.182], [0.18, 1.49, -0.182], [0.285, 0.369, -0.39], [-0.285, 0.369, -0.39], 0x9c1a11)
    }
    if (crew) {
        m.quad([-0.233, 1.52, 0.18], [0.233, 1.52, 0.18], [0.22, 1.313, 0.18], [-0.22, 1.313, 0.18], 0x365574)
    }
    const z = robe ? 0.201 : 0.15
    m.quad([-0.184, 0.932, z], [0.184, 0.932, z], [0.184, 1.023, z], [-0.184, 1.023, z], timber)
    m.dye = 3
    // A shared rim between the head and cap saves two buried faces. The
    // wizard's brim still needs its own underside and a wider silhouette.
    m.bone = 32
    const left: Point = [-0.16, 1.81, 0.126]
    const right: Point = [0.16, 1.81, 0.126]
    const back: Point = [0, 1.81, -0.19]
    const chin: Point = [0, 1.39, 0.098],
        nape: Point = [0, 1.39, -0.101]
    m.tri(left, right, chin, white)
    for (const p of [left, right]) {
        m.quad(p, chin, nape, back, 0xdcdcdc, 0x999999, 0x999999, 0xc7c7c7)
    }
    m.dye = style === 1 ? 1 : mail || crew || style === 4 ? 0 : 4
    if (style === 1) {
        cut(m, white, 5, [1.803, 0.324, 0.302, 0, 0], [2.289, 0, 0, -0.129, -0.06])
    } else {
        const cap = mail ? 0xadb7ba : crew ? 0x365574 : style === 4 ? 0xf1dfbb : white
        const top: Point = [0.016, 2.016, -0.039]
        m.tri(left, right, top, cap)
        for (const p of [left, right]) {
            m.tri(p, back, top, shade(cap, 0.83))
        }
    }
    for (const side of [-1, 1]) {
        m.part = side === 1 ? 1 : 2
        m.bone = m.part
        m.dye = 2
        if (!robe) {
            wedge(m, side * 0.102, 0.01, 0.875, 0.078, 0.097, white)
        }
        m.part += 2
        m.bone = m.part
        m.dye = crew || mail ? 0 : 1
        wedge(m, side * 0.282, 0.776, 0.714, 0.062, 0.101, crew ? 0x365574 : mail ? 0x96a5aa : white)
    }
    // With a full pose row, the far end of each long segment still reaches
    // its ankle or cuff. Swivel animation only needs the part number.
    const v = m.vertices
    for (let i = 0; i < v.length; i += 9) {
        const part = v[i + 6] ?? 0
        if (part >= 1 && part <= 4 && (v[i + 1] ?? 0) < 0.79) {
            v[i + 8] = (part + 6) * 32
        }
        if (part === 21 && (v[i + 1] ?? 0) < 0.4) {
            v[i + 8] = 22 * 32
        }
    }
    return m
}

const panelPoint = (j: number, y: number, w: number, d: number): Point => {
    const a = ((j % 8) * Math.PI) / 4
    return [w * Math.sin(a), y, d * Math.cos(a)]
}

// At street distance keep the same waist, cuffs, boots, hat and working colors.
// Inside the outer band only the silhouette and these large color changes remain.
export function outline(style: number, far: boolean) {
    if (far) {
        return silhouette(style)
    }
    const m = new Mesh()
    const robe = style === 1 || style === 4
    const mail = style === 2 || style === 3
    const crew = style === 6
    const n = 5
    m.surface = fabric.cloth
    m.dye = mail ? 0 : 1
    const coat = mail ? 0x92a1ad : white
    cut(
        m,
        coat,
        5,
        [robe ? 0.935 : 0.772, 0.203, 0.167, 0, 0],
        [1.015, 0.168, 0.142, 0, 0],
        [1.438, 0.251, 0.193, 0, 0],
        [1.548, 0.126, 0.127, 0, 0],
    )
    m.dye = 0

    band(m, 0x412819, 5, [0.929, 0.216, 0.19, 0, 0], [1.015, 0.202, 0.166, 0, 0])
    m.quad([-0.047, 0.935, 0.177], [0.047, 0.935, 0.177], [0.047, 1.01, 0.164], [-0.047, 1.01, 0.164], gold)
    m.dye = style === 0 ? 7 : 0
    band(
        m,
        style === 0 ? 0xffb433 : mail ? 0xab2013 : 0xf1dfb1,
        5,
        [1.406, 0.217, 0.236, 0, 0],
        [1.575, 0.129, 0.132, 0, 0],
    )
    m.dye = 0
    if (robe) {
        m.part = 21
        m.dye = 1

        // Dye the front panel itself so a swinging hem cannot cut through an apron.
        for (let i = 0; i < 8; i++) {
            const panel = style === 4 && (i === 0 || i === 7)
            m.dye = panel ? 8 : 1
            const tone = panel ? 0xffedc9 : white
            const waist = panelPoint(i, 0.963, 0.179, 0.156)
            const hip = panelPoint(i, 0.557, 0.289, 0.266)
            const hem = panelPoint(i, 0.201, 0.318, 0.303)
            const j = i + 1
            const w = panelPoint(j, 0.963, 0.179, 0.156)
            const h = panelPoint(j, 0.557, 0.289, 0.266)
            const e = panelPoint(j, 0.201, 0.318, 0.303)
            m.quad(waist, w, h, hip, shade(tone, 0.59), shade(tone, 0.59), tone, tone)
            m.quad(hip, h, e, hem, tone, tone, shade(tone, 0.74), shade(tone, 0.74))
            m.tri(hem, e, [0, 0.201, 0], shade(tone, 0.39))
        }
        m.dye = 0
        m.part = 0
    } else if (mail) {
        m.part = 5
        m.quad([-0.17, 1.51, -0.148], [0.17, 1.51, -0.148], [0.297, 0.375, -0.392], [-0.297, 0.375, -0.392], 0xa32016)
        m.part = 0
    } else if (style === 5) {
        m.quad([-0.13, 1.445, 0.201], [0.13, 1.445, 0.201], [0.194, 0.65, 0.225], [-0.194, 0.65, 0.225], 0x42291b)
    } else if (crew) {
        cut(m, 0x365574, 4, [1.323, 0.321, 0.258, 0, 0], [1.514, 0.325, 0.236, 0, 0])
    }

    m.surface = fabric.plain
    m.dye = 3
    m.bone = 32
    cut(m, white, n, [1.433, 0.083, 0.089, 0, 0], [1.633, 0.126, 0.145, 0, 0.016], [1.853, 0.183, 0.191, 0, 0])
    m.dye = style === 1 ? 1 : mail || crew || style === 4 ? 0 : 4
    const cap = mail ? 0xadb7ba : crew ? 0x365574 : style === 4 ? 0xffedc7 : white
    if (style === 1) {
        m.surface = fabric.cloth

        cut(
            m,
            white,
            6,
            [1.822, 0.295, 0.272, 0, 0],
            [1.874, 0.181, 0.192, 0, 0],
            [2.175, 0.101, 0.102, -0.04, -0.035],
            [2.29, 0, 0, -0.144, -0.16],
        )
        m.dye = 0
        band(m, 0xeabe73, 6, [1.868, 0.194, 0.211, 0, 0], [1.914, 0.182, 0.195, 0, 0])
    } else {
        cut(m, cap, 4, [1.788, 0.218, 0.236, 0, 0], [1.976, 0.125, 0.146, 0, -0.015])
    }

    m.dye = 4
    m.part = 6
    for (const s of [-1, 1]) {
        m.tri([s * 0.119, 1.673, 0.117], [0, 1.661, 0.172], [0, 1.425, 0.141], white, 0xb6b6b6, 0x787878)
        m.tri([s * 0.119, 1.673, 0.117], [0, 1.425, 0.141], [s * 0.063, 1.607, 0.043], 0xbfbfbf)
    }
    m.dye = 0
    for (const s of [-1, 1]) {
        m.part = 23
        m.tri([s * 0.013, 1.768, 0.156], [s * 0.107, 1.78, 0.138], [s * 0.021, 1.742, 0.156], 0x311912)
        m.part = 24
        m.tri([s * 0.019, 1.742, 0.156], [s * 0.098, 1.75, 0.144], [s * 0.067, 1.713, 0.149], 0xffebc7)
        m.part = 25
        m.tri([s * 0.032, 1.748, 0.161], [s * 0.079, 1.75, 0.158], [s * 0.061, 1.711, 0.159], 0x2b1711)
        m.part = 26
        m.tri([0, 1.626, 0.153], [s * 0.062, 1.632, 0.14], [0, 1.644, 0.152], 0x762e19)
    }
    m.part = 0
    for (const s of [-1, 1]) {
        const part = s > 0 ? 1 : 2
        const x = 0.102 * s
        m.part = part
        m.bone = part
        m.dye = 2

        if (!robe) {
            cut(m, white, 4, [0.331, 0.103, 0.126, x, 0], [0.429, 0.114, 0.123, x, 0.01], [0.886, 0.138, 0.151, x, 0])
        }
        m.dye = 0
        m.bone = part + 6
        cut(m, timber, 4, [0.012, 0.109, 0.181, x, 0.073], [0.146, 0.113, 0.145, x, 0.037], [0.423, 0.132, 0.141, x, 0])
        const u = 0.278 * s
        m.part = part + 2
        m.bone = part + 2
        m.dye = mail || crew ? 0 : 1
        const sleeve = crew ? 0x365574 : coat

        cut(
            m,
            sleeve,
            4,
            [1.05, 0.096, 0.107, u, -0.026],
            [1.412, 0.115, 0.12, u, 0],
            [1.481, 0.081, 0.09, 0.22 * s, 0],
        )
        m.dye = style === 5 ? 3 : 0
        m.bone = part + 8
        cut(m, style === 5 ? white : timber, 4, [0.773, 0.077, 0.08, u, -0.038], [1.096, 0.11, 0.117, u, -0.032])
        m.dye = 3
        m.bone = part + 10
        cut(m, white, 4, [0.722, 0.079, 0.089, u, 0.086], [0.863, 0.097, 0.107, u, 0.082])
    }
    return m
}
