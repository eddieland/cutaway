import { forTwo } from './holiday.ts'
import { Paint, cream, ink, red, gold, hash } from './paint.ts'
import { hemp } from './rig.ts'

function decking(p: Paint, start: number, end: number, simple = false) {
    for (let i = start; i < end; i++) {
        const z = i * 0.34 - 0.29
        const x = (hash(i) - 0.5) * 0.031
        const c = i % 3 === 0 ? 0xc28955 : i % 2 ? 0xd28a49 : 0xb97541
        p.box(0x633a25, 0, 0.567, z, 2.78, 0.063, 0.343)
        p.box(c, x, 0.612, z, 2.81, 0.108, 0.321)
        if (simple) {
            continue
        }
        for (const s of [-1, 1]) {
            p.rod(0xf1b872, x - 1.401, 0.657, z + s * 0.155, x + 1.401, 0.657, z + s * 0.155, 0.009)
            for (const sign of [-1, 1]) {
                const u = 1.205 * sign
                p.drum(0x5e402e, u, 0.667, z + s * 0.106, 0.021, 0.024, 0.006)
                p.drum(0xac9c70, u, 0.669, z + s * 0.106, 0.014, 0.017, 0.005)
            }
        }
    }
}
function piling(p: Paint, x: number, z: number, simple: boolean) {
    p.drum(0x714128, x, -2, z, 0.168, 0.192, 6.5)
    p.drum(0x145260, x, 0.762, z, 0.171, 0.176, 0.96)
    p.drum(0x483927, x, 0.103, z, 0.178, 0.184, 0.277)
    p.drum(0x294738, x, -0.192, z, 0.186, 0.177, 0.38)
    p.drum(cream, x, 1.229, z, 0.185, 0.185, 0.103)
    p.drum(gold, x, 1.285, z, 0.163, 0.19, 0.064)
    p.drum(0xbb7526, x, 1.318, z, 0.114, 0.115, 0.008)
    for (let j = 0; j <= 102; j += simple ? 7 : 1) {
        const a = j * 2.4 + x + z
        const r = 0.012 + hash(a) * 0.036
        const y = hash(j + x) * 0.56 - 0.36
        p.rock(j % 3 ? 0x988768 : 0xf2d595, x + Math.sin(a) * 0.175, y, z + Math.cos(a) * 0.175, r, r * 1.1, r)
    }
    if (simple) {
        p.drum(0xd7ad70, x, 0.93, z, 0.204, 0.204, 0.165)
        return
    }
    for (let j = 0; j < 144; j++) {
        const a = j * 0.185
        const u = (j + 1) * 0.185
        const y = 0.842 + j * 0.00121
        p.rod(
            j % 3 ? 0xb08051 : 0xe4b878,
            x + Math.cos(a) * 0.188,
            y,
            z + Math.sin(a) * 0.188,
            x + Math.cos(u) * 0.188,
            y + 0.00121,
            z + Math.sin(u) * 0.188,
            0.023,
        )
    }
}
export function posts(simple: boolean) {
    const p = new Paint()
    forTwo(p)
    // The first five planks lift away with the ladder.
    p.box(0xc34523, 0, 0.44, 6.95, 2.84, 0.25, 11.6)
    decking(p, 5, 38, simple)
    for (let i = 0; i <= 4; i++) {
        for (const s of [-1, 1]) {
            const x = s * 1.56
            piling(p, x, i * 3, simple)
            if (i > 0) {
                hemp(p, x, 0.93, i * 3 - 3, x, 0.93, i * 3, 0.026, 0.24, simple ? 4 : 64)
            }
            p.box(0x5e3c31, x * 0.76, 0.17, i * 3, 0.155, 0.27, 2.61)
        }
    }
    return p.geometry()
}
// Sweep a single polished rail from below the rungs to the bolted socket.
// The radial color wash catches sand below and sky above the chrome.
function handrail(p: Paint, x: number) {
    for (let i = -1; i <= 49; i++) {
        const a = (Math.min(48, Math.max(0, i)) * Math.PI) / 48
        const y = i < 0 ? -1.32 : i === 49 ? 0.65 : 1
        for (let j = 0; j < 32; j++) {
            const phase = (Math.PI * j) / 16
            const r = 0.295 + 0.046 * Math.sin(phase)
            const up = Math.sin(a) * Math.sin(phase)
            const c = up < -0.29 ? 0xb09877 : up < 0.04 ? 0x477a8a : 0xbfdde6
            const glint = Math.cos(phase - 0.72) ** 26
            const k = p.positions.length / 3
            const n = j === 31 ? k - 31 : k + 1
            p.vertex(x + Math.cos(phase) * 0.046, y + Math.sin(a) * r, -0.455 - Math.cos(a) * r, c, 0.92 + glint * 0.9)
            if (i >= 0) {
                p.indices.push(k - 32, k, n, k - 32, n, n - 32)
            }
        }
    }
}
export function pier() {
    const p = new Paint()
    p.box(0xb4341f, 0, 0.44, 0.39, 2.84, 0.25, 1.7)
    p.box(0x8c452f, 0, 0.319, 0.39, 2.85, 0.068, 1.709)
    decking(p, 0, 5)
    for (const sign of [-1, 1]) {
        const x = sign * 0.337
        handrail(p, x)
        for (let i = 0; i < 6; i++) {
            const a = (i * Math.PI) / 3
            p.drum(0x84969e, x + 0.067 * Math.sin(a), 0.698, -0.16 + 0.067 * Math.cos(a), 0.008, 0.011, 0.011)
        }
        for (let i = 0; i < 23; i++) {
            p.drum(i % 2 ? 0x0b6379 : 0x20838a, x, 0.772 + i * 0.012, -0.75, 0.054, 0.055, 0.007)
        }
        p.drum(0x496472, x, 0.681, -0.16, 0.082, 0.097, 0.03)
        p.drum(0x157989, x, 0.908, -0.75, 0.053, 0.053, 0.291)
        for (const y of [0.416, 0.639, 0.74, 1.056]) {
            p.drum(0x8d643e, x, y, -0.75, 0.057, 0.057, 0.027)
        }
        p.box(0x594530, x, 0.503, -0.584, 0.078, 0.136, 0.282)
    }
    for (let i = 0; i <= 5; i++) {
        const y = i === 5 ? 0.522 : -1.25 + i * 0.32
        const h = i === 5 ? 0.232 : 0.076
        p.box(i === 5 ? 0xe9dec6 : 0xc2bdbc, 0, y, -0.75, 0.82, h, 0.15)
        for (const s of [-1, 1]) {
            const x = s * 0.262
            p.rod(0x775542, x, y, -0.82, x, y, -0.831, 0.024)
            p.rod(0xc2ba93, x, y, -0.831, x, y, -0.836, 0.017)
            p.rod(0xfdf1d4, -0.414, y + s * (h / 2 - 0.006), -0.823, 0.414, y + s * (h / 2 - 0.006), -0.823, 0.008)
        }
        for (let j = -2; j <= 2; j++) {
            p.rod(0x637478, -0.338, y + h / 2, -0.75 + j * 0.025, 0.338, y + h / 2, -0.75 + j * 0.025, 0.005)
        }
    }
    return p.geometry()
}

export function pen() {
    const p = new Paint()
    p.box(0x00c0d6, -1.22, 0.41, 2.25, 0.78, 0.05, 0.67)
    p.box(0x00c0d6, -1.22, 0.09, 2.55, 0.78, 0.67, 0.045)
    for (let j = 0; j < 3; j++) {
        p.box(cream, -1.22, 0.06 - j * 0.09, 2.58, 0.77, 0.04, 0.021)
    }
    for (const sign of [-1, 1]) {
        const edge = sign * 2.25
        for (const side of [-1, 1]) {
            const z = side * 2.25
            p.box(cream, edge, 0.319, z, 0.51, 0.113, 0.51)
            p.drum(0xde5027, edge, 0.397, z, 0.156, 0.171, 0.066)
            p.drum(ink, edge, 0.454, z, 0.063, 0.061, 0.113)
            p.drum(gold, edge, 0.529, z, 0.087, 0.087, 0.042)
        }
        hemp(p, -2.25, 0.467, edge, 2.25, 0.467, edge, 0.027, 0.091)
        hemp(p, edge, 0.467, -2.25, edge, 0.467, 2.25, 0.027, 0.091)
        for (let j = 0; j < 6; j++) {
            const y = -0.41 - j * 0.613
            p.rod(0x568477, edge, y, -2.25, edge, y, 2.25, 0.014)
            p.rod(0x568477, -2.25, y, edge, 2.25, y, edge, 0.014)
        }
        for (const t of [-0.241, 0.241]) {
            p.rod(0xe2a33a, -2.499, 0.322, edge + t, 2.499, 0.322, edge + t, 0.024)
            p.rod(0xe2a33a, edge + t, 0.322, -2.499, edge + t, 0.322, 2.499, 0.024)
        }
        p.box(red, 0, 0.13, edge, 5, 0.35, 0.5)
        p.box(red, edge, 0.13, 0, 0.5, 0.35, 4)
        for (let i = -4; i <= 4; i++) {
            const x = i * 0.5
            const c = i % 2 === 0 ? cream : gold
            p.box(c, x, 0.34, edge, 0.49, 0.08, 0.49)
            p.box(c, edge, 0.34, x, 0.49, 0.08, 0.49)
            for (const y of [-3.721, -0.11, 0.39]) {
                p.drum(0x95815a, x, y, edge, 0.041, 0.046, 0.058)
                p.drum(0x95815a, edge, y, x, 0.041, 0.046, 0.058)
            }
            p.rod(cream, x, 0.02, edge, x, -3.8, edge, 0.029)
            p.rod(cream, edge, 0.02, x, edge, -3.8, x, 0.029)
        }
        p.box(ink, 0, -3.8, edge, 4.6, 0.07, 0.07)
        p.box(ink, edge, -3.8, 0, 0.07, 0.07, 4.6)
    }
    return p.geometry()
}

function panel(p: Paint, side: number, up: number) {
    const length = up === 1 ? 1 : -1.5
    for (let row = 0; row < 16; row++) {
        const shade = up * side > 0 ? red : gold
        const c = row === 15 || row === 11 || row === 10 ? cream : shade
        for (let i = 0; i <= 12; i++) {
            const k = p.positions.length / 3
            for (const t of [row / 16, (row + 1) / 16]) {
                const x = ((side * i) / 12) * t
                const y = length * (1 - i / 12) * t
                const height = 0.18 * x * x - 0.12 * Math.min(0, y) - 0.14 * Math.sin((i / 12) * Math.PI) * t
                p.vertex(x, y, height, c, 0.89 + 0.11 * Math.sin((i / 12) * Math.PI))
            }
            if (i > 0) {
                p.indices.push(k - 2, k - 1, k, k, k - 1, k + 1)
            }
        }
    }
}
export function kite() {
    const p = new Paint()
    for (const side of [-1, 1]) {
        for (const up of [-1, 1]) {
            panel(p, side, up)
        }
        p.rod(0x7c3f25, 0, 0, 0, side, 0, 0.18, 0.013)
    }
    p.rod(0x7c3f25, 0, -1.5, 0.18, 0, 1, 0, 0.016)
    p.ball(cream, 0, 0, 0.04, 0.081)
    for (let i = 0; i < 8; i++) {
        const x = Math.sin(i * 0.8) * 0.5
        const y = -1.5 - i * 0.35
        p.rod(ink, x, y, 0.18, Math.sin((i + 1) * 0.8) * 0.5, y - 0.35, 0.18, 0.014)
        const c = i % 2 === 0 ? red : gold
        p.tri(c, x - 0.21, y + 0.1, 0.18, x - 0.21, y - 0.12, 0.18, x, y, 0.18)
        p.tri(c, x + 0.21, y + 0.1, 0.18, x + 0.21, y - 0.12, 0.18, x, y, 0.18)
    }
    return p.geometry()
}
export function reel() {
    const p = new Paint()
    p.ball(gold, 0, 0, 0, 0.44)
    p.drum(cream, 0, 0.54, 0, 0.08, 0.08, 0.35)
    p.drum(ink, 0, 0.531, 0, 0.11, 0.14, 0.083)
    for (let j = 0; j < 11; j++) {
        p.drum(j % 3 ? cream : 0xe2bc76, 0, 0.59 + j * 0.013, 0, 0.157, 0.157, 0.014)
    }
    for (const y of [0.574, 0.745]) {
        p.drum(red, 0, y, 0, 0.22, 0.22, 0.039)
    }
    p.rod(ink, 0, 0.74, 0, 0.128, 0.815, 0, 0.021)
    p.drum(0x824522, 0.128, 0.857, 0, 0.033, 0.036, 0.111)
    p.drum(cream, 0, 0.13, 0, 0.423, 0.431, 0.037)
    return p.geometry()
}
