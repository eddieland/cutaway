import { TAU, dice } from './mesh.ts'

// Seven rows of five bits per letter. Small caps for cast brass and signboards.
const alphabet = [
    [14, 17, 17, 31, 17, 17, 17],
    [30, 9, 9, 14, 9, 9, 30],
    [15, 17, 16, 16, 16, 17, 14],
    [30, 9, 9, 9, 9, 9, 30],
    [31, 17, 16, 30, 16, 17, 31],
    [31, 17, 16, 30, 16, 16, 24],
    [14, 17, 16, 23, 17, 17, 15],
    [17, 17, 17, 31, 17, 17, 17],
    [14, 4, 4, 4, 4, 4, 14],
    [7, 2, 2, 2, 2, 18, 12],
    [17, 18, 20, 24, 20, 18, 17],
    [24, 16, 16, 16, 16, 17, 31],
    [17, 27, 21, 21, 17, 17, 17],
    [17, 25, 25, 21, 19, 19, 17],
    [14, 17, 17, 17, 17, 17, 14],
    [30, 17, 17, 30, 16, 16, 24],
    [14, 17, 17, 17, 21, 18, 13],
    [30, 17, 17, 30, 20, 18, 17],
    [15, 17, 16, 14, 1, 17, 30],
    [31, 21, 4, 4, 4, 4, 14],
    [17, 17, 17, 17, 17, 17, 14],
    [17, 17, 17, 17, 10, 10, 4],
    [17, 17, 17, 21, 21, 27, 17],
    [17, 17, 10, 4, 10, 17, 17],
    [17, 17, 10, 4, 4, 4, 14],
    [31, 17, 2, 4, 8, 17, 31],
]
type Pen = CanvasRenderingContext2D
export const brass = '#ffda72'
export const dark = '#190f0a'
export function stamp(c: Pen, label: string, x: number, y: number, s: number, center = true) {
    let left = Math.round(center ? x - ((label.length * 6 - 1) * s) / 2 : x)
    for (const ch of label) {
        const letter = alphabet[(ch.codePointAt(0) ?? 0) - 65]
        if (!letter) {
            left += 6 * s
            continue
        }
        for (let j = 0; j < 7; j++) {
            const row = letter[j] ?? 0
            for (let k = 0; k < 5; k++) {
                if (row & (16 >> k)) {
                    const u = left + k * s,
                        v = y + j * s
                    c.fillStyle = dark
                    c.fillRect(u - 1, v - 1, s + 2, s + 3)
                }
            }
        }
        left += 6 * s
    }
    left = Math.round(center ? x - ((label.length * 6 - 1) * s) / 2 : x)
    for (const ch of label) {
        const letter = alphabet[(ch.codePointAt(0) ?? 0) - 65]
        if (!letter) {
            left += 6 * s
            continue
        }
        for (let j = 0; j < 7; j++) {
            const row = letter[j] ?? 0
            c.fillStyle = j < 3 ? '#fff0a3' : j < 5 ? '#ffce56' : '#efa033'
            for (let k = 0; k < 5; k++) {
                if (row & (16 >> k)) {
                    c.fillRect(left + k * s, y + j * s, s, s)
                }
            }
        }
        left += 6 * s
    }
}
// Hand-cut lowercase, numerals and punctuation. The two extra rows allow descenders.
// Cache the lit and shadow pixels together, so a moving label just copies glyphs.
const lower = [
    [0, 0, 14, 1, 15, 17, 15],
    [16, 16, 30, 17, 17, 17, 30],
    [0, 0, 14, 17, 16, 17, 14],
    [1, 1, 15, 17, 17, 17, 15],
    [0, 0, 14, 17, 31, 16, 15],
    [6, 9, 8, 28, 8, 8, 8],
    [0, 0, 15, 17, 17, 17, 15, 1, 14],
    [16, 16, 30, 17, 17, 17, 17],
    [4, 0, 12, 4, 4, 4, 14],
    [2, 0, 6, 2, 2, 2, 2, 18, 12],
    [16, 16, 18, 20, 24, 20, 18],
    [12, 4, 4, 4, 4, 4, 14],
    [0, 0, 26, 21, 21, 21, 21],
    [0, 0, 30, 17, 17, 17, 17],
    [0, 0, 14, 17, 17, 17, 14],
    [0, 0, 30, 17, 17, 17, 30, 16, 16],
    [0, 0, 15, 17, 17, 17, 15, 1, 1],
    [0, 0, 22, 25, 16, 16, 16],
    [0, 0, 15, 16, 14, 1, 30],
    [8, 8, 28, 8, 8, 9, 6],
    [0, 0, 17, 17, 17, 19, 13],
    [0, 0, 17, 17, 17, 10, 4],
    [0, 0, 17, 17, 21, 21, 10],
    [0, 0, 17, 10, 4, 10, 17],
    [0, 0, 17, 17, 17, 19, 13, 1, 14],
    [0, 0, 31, 2, 4, 8, 31],
]
export const digits = [
    [14, 17, 19, 21, 25, 17, 14],
    [4, 12, 4, 4, 4, 4, 14],
    [14, 17, 1, 2, 4, 8, 31],
    [30, 1, 1, 14, 1, 1, 30],
    [2, 6, 10, 18, 31, 2, 2],
    [31, 16, 16, 30, 1, 1, 30],
    [14, 16, 16, 30, 17, 17, 14],
    [31, 1, 2, 4, 8, 8, 8],
    [14, 17, 17, 14, 17, 17, 14],
    [14, 17, 17, 15, 1, 1, 14],
]
const punctuation: Record<string, number[]> = {
    ' ': [0],
    '.': [0, 0, 0, 0, 0, 0, 4],
    ',': [0, 0, 0, 0, 0, 0, 4, 8],
    ':': [0, 4, 4, 0, 4, 4, 0],
    '·': [0, 0, 0, 4, 0, 0, 0],
    '+': [0, 4, 4, 31, 4, 4, 0],
    '-': [0, 0, 0, 14, 0, 0, 0],
    '/': [1, 1, 2, 4, 8, 16, 16],
    '×': [0, 17, 10, 4, 10, 17, 0],
    '!': [4, 4, 4, 4, 4, 0, 4],
    '?': [14, 17, 1, 2, 4, 0, 4],
    '»': [0, 20, 10, 5, 10, 20, 0],
    '’': [4, 4, 8],
}
interface Letter {
    advance: number
    x: number
}
const chars = `ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789${Object.keys(punctuation).join('')}`
const glyphs: Record<string, Letter> = {}
const sheets = new Map<string, HTMLCanvasElement>()
function pixels(c: Pen, rows: number[], x: number, color: string) {
    for (let k = 0; k < 2; k++) {
        c.fillStyle = k === 0 ? '#000' : color
        for (let j = 0; j < rows.length; j++) {
            const mask = rows[j] ?? 0
            for (let b = 0; b < 5; b++) {
                if (mask & (16 >> b)) {
                    c.fillRect(x + b + 1, j + 1, 2 - k, 2 - k)
                }
            }
        }
    }
}
function sheet(color: string) {
    const page = document.createElement('canvas')
    page.width = chars.length * 10
    page.height = 12
    const c = page.getContext('2d')
    if (!c) {
        throw new Error('No drawing surface')
    }
    for (let i = 0; i < chars.length; i++) {
        const ch = chars[i] ?? ''
        const rows = alphabet[i] ?? lower[i - 26] ?? digits[i - 52] ?? punctuation[ch] ?? []
        const x = i * 10
        const advance = ' ilI.!:·,’'.includes(ch) ? 4 : 6
        glyphs[ch] = { advance, x }
        pixels(c, rows, x, color)
    }
    sheets.set(color, page)
    return page
}
export function text(
    c: Pen,
    label: string,
    x: number,
    y: number,
    color = brass,
    size = 15,
    align: CanvasTextAlign = 'center',
) {
    const page = sheets.get(color) ?? sheet(color)
    let width = 0
    for (const ch of label) {
        width += glyphs[ch]?.advance ?? 4
    }
    const scale = Math.min(size / 9.6, (c.canvas.width - 12) / width)
    let left = x - (align === 'center' ? (width * scale) / 2 : 0)
    c.imageSmoothingEnabled = false
    for (const ch of label) {
        const glyph = glyphs[ch]
        if (!glyph) {
            continue
        }
        const shift = glyph.advance === 4 ? 1 : 0
        c.drawImage(
            page,
            glyph.x + shift,
            0,
            8,
            12,
            Math.round(left - scale),
            Math.round(y - 8 * scale),
            Math.round(8 * scale),
            Math.round(13 * scale),
        )
        left += glyph.advance * scale
    }
}
export function disk(c: Pen, x: number, y: number, r: number, color: string) {
    c.fillStyle = color
    c.beginPath()
    c.arc(x, y, r, 0, TAU)
    c.fill()
}
export function panel(c: Pen, x: number, y: number, w: number, h: number) {
    const roll = dice(12)
    const fill = (a: number, b: number, d: number, e: number, color: string) => {
        c.fillStyle = color
        c.fillRect(x + a, y + b, d, e)
    }
    fill(0, 0, w, h, dark)
    fill(2, 2, w - 4, h - 4, '#aa996f')
    fill(4, 4, w - 6, h - 6, '#453c30')
    fill(6, 6, w - 12, h - 12, '#25211d')
    fill(7, 7, w - 14, h - 14, '#544a3d')
    for (let j = 0; j < (w * h) / 50; j++) {
        fill(
            8 + Math.floor(roll() * (w - 22)),
            9 + Math.floor(roll() * (h - 20)),
            3 + roll() * 4,
            2,
            j % 2 ? '#594f43' : '#4c433a',
        )
    }
    for (const u of [2, w - 10]) {
        for (const v of [2, h - 10]) {
            fill(u, v, 8, 8, dark)
            fill(u + 1, v + 1, 6, 6, '#ab722e')
            fill(u + 2, v + 2, 3, 3, brass)
        }
    }
}
const palette: Record<string, string> = {
    k: '#170f0b',
    b: '#62351a',
    o: '#a95720',
    h: '#de8736',
    g: '#ffbf32',
    y: '#fff599',
    r: '#bf2315',
    w: '#fff9db',
    s: '#a5b4bd',
    d: '#536070',
    a: '#3386aa',
    l: '#a8e0ea',
    m: '#5f942c',
    p: '#d8b078',
    v: '#7a4735',
}
// Small cut tiles. Each silhouette includes its own ink outline.
const designs = [
    [
        '.....kkkkk.....',
        '....kphhhbk....',
        '...kkkkkkkkk...',
        '..kghhhhhhobk..',
        '..khpphhhoobk..',
        '..khhhhhhoobk..',
        '.kkbbbbbbbkbkk.',
        '.kbkkkkggkkbok.',
        '.kokoobgykbbok.',
        '.khkhhobkkookok',
        '.khkhhhhhookbok',
        '.kbkoooooobkbk.',
        '..kkbbbbbbbk k.',
        '....kkkkkkkk...',
    ],
    [
        '..........kk...',
        '..kkk....kpk...',
        '.kwygkkkkyyk...',
        '.kwyyyyypygk...',
        '..kypmmyyapkk..',
        '..kymmyyaaypk..',
        '..kymyaaymgpk..',
        '..kyaaaymmygk..',
        '..kyaayyyrygk..',
        '..kayymryyrgk..',
        '..kyyypyyyyyk..',
        '.kppgggggpppk..',
        '.kgkbbbbbbkk...',
        '..kkkkkkkk.....',
    ],
    [
        '.........kk....',
        '........kygk...',
        '.......kygok...',
        '.......kggok...',
        '......kygogok..',
        '.....kyggogok..',
        '....kyghoohgk..',
        '...kyghooohok..',
        '.kkggghobbbok..',
        'kyggghbkkkbbk..',
        'kgggbbk...kk...',
        '.kkkok.........',
        '...khbk........',
        '....kk.........',
    ],
    [
        '.........k.....',
        '......k..kk....',
        '.....kk...kk...',
        '....kyk.k..kk..',
        '.kkkygk.kk..k..',
        'kyyyggk..k..kk.',
        'kyggggk..k..kk.',
        'kggggok..k..kk.',
        'koooook.kk..k..',
        '.kkkhok.k..kk..',
        '....kok...kk...',
        '.....kk..kk....',
        '.........k.....',
    ],
    [
        '...........kkk.',
        '...........kyk.',
        '.......kkk.kgk.',
        '.......kwk.kgk.',
        '.......klk.khk.',
        '...kkk.kak.khk.',
        '...kyk.kak.kok.',
        '...kgk.kak.kok.',
        '...khk.kdk.kok.',
        '...kok.kdk.kbk.',
        '...kbk.kdk.kbk.',
        '.kkkkkkkkkkkkkk',
        '.kpppppppppppbk',
        '.kkkkkkkkkkkkkk',
    ],
    [
        '......kkkkk....',
        '.....kwwwssk...',
        '....kwsssssdk..',
        '...kksdddssdk..',
        '...kgkkkdddk...',
        '..kgbk..kkk....',
        '...khbk........',
        '....khbk.......',
        '.....khbk......',
        '......khbk.....',
        '.......khbk....',
        '........khbk...',
        '.........kk....',
    ],
    [
        '..........kk...',
        '.........khk...',
        '........khkk...',
        '.......khk.k...',
        '......khk..k...',
        '.....khk...k...',
        '....khk....k...',
        '...khk.....k...',
        '..kpk.....krk..',
        '.kpk......kwk..',
        'kbk........k...',
        '.k.............',
    ],
    [
        '...kkkkkkkk....',
        '..kwwssggssk...',
        '.ksdddkhokdsk..',
        'kskk.khbk..ksk.',
        '.k..khbk....kk.',
        '...khbk........',
        '..khbk.........',
        '.khbk..........',
        'kbok...........',
        '.kk............',
    ],
    [
        '........kkk....',
        '.......kyyhk...',
        '......khgbok...',
        '.....khobkk....',
        '....khohbk.....',
        '...khobhbk.....',
        '..khohhbk......',
        '.kpphbbk.......',
        'kygykkk........',
        'kyygk..........',
        '.kkk...........',
    ],
    [
        '..........kk...',
        '.......kkklk...',
        '.....kkwllak...',
        '...kkwlklaak...',
        '..kllllaakk....',
        '..kllaaak......',
        '...kaakk.......',
        '..kalk.........',
        '.kllak.........',
        '.kkkk..........',
    ],
    [
        '......kkk......',
        '.....kllsk.....',
        '...kklsddkk....',
        '..kslsddssk....',
        '.kdlldsssdk....',
        '.kssdsddddk....',
        '.kdddddddk.....',
        '..kkkkkkk......',
    ],
    [
        '......kk.......',
        '.....kygk......',
        '....kyylgk.....',
        '...kylllagk....',
        '..kylaaaadgk...',
        '...kglaadgk....',
        '....kgadgk.....',
        '.....kogk......',
        '......kk.......',
    ],
    [
        '.....k..kkk....',
        '.....kkkmmk....',
        '...kkkrkkk.....',
        '..krrhrrrkk....',
        '.krhhrrrrrbk...',
        '.krrrrrrrrbk...',
        '.krrrrrrrbbk...',
        '..krrrrrbbk....',
        '...kkbbbkk.....',
        '.....kkk.......',
    ],
]
export function icon(c: Pen, id: number, x: number, y: number, s = 2) {
    const rows = designs[id] ?? []
    for (let i = 0; i < rows.length; i++) {
        const row = rows[i] ?? ''
        for (let j = 0; j < row.length; j++) {
            const color = palette[row[j] ?? '']
            if (color) {
                c.fillStyle = color
                c.fillRect(x + (j - 7) * s, y + (i - 7) * s, s, s)
            }
        }
    }
}
