import { black, c, path, push } from './ink.ts'

// The two rows share a baseline but have different widths of type.
function block(letter: string, x: number, angle: number) {
    push(x, 0, 1, angle)
    switch (letter) {
        case 'B': {
            path(
                'M-47 -63L16 -69L42 -55L44 -16L30 -3L46 7L43 52L20 64L-45 67Z' +
                    'M-9 -42V-11L7 -17L6 -43ZM-9 10V42L9 37L8 12Z',
                black,
            )
            break
        }
        case 'M': {
            path('M-54 67L-51 -64L-21 -68L0 -21L20 -67L54 -62L52 67L19 62L19 11L-1 47L-20 9L-20 64Z', black)
            break
        }
        case 'L': {
            path('M-37 -64L3 -69L-3 31L34 25L36 63L-39 66Z', black)
            break
        }
        default: {
            path('M-47 -39L-29 -63L20 -69L45 -48L47 40L26 63L-19 67L-44 51ZM-11 -33L7 -41L12 33L-6 41Z', black)
        }
    }
    c.restore()
}

export function printTitle(x: number, y: number, scale: number) {
    push(x, y, scale, -0.052)
    c.transform(1, 0, -0.075, 1, 0, 0)
    push(0, -72)
    c.scale(1.19, 1)
    block('B', -159, -0.014)
    block('O', -57, 0.017)
    block('O', 45, -0.031)
    block('M', 153, 0.009)
    c.restore()
    push(0, 70)
    block('B', -196, -0.012)
    block('L', -103, 0.024)
    block('O', -12, 0.012)
    block('O', 90, -0.021)
    block('M', 197, 0.039)
    c.restore()
    c.restore()
}

// A condensed alphabet, cut on a 10 by 16 grid.
const shapes: Record<string, string> = {
    A: 'M0 16L2 0H8L10 16H6L5.7 12H4L3.7 16ZM4 9H6L5 2Z',
    B: 'M0 0H8L10 2V6L8 8L10 9V14L8 16H0ZM4 3V7L6 6V3ZM4 9V13H6V9Z',
    C: 'M10 6H6V3L4 4V13H6V10H10V14L8 16H2L0 14V2L3 0H8L10 2Z',
    D: 'M0 0H7L10 3V13L7 16H0ZM4 3V13L6 12V4Z',
    E: 'M0 0H10V3H4V6H9V9H4V13H10L9 16H0Z',
    F: 'M0 0H10L9 3H4V7H9V10H4V16H0Z',
    G: 'M10 5H6V3L4 4V13H6V10H5V7H10V16H2L0 13V2L3 0H8L10 2Z',
    H: 'M0 0H4V6H6V0H10V16H6V10H4V16H0Z',
    I: 'M2 0H8L7 16H3Z',
    J: 'M2 0H10V13L7 16H2L0 14V9H4V13L6 12V3H2Z',
    K: 'M0 0H4V6L7 0H11L7 7L11 16H6L4 10V16H0Z',
    L: 'M0 0H4V13L10 12V16H0Z',
    M: 'M0 16V0H3L5 6L7 0H11V16H8V7L5 13L3 7V16Z',
    N: 'M0 16V0H3L7 8V0H10V16H7L3 8V16Z',
    O: 'M0 2L3 0H8L10 2V14L8 16H2L0 14ZM4 4L4 13L6 12V3Z',
    P: 'M0 0H8L10 2V8L8 10H4V16H0ZM4 3V7H6V3Z',
    Q: 'M0 2L3 0H8L10 2V13L11 17L7 16H2L0 14ZM4 4V13L6 12V3Z',
    R: 'M0 0H8L10 2V7L8 9L11 16H6L4 10V16H0ZM4 3V7L6 6V3Z',
    S: 'M10 5H6V3H4V6L10 8V14L8 16H2L0 14V11H4V13H6V10L0 8V2L2 0H8L10 2Z',
    T: 'M0 0H10V4H7V16H3V4H0Z',
    U: 'M0 0H4V13L6 12V0H10V13L8 16H2L0 14Z',
    V: 'M0 0H4L5 11L7 0H11L8 16H3Z',
    W: 'M0 0H3L4 10L6 3L8 10V0H11L10 16H7L5 11L4 16H1Z',
    X: 'M0 0H4L5 5L7 0H11L7 8L11 16H7L5 11L3 16H0L3 8Z',
    Y: 'M0 0H4L5 6L7 0H11L7 10V16H3V10Z',
    Z: 'M0 0H10V3L4 13H10V16H0V12L6 3H0Z',
    '0': 'M0 2L3 0H8L10 2V14L8 16H2L0 14ZM4 4V13L6 12V3Z',
    '1': 'M1 3L5 0H8V16H3V5H1Z',
    '2': 'M0 6V2L2 0H8L10 2V8L4 12V13H10V16H0V10L6 6V3H4V6Z',
    '3': 'M0 5V2L2 0H8L10 2V6L8 8L10 10V14L8 16H2L0 14V11H4V13H6V9H3V6H6V3H4V5Z',
    '4': 'M0 0H4V9H6V4H10V16H6V12H0Z',
    '5': 'M0 0H10V3H4V6H8L10 8V14L8 16H2L0 14V11H4V13H6V9H0Z',
    '6': 'M0 2L2 0H10V3H4V6H8L10 8V14L8 16H2L0 14ZM4 9V13H6V9Z',
    '7': 'M0 0H10V3L6 16H2L6 3H0Z',
    '8': 'M0 2L2 0H8L10 2V6L8 8L10 10V14L8 16H2L0 14V10L2 8L0 6ZM4 3V6H6V3ZM4 10V13H6V10Z',
    '9': 'M0 2L2 0H8L10 2V14L8 16H0V13H6V10H2L0 8ZM4 3V7H6V3Z',
    '!': 'M2 0H8L7 11H3ZM3 13H7V16H3Z',
    '/': 'M0 16L7 0H10L3 16Z',
    '+': 'M0 6H4V2H7V6H11V10H7V14H4V10H0Z',
    '-': 'M0 6H10V10H0Z',
    '×': 'M0 4L3 2L5 6L8 2L11 4L7 8L11 12L8 14L5 10L3 14L0 12L3 8Z',
}
const titles = new Map<string, string>()

export function print(value: string, x: number, y: number, height: number, fill = black) {
    let label = titles.get(value)
    if (!label) {
        label = value.toUpperCase()
        titles.set(value, label)
    }
    push(x, y, height / 16)
    c.transform(0.93, -0.009, -0.047, 1, 0, 0)
    c.translate(1 - label.length * 6, -8)
    for (let i = 0; i < label.length; i++) {
        const d = shapes[label.charAt(i)]
        if (d) {
            path(d, fill)
        }
        c.translate(12, 0)
    }
    c.restore()
}

// Use exactly the same cuts for the drum faces, the beat strip and the order guide.
// The peak, pennant, diamond and cross must still read when all the paper is white.
export const cuts = [
    'M-50 47L-35 0L-9 -50L8 -49L32 -8L49 49L-15 46Z',
    'M-49 -40L49 -46L33 -4L50 45L-47 40Z',
    'M-50 -5L3 -50L50 1L-4 50Z',
    'M-22 -50L26 -47L23 -25L50 -25L47 23L25 22L23 50L-24 47L-22 22L-50 24L-48 -22L-24 -23Z',
]

// Keep the full rectangular buttons and their labels for fingers, keys and assistive technology.
export function cutButtons() {
    const ns = 'http://www.w3.org/2000/svg'
    for (const [i, button] of document.querySelectorAll('#pads button').entries()) {
        const face = document.createElementNS(ns, 'svg')
        face.setAttribute('viewBox', '-50 -50 100 100')
        face.setAttribute('preserveAspectRatio', 'none')
        face.setAttribute('class', 'face')
        face.setAttribute('aria-hidden', 'true')
        const cut = document.createElementNS(ns, 'path')
        cut.setAttribute('d', cuts[i] ?? '')
        face.append(cut)
        button.append(face)
    }
    for (const button of document.querySelectorAll('#pads button, #play')) {
        const value = button.textContent.trim().toUpperCase()
        const stamp = document.createElementNS(ns, 'svg')
        stamp.setAttribute('class', 'stamp')
        stamp.setAttribute('viewBox', `0 0 ${value.length * 12} 16`)
        stamp.setAttribute('aria-hidden', 'true')
        for (let i = 0; i < value.length; i++) {
            const glyph = document.createElementNS(ns, 'path')
            glyph.setAttribute('d', shapes[value.charAt(i)] ?? '')
            glyph.setAttribute('transform', `translate(${i * 12 + 1} 0)`)
            stamp.append(glyph)
        }
        button.append(stamp)
    }
}
