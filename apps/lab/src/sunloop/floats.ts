import { Paint, cream, ink, red, gold } from './paint.ts'

export function posts() {
    const p = new Paint()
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
    p.box(red, 0, 0.44, 6, 2.84, 0.25, 13)
    for (let i = 0; i < 38; i++) {
        p.box(i % 2 === 0 ? 0xf8be7a : 0xf7cf87, 0, 0.61, i * 0.34 - 0.29, 2.81, 0.11, 0.326)
    }
    for (const j of [-1, 1]) {
        p.rod(cream, j * 0.39, -1.32, -0.75, j * 0.39, 1.15, -0.75, 0.045)
        p.rod(cream, j * 0.39, 1.15, -0.75, j * 0.39, 1.15, -0.16, 0.045)
        p.rod(cream, j * 0.39, 1.15, -0.16, j * 0.39, 0.62, -0.16, 0.045)
    }
    for (let i = 0; i < 6; i++) {
        p.box(cream, 0, -1.25 + i * 0.32, -0.75, 0.82, 0.085, 0.15)
    }
    return p.geometry()
}
