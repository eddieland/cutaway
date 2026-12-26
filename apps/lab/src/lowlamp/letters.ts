/** A few letters three pixels wide, for words inside the picture. */
import { INK } from './palette.ts'
import type { Ink } from './palette.ts'

/** Five rows of three bits for each letter, a digit from 0 to 7 to a row. */
const SHAPES: Readonly<Record<string, string>> = {
    '0': '75557',
    '1': '26227',
    '2': '71747',
    '3': '71717',
    '4': '55711',
    '5': '74717',
    '6': '74757',
    '7': '71122',
    '8': '75757',
    '9': '75717',
    '+': '02720',
    '-': '00700',
    ' ': '00000',
    m: '05755',
}

export function wordWidth(text: string): number {
    return text.length * 4 - 1
}

function writeLetter(pen: CanvasRenderingContext2D, shape: string, x: number, y: number): void {
    for (let n = 0; n < 15; n++) {
        const row = Math.floor(n / 3)
        if ((Number(shape.charAt(row)) & (4 >> (n % 3))) !== 0) {
            pen.fillRect(x + (n % 3), y + row, 1, 1)
        }
    }
}

export function writeWord(pen: CanvasRenderingContext2D, text: string, x: number, y: number, ink: Ink): void {
    // Its shadow first, one pixel lower right.
    for (const shift of [1, 0]) {
        pen.fillStyle = shift === 1 ? INK.k : INK[ink]
        for (let n = 0; n < text.length; n++) {
            writeLetter(pen, SHAPES[text.charAt(n)] ?? '00000', x + n * 4 + shift, y + shift)
        }
    }
}
