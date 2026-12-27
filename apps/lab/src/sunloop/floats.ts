import { cove } from './hatch.ts'
import { forTwo } from './holiday.ts'
import { Paint, cream, ink, red, gold } from './paint.ts'

export function posts() {
    const p = new Paint()
    forTwo(p)
    cove(p)
    // The first five planks lift away with the ladder.
    p.box(red, 0, 0.44, 6.95, 2.84, 0.25, 11.6)
    for (let i = 5; i < 38; i++) {
        p.box(i % 2 === 0 ? 0xf8be7a : 0xf7cf87, 0, 0.61, i * 0.34 - 0.29, 2.81, 0.11, 0.326)
    }
    for (let i = 0; i <= 4; i++) {
        for (const j of [-1, 1]) {
            p.drum(ink, j * 1.56, -2, i * 3, 0.165, 0.195, 6.5)
            p.drum(gold, j * 1.56, 1.25, i * 3, 0.19, 0.19, 0.12)
        }
    }
    return p.geometry()
}
export function pier() {
    const p = new Paint()
    p.box(red, 0, 0.44, 0.39, 2.84, 0.25, 1.7)
    for (let i = 0; i < 5; i++) {
        p.box(i % 2 === 0 ? 0xf8be7a : 0xf7cf87, 0, 0.61, i * 0.34 - 0.29, 2.81, 0.11, 0.326)
    }
    for (const j of [-1, 1]) {
        p.rod(cream, j * 0.39, -1.32, -0.75, j * 0.39, 1.15, -0.75, 0.045)
        p.rod(cream, j * 0.39, 1.15, -0.75, j * 0.39, 1.15, -0.16, 0.045)
        p.rod(cream, j * 0.39, 1.15, -0.16, j * 0.39, 0.62, -0.16, 0.045)
    }
    p.box(cream, 0, 0.522, -0.75, 0.82, 0.232, 0.15)
    for (let i = 0; i < 5; i++) {
        p.box(cream, 0, -1.25 + i * 0.32, -0.75, 0.82, 0.085, 0.15)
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
        p.box(red, 0, 0.13, edge, 5, 0.35, 0.5)
        p.box(red, edge, 0.13, 0, 0.5, 0.35, 4)
        for (let i = -4; i <= 4; i++) {
            const x = i * 0.5
            const c = i % 2 === 0 ? cream : gold
            p.box(c, x, 0.34, edge, 0.49, 0.08, 0.49)
            p.box(c, edge, 0.34, x, 0.49, 0.08, 0.49)
            p.rod(cream, x, 0.02, edge, x, -3.8, edge, 0.029)
            p.rod(cream, edge, 0.02, x, edge, -3.8, x, 0.029)
        }
        p.box(ink, 0, -3.8, edge, 4.6, 0.07, 0.07)
        p.box(ink, edge, -3.8, 0, 0.07, 0.07, 4.6)
    }
    return p.geometry()
}

export function kite() {
    const p = new Paint()
    for (const side of [-1, 1]) {
        for (const up of [-1, 1]) {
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
                    if (i > 0) p.indices.push(k - 2, k - 1, k, k, k - 1, k + 1)
                }
            }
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
    p.drum(red, 0, 0.69, 0, 0.21, 0.21, 0.16)
    return p.geometry()
}
