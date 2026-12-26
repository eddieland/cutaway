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
export function text(
    c: Pen,
    label: string,
    x: number,
    y: number,
    color = brass,
    size = 15,
    align: CanvasTextAlign = 'center',
) {
    c.font = `bold ${size}px Arial, sans-serif`
    c.textAlign = align
    c.lineWidth = 3
    c.lineJoin = 'round'
    c.strokeStyle = '#130d08'
    c.strokeText(label, Math.round(x), Math.round(y))
    c.fillStyle = color
    c.fillText(label, Math.round(x), Math.round(y))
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
