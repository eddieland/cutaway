// Shared by the offer and the three open slots at the end of the satchel.
const palette: Record<string, string> = {
    k: '#180e16',
    h: '#fff6c1',
    g: '#f0ab36',
    b: '#94502c',
    d: '#553637',
    a: '#467485',
    w: '#f6ece2',
    s: '#beb09c',
    t: '#76c4c4',
}
const designs = [
    [
        '......kkk......',
        '.....kghgk.....',
        '.....kgkgk.....',
        '.....kggbk.....',
        '....khhggbk....',
        '...khhgggbbk...',
        '...khggggbbk...',
        '...khgggbbbk...',
        '..khhggggbbbk..',
        '..kbbddddddbk..',
        '.khhhggggggbbk.',
        '.kddkkkkkkkddk.',
        '..kkkkgbbkkkk..',
        '......kbk......',
        '.......k.......',
    ],
    [
        '.........kkkkk.',
        '.......kkwwwsk.',
        '......kwwwssak.',
        '.....kwwssgak..',
        '....kwwssgttk..',
        '...kwwssgtak...',
        '...kwssgtttk...',
        '...ksagtaakk...',
        '...kagttkk.....',
        '..kkgakk.......',
        '..kgbkk........',
        '.khbk..........',
        '.kgk...........',
        '.kk............',
        '...............',
    ],
    [
        '.....kkkkk.....',
        '....khhggbk....',
        '....kgkkkbk....',
        '....kgkkkbk....',
        '....kggggbk....',
        '...kssssaaak...',
        '...kwssaaaak...',
        '..kwssakaaadk..',
        '..kwsskgkaadk..',
        '..kwsakgkaddk..',
        '.kwssakgkadddk.',
        '.kssssakaadddk.',
        '.khhhgggggbbbk.',
        '.kgggggggbbbbk.',
        '..kkkkkkkkkkk..',
    ],
]
export function trophy(c: CanvasRenderingContext2D, index: number, x: number, y: number, size = 2) {
    const rows = designs[index]
    if (!rows) {
        return
    }
    for (const [dy, row] of rows.entries()) {
        for (let dx = 0; dx < row.length; dx++) {
            const paint = palette[row[dx] ?? '']
            if (paint) {
                c.fillStyle = paint
                c.fillRect(x + (dx - 7) * size, y + (dy - 7) * size, size, size)
            }
        }
    }
}
