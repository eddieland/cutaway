import { box, paper } from './ink.ts'

// Five bits per row, from the top. Keep the lettering aligned to whole pixels even at fractional arena scales.
const alphabet: Record<string, string> = {
    A: '0e11111f111111',
    B: '1e11111e11111e',
    C: '0f10101010100f',
    D: '1e11111111111e',
    E: '1f10101e10101f',
    F: '1f10101e101010',
    G: '0f10101711110f',
    H: '1111111f111111',
    I: '0e04040404040e',
    J: '0702020212120c',
    K: '11121418141211',
    L: '1010101010101f',
    M: '111b1515111111',
    N: '11191513111111',
    O: '0e11111111110e',
    P: '1e11111e101010',
    Q: '0e11111115120d',
    R: '1e11111e141211',
    S: '0f10100e01011e',
    T: '1f040404040404',
    U: '1111111111110e',
    V: '11111111110a04',
    W: '1111111515150a',
    X: '11110a040a1111',
    Y: '11110a04040404',
    Z: '1f01020408101f',
    '0': '0e11131519110e',
    '1': '040c040404040e',
    '2': '1e01010e10101f',
    '3': '1e01010e01011e',
    '4': '02060a121f0202',
    '5': '1f10101e01011e',
    '6': '0e10101e11110e',
    '7': '1f010204080808',
    '8': '0e11110e11110e',
    '9': '0e11110f01010e',
    '/': '01010204081010',
    '!': '04040404040004',
    '?': '0e110102040004',
    '%': '19190204081313',
    '+': '0004041f040400',
    '-': '0000001f000000',
    '.': '00000000000606',
    '>': '00080402040800',
    '<': '00020408040200',
}

export function lettering(text: string, color = '#fff3ce', size = 3, base = color): HTMLCanvasElement {
    const bold = Math.floor(size * 0.48)
    const g = paper((text.length * 6 - 1) * size + bold, 7 * size)
    for (const [i, ch] of text.toUpperCase().split('').entries()) {
        const glyph = alphabet[ch]
        if (!glyph) {
            continue
        }
        for (let y = 0; y < 7; y++) {
            const row = Number.parseInt(glyph.slice(y * 2, y * 2 + 2), 16)
            for (let x = 0; x < 5; x++) {
                if (row & (16 >> x)) {
                    box(g, y > 3 ? base : color, (i * 6 + x) * size, y * size, size + bold, size)
                }
            }
        }
    }
    return g.canvas
}
