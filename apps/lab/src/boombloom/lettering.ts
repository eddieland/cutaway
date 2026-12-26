import { c, cream, disk, gold, green, ink, oval, path, push, red, spark } from './ink.ts'

const b = 'M-53 -69 C52 -89 74 -39 35 -8 C86 13 57 82 -51 69 Z M-9 -36Q22 -39 -8 -16Z M-7 11Q27 23 -7 34Z'
const o = 'M-61 0C-65 -101 61 -103 61 -3 C69 93 -61 101 -61 0 Z M-12 -2C-10 -44 12 -44 12 -1C13 39 -12 40 -12 -2Z'
const m = 'M-75 65L-61 -70L-15 -73L2 -29L23 -71L66 -65L74 68L24 71L25 13L-1 58L-25 12L-24 67Z'
const l = 'M-45 -69L5 -72L3 21L46 19L43 67L-44 70Z'
function letter(d: string, x: number, y: number, r: number, layer: number): void {
    push(x, y, 1, r)
    if (layer === 0) {
        c.translate(0, 14)
        path(d, ink, 28)
    } else if (layer === 1) {
        path(d, ink, 27)
    } else if (layer === 2) {
        c.translate(0, 7)
        path(d, '#f95038', 10)
    } else {
        path(d, cream, 5)
    }
    c.restore()
}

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

export function title(y: number, s: number): void {
    push(720, y, s, -0.045)
    // Print each pass across the full word, so the shadows and key line join.
    push(0, -77, 1.13)
    for (let i = 0; i < 4; i++) {
        letter(b, -182, 11, -0.16, i)
        letter(o, -64, -4, -0.07, i)
        letter(o, 58, -6, 0.06, i)
        letter(m, 193, 6, 0.14, i)
    }
    c.restore()
    for (let i = 0; i < 4; i++) {
        letter(b, -243, 64, -0.15, i)
        letter(l, -143, 65, -0.06, i)
        letter(o, -36, 64, 0.02, i)
        letter(o, 82, 68, 0.12, i)
        letter(m, 217, 86, 0.22, i)
    }
    push(0, -166, 1)
    path('M2 2 Q-74 12 -88 -44 Q-19 -54 2 2Z M4 5Q32 -61 86 -32 Q66 12 4 5Z', green, 8)
    path('M-54 -27L-13 -5 M12 -3L50 -22', '', 5)
    daisy(0, -17, 1.12, true)
    c.restore()
    path('M-338 -74L-399 -116L-407 -86L-350 -61 M-334 -14 L-402 2L-391 20Z', ink)
    path('M341 -66L401 -99L404 -68L343 -52 M348 -5L394 17L407 -1Z', ink)
    spark(-309, -164, 1.4)
    spark(339, -133, 1.8)
    spark(-342, 110, 1.2)
    spark(322, 130, 1.4)
    c.restore()
}
