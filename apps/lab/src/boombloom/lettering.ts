import { c, disk, gold, ink, oval, path, push, red } from './ink.ts'

export function daisy(x: number, y: number, s: number, face: boolean): void {
    push(x, y, s)
    for (let k = 0; k < 2; k++) {
        for (let i = 0; i < 8; i++) {
            c.rotate(Math.PI / 4)
            oval(0, -20, 11, 18, red, k ? 0 : 9)
        }
    }
    disk(0, 0, 18, gold, 4)
    if (face) {
        oval(-6, -3, 2.5, 5, ink)
        oval(6, -3, 2.5, 5, ink)
        path('M-5 6 Q0 12 5 6', '', 3)
    }
    c.restore()
}
