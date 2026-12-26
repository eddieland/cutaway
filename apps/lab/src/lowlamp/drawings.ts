/** Stand-in pictures, drawn in code from the one palette. Each draws one frame at 0, 0. SPRITES.md lists them all. */
import { createRng, hashString } from '@cutaway/core'

import { INK } from './palette.ts'
import type { Ink } from './palette.ts'
import type { SpriteName } from './sprites.ts'

type Pen = CanvasRenderingContext2D
type Drawing = (pen: Pen, frame: number) => void

function dot(pen: Pen, ink: Ink, x: number, y: number, w = 1, h = 1): void {
    pen.fillStyle = INK[ink]
    pen.fillRect(x, y, w, h)
}

const isInk = (letter: string): letter is Ink => Object.hasOwn(INK, letter)

/** Rows of letters from the palette; anything else is clear. */
function rows(pen: Pen, picture: readonly string[], x = 0, y = 0): void {
    for (const [dy, row] of picture.entries()) {
        for (let dx = 0; dx < row.length; dx++) {
            const letter = row.charAt(dx)
            if (isInk(letter)) {
                dot(pen, letter, x + dx, y + dy)
            }
        }
    }
}

function disc(pen: Pen, ink: Ink, cx: number, cy: number, r: number): void {
    for (let y = Math.floor(cy - r); y <= cy + r; y++) {
        for (let x = Math.floor(cx - r); x <= cx + r; x++) {
            if (Math.hypot(x + 0.5 - cx, y + 0.5 - cy) <= r) {
                dot(pen, ink, x, y)
            }
        }
    }
}

// ---- the one who digs -----------------------------------------------------------------------------------------------

const HEAD = ['...mmmmm..', '..mmmmmmy.', '.Mmmmmmyw.', '..tttktk..', '..ttttttt.', '..Mttttt..']
const TRUNK = ['.boooooo..', 'bbUUUUUU..', 'bbuUUUUU..', 'bbuuUUUU..', '..uuuuuu..']
const HEAD_BEHIND = ['...mmmmm..', '..mmmmmmm.', '.Mmmmmmmm.', '..MMMMMM..', '..tMMMMt..', '..tttttt..']
const TRUNK_BEHIND = ['.oobbbboo.', '.UbbbbbbU.', '.UbsbbsbU.', '.UbbbbbbU.', '..uuuuuu..']
const STAND = ['..dd..dd..', '..dd..dd..', '..kkk.kkk.']
const STRIDES = [
    ['..dd..dd..', '.dd....dd.', '.kkk...kkk'],
    ['...dddd...', '...dddd...', '...kkkk...'],
    ['..dd..dd..', '..dd...dd.', '.kk....kkk'],
    ['...dddd...', '..dd.dd...', '..kk.kkk..'],
] as const

function hero(pen: Pen, bob: number, legs: readonly string[], behind = false): void {
    rows(pen, legs, 3, 13)
    rows(pen, behind ? TRUNK_BEHIND : TRUNK, 3, 8 + bob)
    rows(pen, behind ? HEAD_BEHIND : HEAD, 3, 2 + bob)
}

const DRILL_DOWN = [
    ['trrrrt', '.mmmm.', '.LLii.', '.iLLL.', '..Li..', '..iL..', '...L..'],
    ['trrrrt', '.mmmm.', '.iLLL.', '.LLii.', '..iL..', '..Li..', '...i..'],
] as const

const heroDrawings = {
    'hero-idle': (pen, frame) => {
        hero(pen, frame, STAND)
        dot(pen, 't', 9, 11 + frame, 2, 1)
    },
    'hero-walk': (pen, frame) => {
        hero(pen, frame % 2, STRIDES[frame] ?? STAND)
        dot(pen, 't', frame < 2 ? 10 : 7, 11, 2, 1)
    },
    'hero-climb': (pen, frame) => {
        rows(
            pen,
            frame === 0 ? ['..dd..dd..', '..kk..dd..', '......kk..'] : ['..dd..dd..', '..dd..kk..', '..kk......'],
            3,
            13,
        )
        rows(pen, TRUNK_BEHIND, 3, 8)
        rows(pen, HEAD_BEHIND, 3, 2)
        dot(pen, 'U', 3, frame === 0 ? 4 : 7, 2, 5)
        dot(pen, 't', 3, frame === 0 ? 3 : 6, 2, 2)
        dot(pen, 'U', 12, frame === 0 ? 7 : 4, 2, 5)
        dot(pen, 't', 12, frame === 0 ? 6 : 3, 2, 2)
    },
    'hero-dig-side': (pen, frame) => {
        hero(pen, 0, STAND)
        rows(
            pen,
            frame === 0
                ? ['LL......', '.iLL....', '..sLL...', '.s..L...', 's.......', 't.......']
                : ['........', '.....L..', '.....LL.', 'tsssssiL', '.....LL.', '.....L..'],
            8,
            frame === 0 ? 3 : 8,
        )
    },
    'hero-dig-down': (pen, frame) => {
        hero(pen, frame, STAND)
        rows(
            pen,
            frame === 0
                ? ['LLLiLL..', 'L..s..L.', '...s....', '...s....', '...t....']
                : ['...t....', '...s....', '...s....', 'L..s..L.', '.LLiLL..'],
            7,
            frame === 0 ? 4 : 11,
        )
    },
    'hero-dig-up': (pen, frame) => {
        hero(pen, 1 - frame, STAND)
        rows(pen, ['.LLiLL..', 'L..s..L.', '...s....', '...s....', '...t....'], 7, frame === 0 ? 5 : 0)
    },
    'hero-drill-side': (pen, frame) => {
        hero(pen, frame, STAND)
        rows(
            pen,
            frame === 0
                ? ['.rr.....', 'rmmLi...', 'tmmLLiL.', 'rmmLi...', '.rr.....']
                : ['.rr.....', 'rmmiL...', 'tmmLiLi.', 'rmmiL...', '.rr.....'],
            8,
            8,
        )
    },
    'hero-drill-down': (pen, frame) => {
        rows(pen, TRUNK, 3, 5 + frame)
        rows(pen, HEAD, 3, -1 + frame)
        rows(pen, DRILL_DOWN[frame] ?? [], 5, 9)
    },
    'hero-drill-up': (pen, frame) => {
        rows(pen, STAND, 3, 13)
        rows(pen, TRUNK, 3, 8)
        rows(pen, HEAD, 3, 4)
        rows(pen, (DRILL_DOWN[frame] ?? []).toReversed(), 5, -1)
        dot(pen, 't', 4, 5, 2, 4)
        dot(pen, 't', 11, 5, 2, 4)
    },
    'hero-out': (pen) => {
        rows(pen, ['..........mmm.', '..uuuuuu.mmmmm', 'dduuuUUUottmmM', 'kduuUUUUotkttM', 'kk.bbbbb..ttt.'], 1, 11)
    },
} as const satisfies Partial<Record<SpriteName, Drawing>>

const HELPER = [
    '.......y........',
    '.......o........',
    '.......w........',
    '.....cccccc.....',
    '....cccccccc....',
    '....rckccckc....',
    '....rccccccc....',
    '.....rccccc.....',
    '....rcccccccc...',
    '....rccccccc....',
]

const helperDrawings = {
    'helper-walk': (pen, frame) => {
        rows(pen, HELPER, 0, 4)
        rows(
            pen,
            frame === 0 ? ['.....rr..rr.....', '.....rr..rr.....'] : ['......rrrr......', '.....rr.rr......'],
            0,
            14,
        )
    },
    'helper-dig': (pen, frame) => {
        rows(pen, HELPER, 0, 4)
        rows(pen, ['.....rr..rr.....', '.....rr..rr.....'], 0, 14)
        rows(pen, frame === 0 ? ['.i', 'c.', 'c.'] : ['...', 'cci', '...'], 12, 10)
    },
} as const satisfies Partial<Record<SpriteName, Drawing>>

// ---- ground ---------------------------------------------------------------------------------------------------------

interface Soil {
    base: Ink
    dark: Ink
    light: Ink
    speck: Ink
    back: Ink
    backDark: Ink
}

const SOILS: readonly Soil[] = [
    { base: 'b', dark: 'd', light: 's', speck: 'r', back: 'd', backDark: 'D' },
    { base: 'u', dark: 'h', light: 'U', speck: 'l', back: 'h', backDark: 'n' },
    { base: 'l', dark: 'e', light: 'L', speck: 'e', back: 'e', backDark: 'n' },
    { base: 'M', dark: 'H', light: 'r', speck: 'H', back: 'H', backDark: 'k' },
    { base: 'I', dark: 'p', light: 'i', speck: 'L', back: 'v', backDark: 'n' },
]

const soilOf = (layer: number): Soil => {
    const soil = SOILS[layer]
    if (soil === undefined) {
        throw new Error(`no layer ${layer}`)
    }
    return soil
}

function brick(pen: Pen, face: Ink, joint: Ink, light: Ink, dark: Ink, frame: number): void {
    dot(pen, joint, 0, 0, 16, 16)
    for (let row = 0; row < 4; row++) {
        const shift = row % 2 === 0 ? 0 : -4
        for (let n = 0; n < 3; n++) {
            const x = shift + n * 8
            dot(pen, face, x, row * 4, 7, 3)
            dot(pen, light, x, row * 4, 7, 1)
            if ((n * 3 + row * 5 + frame * 2) % 5 === 0) {
                dot(pen, dark, x + 1, row * 4 + 1, 5, 2)
            }
        }
    }
}

const ground =
    (layer: number): Drawing =>
    (pen, frame) => {
        const soil = soilOf(layer)
        const rng = createRng(hashString(`ground ${layer} ${frame}`))
        dot(pen, soil.base, 0, 0, 16, 16)
        switch (layer) {
            case 0: {
                for (let n = 0; n < 11; n++) {
                    dot(pen, rng.chance(0.6) ? soil.dark : soil.speck, rng.int(15), rng.int(16), 1 + rng.int(2), 1)
                }
                if (frame % 2 === 0) {
                    const x = 2 + rng.int(9)
                    const y = 3 + rng.int(8)
                    dot(pen, soil.dark, x, y + 1, 4, 2)
                    dot(pen, soil.light, x, y, 3, 2)
                }
                break
            }
            case 1: {
                // Laid down in water: long lines, a little out of level.
                for (let y = 2 + (frame % 2); y < 16; y += 5) {
                    const at = rng.int(8)
                    dot(pen, soil.dark, 0, y, 16, 1)
                    dot(pen, soil.light, at, y - 1, 4 + rng.int(5), 1)
                }
                dot(pen, soil.speck, rng.int(13), rng.int(15), 3, 1)
                break
            }
            case 2: {
                // Plates that split on the slant.
                for (let n = 0; n < 3; n++) {
                    const from = rng.int(16)
                    const top = n * 5 + rng.int(3)
                    for (let x = 0; x < 11; x++) {
                        dot(pen, n % 2 === 0 ? soil.dark : soil.light, (from + x) % 16, (top + (x >> 1)) % 16)
                    }
                }
                break
            }
            case 3: {
                // Columns, with the fire still in the joints.
                for (const x of [0, 5, 11]) {
                    dot(pen, soil.dark, x, 0, 1, 16)
                    dot(pen, soil.light, x + 1, rng.int(6), 1, 5 + rng.int(6))
                    dot(pen, soil.dark, x + 1, rng.int(14), 4, 1)
                }
                dot(pen, 'm', [0, 5, 11][frame % 3] ?? 0, rng.int(10), 1, 4)
                dot(pen, 'c', [5, 11, 0][frame % 3] ?? 0, rng.int(12), 1, 2)
                break
            }
            default: {
                brick(pen, soil.base, soil.dark, soil.light, soil.speck, frame)
            }
        }
    }

const dug =
    (layer: number): Drawing =>
    (pen, frame) => {
        const soil = soilOf(layer)
        const rng = createRng(hashString(`dug ${layer} ${frame}`))
        dot(pen, soil.back, 0, 0, 16, 16)
        if (layer === 4) {
            brick(pen, 'v', 'n', 'v', 'n', frame)
            if (frame === 1) {
                dot(pen, 'p', 3, 0, 10, 16)
                dot(pen, 'I', 4, 0, 2, 16)
                dot(pen, 'v', 10, 0, 3, 16)
                dot(pen, 'n', 7, 0, 1, 16)
            }
            return
        }
        for (let n = 0; n < 7; n++) {
            dot(pen, soil.backDark, rng.int(14), rng.int(15), 2 + rng.int(3), 1 + rng.int(2))
        }
    }

/** One edge of a tile that borders a tunnel, a little uneven. Frames: top, right, bottom, left. */
const rim =
    (layer: number): Drawing =>
    (pen, frame) => {
        const soil = soilOf(layer)
        const rng = createRng(hashString(`rim ${layer} ${frame}`))
        const edge: Ink = frame === 0 ? soil.light : frame === 2 ? soil.dark : soil.dark
        for (let n = 0; n < 16; n++) {
            const deep = layer === 4 ? 1 : rng.chance(0.35) ? 2 : 1
            const [x, y, w, h] =
                frame === 0
                    ? [n, 0, 1, deep]
                    : frame === 1
                      ? [16 - deep, n, deep, 1]
                      : frame === 2
                        ? [n, 16 - deep, 1, deep]
                        : [0, n, deep, 1]
            dot(pen, edge, x, y, w, h)
            if (frame === 0 && rng.chance(0.3)) {
                dot(pen, soil.dark, n, deep)
            }
        }
    }

// ---- ore ------------------------------------------------------------------------------------------------------------

/** Each ore has its own shape, so that it can be told apart without its color. */
const LUMPS: readonly { small: readonly string[]; big: readonly string[] }[] = [
    {
        small: ['.cc.', 'cooc', 'rcoc', '.rr.'],
        big: ['..ccc..', '.cooyc.', 'cooooyc', 'rcooooc', 'rrcoocr', '.rrccr.'],
    },
    {
        small: ['.jJ.', 'jJJj', 'jjJj', '.jj.'],
        big: ['..jJJ..', '.jJJwj.', 'jJJJJwj', 'jjJJJJj', '.jjJJj.', '..jjj..'],
    },
    {
        small: ['..y.', '.oy.', 'oyyo', '.oo.'],
        big: ['...y...', '..yy...', '.oyyy..', 'oyywyo.', 'ooyyyo.', '.oooo..'],
    },
    {
        small: ['.q..', '.qm.', 'mqmM', 'mmmM'],
        big: ['..q....', '..qm.q.', '.mqm.qm', '.mqmmqm', 'mmqmMqm', 'MmmmMMM'],
    },
    {
        small: ['.a..', 'awa.', '.a.a', '..a.'],
        big: ['...a...', '...w...', '.a.w.a.', 'awwwwwa', '.a.w.a.', '...w...', '...a...'],
    },
]

const ore =
    (layer: number): Drawing =>
    (pen, frame) => {
        const lump = LUMPS[layer]
        if (lump === undefined) {
            return
        }
        const { dark } = soilOf(layer)
        const put = (picture: readonly string[], x: number, y: number): void => {
            // A shadow one pixel lower right lifts it off the rock.
            rows(
                pen,
                picture.map((row) => row.replaceAll(/[a-zA-Z]/gu, dark)),
                x + 1,
                y + 1,
            )
            rows(pen, picture, x, y)
        }
        if (frame === 0) {
            put(lump.small, 2, 2)
            put(lump.small, 9, 5)
            put(lump.small, 4, 10)
        } else if (frame === 1) {
            put(lump.big, 1, 1)
            put(lump.big, 8, 8)
            put(lump.small, 10, 2)
            put(lump.small, 2, 10)
        } else {
            rows(pen, lump.big, 5, 16 - lump.big.length)
        }
    }

// ---- things ---------------------------------------------------------------------------------------------------------

const OLD_LAMP = [
    '......kIIk......',
    '.....kIiiIk.....',
    '....kIIIIIIk....',
    '....k......k....',
    '....k......k....',
    '....k......k....',
    '....k......k....',
    '....k......k....',
    '....kIIIIIIk....',
    '.....kIiIIk.....',
    '......kIIk......',
    '......kiIk......',
    '.......iI.......',
    '.......iI.......',
    '......kIIk......',
    '.......iI.......',
    '.......iI.......',
    '.......iI.......',
    '.......iI.......',
    '......kIIk......',
    '.......iI.......',
    '.......iI.......',
    '.......iI.......',
    '......kIIk......',
    '.....kIiIIk.....',
    '....kIiIIIIk....',
    '...kIIIIIIIIk...',
]

function greatLamp(pen: Pen, frame: number): void {
    const lit = frame > 0
    // Steps, a shaft, a gallery, a glass house and its roof: a tower for a light, all of it below ground.
    for (let n = 0; n < 4; n++) {
        dot(pen, n % 2 === 0 ? 'I' : 'i', 6 + n * 4, 108 - n * 4, 68 - n * 8, 4)
        dot(pen, 'p', 6 + n * 4, 111 - n * 4, 68 - n * 8, 1)
    }
    for (let y = 52; y < 96; y++) {
        const half = 13 + Math.floor((y - 52) / 9)
        dot(pen, 'I', 40 - half, y, half * 2, 1)
        dot(pen, 'i', 40 - half + 2, y, 4, 1)
        dot(pen, 'p', 40 + half - 5, y, 5, 1)
        if (y % 6 === 0) {
            dot(pen, 'p', 40 - half, y, half * 2, 1)
        }
        if ((y >> 3) % 3 === 1) {
            dot(pen, 'r', 40 - half, y, half * 2 - 5, 1)
        }
    }
    dot(pen, 'n', 36, 80, 8, 16)
    dot(pen, lit ? 'y' : 'k', 37, 81, 6, 15)
    dot(pen, 'i', 20, 48, 40, 2)
    dot(pen, 'I', 22, 50, 36, 3)
    for (let x = 21; x < 60; x += 4) {
        dot(pen, 'L', x, 42, 1, 6)
    }
    dot(pen, 'L', 20, 42, 40, 1)
    dot(pen, lit ? 'o' : 'h', 26, 16, 28, 32)
    if (lit) {
        dot(pen, 'y', 28, 18, 24, 28)
        disc(pen, 'w', 40, 32, frame === 1 ? 10 : 9)
    } else {
        disc(pen, 'u', 40, 32, 8)
        disc(pen, 'U', 38, 30, 4)
        dot(pen, 'a', 36, 27, 2, 2)
    }
    for (const x of [26, 33, 46, 53]) {
        dot(pen, 'l', x, 16, 1, 32)
    }
    for (let y = 0; y < 13; y++) {
        const half = 3 + Math.floor(y * 1.15)
        dot(pen, 'r', 40 - half, 4 + y, half * 2, 1)
        dot(pen, 'c', 40 - half + 1, 4 + y, Math.max(1, half - 4), 1)
    }
    dot(pen, 'i', 39, 0, 2, 5)
}

function tent(pen: Pen): void {
    for (let y = 0; y < 38; y++) {
        const half = Math.round(2 + y * 0.72)
        dot(pen, 'r', 30 - half, 9 + y, half * 2, 1)
        dot(pen, 'c', 30 - half, 9 + y, half, 1)
        // The way in, with a light behind it.
        const gap = Math.max(0, Math.round((y - 10) * 0.32))
        dot(pen, 'o', 30 - gap, 9 + y, gap * 2, 1)
        dot(pen, 'y', 30 - Math.floor(gap / 2), 9 + y, gap, 1)
        if (y % 9 === 8) {
            dot(pen, 'M', 30, 9 + y, half, 1)
        }
    }
    dot(pen, 'd', 29, 4, 2, 8)
    dot(pen, 'o', 31, 4, 6, 1)
    dot(pen, 'm', 31, 5, 8, 2)
    dot(pen, 'M', 31, 7, 5, 1)
    dot(pen, 'd', 2, 46, 58, 1)
    // A crate and a spare lamp.
    dot(pen, 'b', 54, 37, 9, 10)
    dot(pen, 's', 54, 37, 9, 1)
    dot(pen, 'd', 58, 38, 1, 9)
    dot(pen, 'y', 56, 33, 3, 3)
    dot(pen, 'k', 56, 32, 3, 1)
    dot(pen, 'k', 56, 36, 3, 1)
}

const thingDrawings = {
    grass: (pen, frame) => {
        const rng = createRng(hashString(`grass ${frame}`))
        for (let x = 0; x < 16; x++) {
            const deep = 2 + rng.int(3)
            dot(pen, 'g', x, 0, 1, deep)
            dot(pen, 'G', x, 0, 1, rng.chance(0.6) ? 1 : 2)
        }
    },
    sand: (pen, frame) => {
        const rng = createRng(hashString(`sand ${frame}`))
        dot(pen, 's', 0, 0, 16, 16)
        for (let n = 0; n < 20; n++) {
            dot(pen, rng.chance(0.55) ? 't' : 'c', rng.int(16), rng.int(16))
        }
        for (let x = 0; x < 16; x++) {
            dot(pen, 't', x, Math.round(5 + Math.sin(x * 0.8 + frame * 2)))
            dot(pen, 't', x, Math.round(12 + Math.sin(x * 0.8 + 2 + frame * 2)))
        }
    },
    boulder: (pen) => {
        disc(pen, 'k', 8, 8.5, 7.4)
        disc(pen, 'I', 8, 8, 6.6)
        disc(pen, 'i', 6.5, 6, 3.6)
        dot(pen, 'L', 10, 10, 3, 2)
        dot(pen, 'p', 7, 12, 5, 1)
        dot(pen, 'p', 11, 6, 1, 4)
    },
    gas: (pen, frame) => {
        ground(2)(pen, 1)
        disc(pen, 'e', 8, 8, 6.5)
        disc(pen, 'g', 8, 8, frame === 0 ? 5 : 5.6)
        disc(pen, 'G', 7, 7, frame === 0 ? 2.4 : 3.2)
        dot(pen, 'w', 6, 5)
        for (const [x, y] of [
            [1, 2],
            [13, 1],
            [2, 13],
            [14, 12],
        ] as const) {
            dot(pen, 'G', x, y, 1, 2)
        }
    },
    'ore-1': ore(0),
    'ore-2': ore(1),
    'ore-3': ore(2),
    'ore-4': ore(3),
    'ore-5': ore(4),
    cracks: (pen, frame) => {
        // Thin lines that start apart from each other and reach the edges in the end, so that they read as rock.
        const rng = createRng(77)
        const lines = [
            [7, 7, -0.9, -0.5],
            [8, 7, 0.4, -1],
            [8, 8, 1, 0.35],
            [7, 9, -0.35, 0.9],
            [11, 10, 0.3, 1],
        ] as const
        for (const [fromX, fromY, dx, dy] of lines.slice(0, 3 + frame)) {
            for (let i = 0; i < 3 + frame * 3; i++) {
                const x = Math.round(fromX + dx * i + (rng.next() - 0.5) * 1.1)
                const y = Math.round(fromY + dy * i + (rng.next() - 0.5) * 1.1)
                if (x >= 0 && y >= 0 && x < 16 && y < 16) {
                    dot(pen, 'n', x, y)
                }
            }
        }
    },
    water: (pen, frame) => {
        dot(pen, 'u', 0, 0, 16, 16)
        for (let x = 0; x < 16; x++) {
            const wave = (x + frame * 4) % 8 < 4 ? 0 : 1
            pen.clearRect(x, 0, 1, wave)
            dot(pen, 'a', x, wave)
            dot(pen, 'U', x, wave + 1)
        }
        dot(pen, 'U', 3 + frame * 3, 7, 4, 1)
        dot(pen, 'U', 10 - frame * 2, 12, 3, 1)
    },
    rope: (pen) => {
        for (let y = 0; y < 16; y++) {
            dot(pen, y % 4 < 2 ? 's' : 'b', 7 + ((y >> 1) % 2), y)
            dot(pen, y % 4 < 2 ? 'b' : 's', 8 - ((y >> 1) % 2), y)
        }
        dot(pen, 'd', 5, 3, 6, 1)
        dot(pen, 'd', 5, 11, 6, 1)
    },
    bomb: (pen, frame) => {
        disc(pen, 'k', 8, 10, 5.6)
        disc(pen, 'e', 8, 10, 4.6)
        dot(pen, 'L', 6, 7, 2, 2)
        dot(pen, 's', 10, 4, 1, 2)
        dot(pen, 's', 11, 3)
        dot(pen, frame === 0 ? 'y' : 'm', 12, 2)
        dot(pen, frame === 0 ? 'o' : 'y', 12, 1)
        dot(pen, 'q', frame === 0 ? 13 : 11, 1)
    },
    balloon: (pen, frame) => {
        disc(pen, 'c', 8, 9, 7)
        disc(pen, 'o', 7, 8, 5)
        dot(pen, 'y', 5, 5, 3, 3)
        dot(pen, 'c', 5, 15, 6, 2)
        dot(pen, frame === 0 ? 'y' : 'w', 7, 17, 2, 2)
        dot(pen, 'b', 5, 18, 1, 5)
        dot(pen, 'b', 10, 18, 1, 5)
        dot(pen, 'b', 4, 23, 8, 6)
        dot(pen, 's', 4, 23, 8, 1)
    },
    'lost-bag': (pen) => {
        rows(
            pen,
            [
                '....ss....',
                '...s..s...',
                '..bbbbbb..',
                '.bsbbbbbb.',
                '.bbbooobb.',
                'bbbbobobbb',
                'bbbbbbbbbb',
                '.dddddddd.',
            ],
            3,
            8,
        )
    },
    'old-lamp': (pen, frame) => {
        rows(pen, OLD_LAMP, 0, 5)
        dot(pen, frame === 0 ? 'h' : 'o', 5, 8, 6, 5)
        if (frame === 0) {
            dot(pen, 'u', 7, 10, 2, 3)
        } else {
            dot(pen, 'y', 6, frame === 1 ? 8 : 9, 4, 5)
            dot(pen, 'w', 7, frame === 1 ? 10 : 9, 2, 3)
        }
    },
    seal: (pen) => {
        dot(pen, 'c', 0, 0, 16, 16)
        dot(pen, 'o', 0, 0, 16, 1)
        dot(pen, 'r', 0, 15, 16, 1)
        dot(pen, 'r', 0, 7, 16, 1)
        for (const [x, y] of [
            [3, 3],
            [12, 3],
            [3, 11],
            [12, 11],
        ] as const) {
            dot(pen, 'y', x, y)
            dot(pen, 'r', x, y + 1)
        }
        disc(pen, 'n', 8, 8, 2.4)
    },
    'great-lamp': greatLamp,
    tent,
    fire: (pen, frame) => {
        dot(pen, 'd', 3, 14, 10, 2)
        dot(pen, 'b', 4, 13, 4, 1)
        const lean = [0, 1, -1][frame] ?? 0
        rows(pen, ['...m....', '..mo.m..', '..moomm.', '.mooyom.', '.moyyom.', '..mywm..'], 4 + lean, 7)
    },
    winch: (pen, frame) => {
        for (let y = 0; y < 26; y++) {
            dot(pen, 'b', 4 + Math.floor(y / 6), 6 + (25 - y), 2, 1)
            dot(pen, 'b', 26 - Math.floor(y / 6), 6 + (25 - y), 2, 1)
        }
        dot(pen, 's', 4, 6, 24, 3)
        dot(pen, 'd', 4, 9, 24, 1)
        disc(pen, 'd', 16, 11, 5)
        disc(pen, 'L', 16, 11, 4)
        dot(pen, 'e', frame === 0 ? 13 : 15, frame === 0 ? 10 : 8, frame === 0 ? 6 : 2, frame === 0 ? 2 : 6)
        dot(pen, 's', 16, 15, 1, 17)
    },
    tree: (pen, frame) => {
        const rng = createRng(hashString(`tree ${frame}`))
        const branch = (x0: number, y0: number, dx: number, length: number, thick: number): void => {
            let x = x0
            for (let n = 0; n < length; n++) {
                dot(pen, 'n', Math.round(x), y0 - n, thick, 1)
                x += dx + (rng.next() - 0.5) * 0.7
                if (n > length * 0.35 && thick > 1 && rng.chance(0.28)) {
                    branch(x, y0 - n, dx + (rng.chance(0.5) ? 0.8 : -0.8), Math.round((length - n) * 0.55), thick - 1)
                }
            }
        }
        branch(14, 63, frame === 0 ? 0.08 : -0.06, 46 - frame * 12, 3)
    },
    'icon-pick': (pen) => {
        rows(
            pen,
            [
                '....LLLLL.......',
                '..LLiiiiLLL.....',
                '.........LLL....',
                '........ssLLL...',
                '.......ss..LL...',
                '......ss...iL...',
                '.....ss....iL...',
                '....ss.....iL...',
                '...ss.......L...',
                '..ss........L...',
                '.ss.............',
                '.s..............',
            ],
            1,
            2,
        )
    },
    'icon-bag': (pen) => {
        rows(
            pen,
            [
                '.....ssss.....',
                '....s....s....',
                '...bbbbbbbb...',
                '..bssssssssb..',
                '.bbbbbbbbbbbb.',
                '.bbbbbyybbbbb.',
                '.bsbbbyybbbbb.',
                '.bsbbbbbbbbbb.',
                '.bsbbbbbbbbdb.',
                '.bbbbbbbbbddb.',
                '..dddddddddd..',
            ],
            1,
            3,
        )
    },
    'icon-lamp': (pen) => {
        rows(
            pen,
            [
                '....LLLL....',
                '...L....L...',
                '...LLLLLL...',
                '..LLiiiiLL..',
                '...oyyyyo...',
                '...yywwyy...',
                '...yywwyy...',
                '...yywwyy...',
                '...oyyyyo...',
                '..LLiiiiLL..',
                '..LLLLLLLL..',
            ],
            2,
            2,
        )
    },
    'icon-feet': (pen) => {
        const boot = ['.rrrr.', '.bbbb.', '.bbbs.', '.bbbs.', '.bbbbb', '.bbbbbb', '.dddddd']
        rows(pen, boot, 0, 2)
        rows(pen, boot, 7, 6)
    },
    'icon-way': (pen) => {
        for (let n = 0; n < 3; n++) {
            dot(pen, 's', 3, 3 + n * 4, 10, 3)
            dot(pen, 'b', 3, 5 + n * 4, 10, 1)
            for (let x = 4; x < 13; x += 3) {
                dot(pen, 'd', x, 3 + n * 4, 1, 3)
            }
        }
        dot(pen, 's', 12, 2, 2, 12)
        dot(pen, 'L', 11, 13, 4, 2)
    },
    'icon-bomb': (pen) => {
        thingDrawings.bomb(pen, 0)
    },
    'icon-help': (pen) => {
        rows(pen, HELPER, 0, 3)
        rows(pen, ['.....rr..rr.....'], 0, 13)
    },
    'icon-coin': (pen) => {
        disc(pen, 'c', 8, 8.5, 6)
        disc(pen, 'o', 8, 8, 6)
        disc(pen, 'y', 7.5, 7.5, 4.4)
        dot(pen, 'c', 7, 5, 2, 6)
        dot(pen, 'w', 5, 5, 1, 2)
    },
} as const satisfies Partial<Record<SpriteName, Drawing>>

export const DRAWINGS: Readonly<Record<SpriteName, Drawing>> = {
    ...heroDrawings,
    ...helperDrawings,
    ...thingDrawings,
    'ground-1': ground(0),
    'ground-2': ground(1),
    'ground-3': ground(2),
    'ground-4': ground(3),
    'ground-5': ground(4),
    'dug-1': dug(0),
    'dug-2': dug(1),
    'dug-3': dug(2),
    'dug-4': dug(3),
    'dug-5': dug(4),
    'rim-1': rim(0),
    'rim-2': rim(1),
    'rim-3': rim(2),
    'rim-4': rim(3),
    'rim-5': rim(4),
}
