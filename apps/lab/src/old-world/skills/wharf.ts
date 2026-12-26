import { maltRook } from '../combat/quarry.ts'
import { tower, wall } from '../masonry.ts'
import { fabric } from '../materials.ts'
import { dice, gold, iron, Mesh, oak, shade, timber } from '../mesh.ts'
import { door, lamp } from '../town.ts'
import { mushroom, stilt } from '../wild.ts'

export function bank() {
    const m = new Mesh()
    const roll = dice(305)
    m.part = 0
    m.surface = fabric.grass
    for (const side of [-1, 1]) {
        for (let x = -23; x <= 23; x++) {
            const z = side === 1 ? 0.65 + Math.cos(x * 0.62) * 0.34 : -10 + Math.sin(x) * 0.49
            m.box(x, -1.25, z + side * 12, 1.1, 1.18, 24, shade(0x64742c, 0.89 + roll() * 0.18))
            if (side === 1 && Math.abs(x) < 4) {
                continue
            }
            m.tube([x, -0.84, z], [x + 0.1, roll() * 0.22 - 0.1, z], 0.91, 0.45, 0x736453, 6)
            for (let k = 0; k < 14; k++) {
                const u = x + roll(),
                    v = z + side * roll() * 4
                m.tri(
                    [u - 0.07, -0.07, v],
                    [u + 0.08, -0.07, v],
                    [u + 0.06, 0.06 + roll() * 0.3, v + 0.06],
                    k % 2 ? 0x82953c : 0x56671a,
                )
            }
        }
    }
    for (let k = 0; k < 150; k++) {
        const x = roll() * 22 - 11,
            z = -roll() * 9.6
        if (Math.abs(x - 0.68) > 1.48) {
            const r = 0.05 + roll() * 0.19
            m.patch(x, -0.49, z, r, r * 0.82, shade(0x608d39, roll() * 0.4 + 0.76))
            if (k % 4 === 0) {
                m.tube([x, -0.48, z], [x, -0.37, z], 0.07, 0.025, 0xffdd9d, 5)
            }
        }
    }
    for (const s of [-1, 1]) {
        m.at(s * 9, 0, -16)
        wall(m)
        m.at(s * 4.6, 0, -16)
        tower(m, 7.5, true)
    }
    m.at(0.7, 0, -7.6)
    stilt(m)
    m.at(0.7, 2.36, -5.6)
    door(m)
    m.at(-1.25, 2.35, -5.55, 0, 0.72)
    lamp(m)
    m.at()
    m.surface = fabric.plank
    for (let i = 0; i < 3; i++) {
        // Only the top rungs survived the flood.
        m.box(0.7, 2.14 - i * 0.29, -5.19, 1.15, 0.11, 0.17, 0xe0ab54)
    }
    for (const s of [-1, 1]) {
        m.box(0.7 + s * 0.48, 1.44, -5.21, 0.1, 0.91, 0.11, timber)
        m.box(0.7 + s * 1.22, -1, -4.94, 0.17, 1.35, 0.18, timber)
    }
    m.box(0.7, -0.15, -5.1, 2.68, 0.16, 0.94, oak)
    for (let i = 0; i < 16; i++) {
        m.box(-0.1, -0.14, -0.4 + i * 0.3, 6.3 + roll() * 0.16, 0.14, 0.29, shade(oak, 0.92 + roll() * 0.32))
    }
    for (const s of [-1, 1]) {
        for (const z of [-0.35, 2.7]) {
            m.box(3 * s, -1, z, 0.21, 1.65, 0.21, timber)
            m.box(3 * s, 0.6, z, 0.24, 0.11, 0.24, iron)
        }
    }
    for (const z of [1.6, 2.26]) {
        m.box(1, 0, z, 0.88, 0.79, 0.14, timber)
    }
    m.box(1, 0.79, 1.93, 0.98, 0.14, 1.1, oak)
    for (let i = 0; i < 3; i++) {
        m.tube([1.32 + i * 0.074, 0.94, 0.86], [1.32 + i * 0.074, 0.94, 2.89], 0.055, 0.041, timber, 5)
    }
    m.at(2.93, 0, 2.91, 0, 0.85)
    lamp(m)
    m.at()
    m.part = 10
    m.quad([-1, -1, 0], [1, -1, 0], [1, 1, 0], [-1, 1, 0], 0)
    m.part = 4
    m.quad([-60, -0.52, 50], [60, -0.52, 50], [60, -0.52, -60], [-60, -0.52, -60], 0x247dad)
    return m
}
export function cap() {
    const m = new Mesh()
    mushroom(m)
    m.tube([0.36, 2.36, 0], [0.26, 3.47, 0], 1.58, 0.78, 0xf33b1a, 7)
    for (let i = 0; i < 20; i++) {
        const x = Math.cos(i * 0.314),
            z = Math.sin(i * 0.314)
        m.tube([0.29 + x * 0.25, 1.94, z * 0.25], [0.35 + x * 1.49, 2.3, z * 1.49], 0.045, 0.055, 0xb98456, 4)
    }
    // A ragged lip catches the axe below the gills.
    m.tube([0.16, 0.48, 0], [0.22, 0.79, 0], 0.52, 0.42, 0xa44c17)
    return m
}
export function bead() {
    const m = new Mesh()
    m.tube([0, -0.12, 0], [0, 0, 0], 0.01, 0.105, 0xff8510)
    m.tube([0, 0, 0], [0, 0.17, 0], 0.105, 0.014, 0xffd641)
    m.box(0.03, 0, 0.084, 0.04, 0.065, 0.032, 0xffffce)
    return m
}
export function span() {
    // Long axis local X. The renderer rolls XY before rotating the whole span into Z.
    const m = new Mesh()
    m.surface = fabric.plank
    for (const s of [-1, 1]) {
        m.box(2.1, -0.18, s * 0.54, 4.32, 0.11, 0.13, timber)
    }
    for (let i = 0; i < 16; i++) {
        m.box(0.13 + i * 0.26, -0.09, 0, 0.244, 0.09, 1.54, i % 3 ? oak : 0xb57946)
        for (const s of [-1, 1]) {
            m.box(0.13 + i * 0.26, 0, s * 0.54, 0.047, 0.014, 0.05, iron)
        }
    }
    return m
}
export function pole(waxed: boolean) {
    const m = new Mesh()
    m.surface = fabric.plank
    m.tube([0, 0, 0], [0, 2.56, 0], 0.071, 0.052, waxed ? 0xe8a643 : 0x935024, 7)
    for (const y of [0.18, 0.23, 1.98, 2.06, 2.44]) {
        m.tube([0, y, 0], [0, y + 0.059, 0], 0.081, 0.081, waxed ? gold : timber)
    }
    if (waxed) {
        m.part = 2
        m.dye = 0.16
        m.tri([0, 2.49, 0], [0.68, 2.31, 0], [0, 2.14, 0], 0xc82813, 0xf36821, 0xb81609)
    }
    return m
}

// The young stem has already been topped. The brass spile runs into a little cup.
export function stem() {
    const m = new Mesh()
    m.tube([0, 0, 0], [0, 0.74, 0], 0.43, 0.31, 0xc68a51, 8)
    m.tube([0, 0.66, 0], [0, 1.04, 0], 0.34, 0.4, 0xffd898, 8)
    m.tube([0, 1.04, 0], [0, 1.08, 0], 0.4, 0.32, 0x923e18, 8)
    m.tube([0, 1.08, 0], [0, 1.11, 0], 0.26, 0.21, 0xffb239, 8)
    for (let i = 0; i < 7; i++) {
        const a = i * 0.8976
        m.tube(
            [0.31 * Math.sin(a), 0.68, 0.31 * Math.cos(a)],
            [0.51 * Math.sin(a), 0, 0.51 * Math.cos(a)],
            0.04,
            0.1,
            0xa45a20,
            4,
        )
    }
    m.tube([0, 0.91, 0.23], [0.16, 0.76, 0.55], 0.11, 0.06, gold)
    m.tube([0.16, 0, 0.56], [0.16, 0.24, 0.56], 0.13, 0.2, iron)
    m.tube([0.16, 0.24, 0.56], [0.16, 0.29, 0.56], 0.2, 0.21, gold)
    return m
}

// Fold the whites and pupils of the yard bird down to two thin lids.
export function sleeper(eyes: number) {
    const m = maltRook()
    const v = m.vertices
    for (let i = 0; i < v.length; i += 9) {
        if (v[i] === -0.39 || v[i] === -0.432) {
            const side = (v[i + 2] ?? 0) < 0 ? 0 : 1
            if (side >= eyes && v[i + 1] === 1.31) {
                // Each rim face ends in the center vertex of its end cap.
                for (let j = i - 54; j <= i; j += 9) {
                    v[j + 1] = 1.29 + ((v[j + 1] ?? 0) - 1.31) * 0.13
                }
            }
        }
    }
    return m
}
