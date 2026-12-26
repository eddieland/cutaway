// Cut paper shapes in a 100-unit square. Shared by the woodcuts and the counter.
export const ink = '#142f39'
export const cream = '#fff0c6'
const red = '#ed5434'
const gold = '#ffbc39'
const sea = '#368d88'
const light = '#90d6b9'

export function path(d: string, color = ink) {
    return `<path fill="${color}" d="${d}"/>`
}
export function circle(x: number, y: number, r: number, color = gold) {
    return `<circle cx="${x}" cy="${y}" r="${r}" fill="${color}"/>`
}
export function place(svg: string, x: number, y: number, scale = 1) {
    return `<g transform="translate(${x} ${y}) scale(${scale})">${svg}</g>`
}
const ray = path(
    'M50 0l5 32 17 -7 -13 15 31 7 -30 5 12 14 -17 -7 -5 35 -4 -35 -18 8 13 -15 -31 -5 31 -6 -13 -15 18 6Z',
    cream,
)
const tile = path('M2 89L54 63 98 86 46 98Z', '#091e2a')
export const cuts = {
    roll:
        path('M6 55Q12 18 54 19Q91 18 96 53Q101 86 42 84Q-3 80 6 55', '#b84d24') +
        path('M6 54Q14 13 61 19Q89 20 95 51Q70 78 17 65Z', gold) +
        path('M19 48Q22 30 41 26L30 49ZM40 48Q46 26 62 25L52 51ZM63 49L74 28L85 48Z', cream),
    shaft:
        path('M12 85L74 12L80 16L21 89ZM26 94L84 26L89 30L34 97ZM4 67L55 7L60 10L10 74', gold) +
        path('M52 10L73 0L63 22ZM67 17L90 6L80 29ZM79 31L99 21L91 44', cream) +
        path('M21 43L25 61L3 86L3 64ZM11 91L39 59L50 75L36 94Z', red),
    chip:
        path('M3 55L22 34L48 55L27 79ZM36 40L55 7L85 24L65 60ZM39 83L66 52L96 59L84 90Z', '#a64234') +
        path('M3 55L9 40L28 31L48 55L25 47ZM36 40L54 5L85 24L56 20ZM39 83L66 52L96 59L70 67Z', gold) +
        path('M76 2L82 14L88 3ZM11 25L28 19L16 6ZM51 73L72 69L61 87', cream),
    wood:
        path('M8 39L60 13L91 24L95 66L43 91L5 78Z', '#a85532') +
        path('M9 39L61 12L89 21L38 48ZM44 67L98 41V50L44 77Z', gold) +
        circle(21, 52, 14, cream) +
        circle(34, 75, 14, gold) +
        circle(12, 75, 10, cream) +
        circle(20, 52, 7, red) +
        circle(34, 75, 8, red) +
        circle(12, 75, 5, red),
    sap:
        path('M31 11H69L64 38Q103 65 72 91H28Q-2 65 36 38Z', light) +
        path('M23 57Q45 48 77 57Q86 86 59 87H39Q17 83 23 57', gold) +
        path('M33 4H67V20H33Z', '#ae5830') +
        path('M31 18H69V26H31ZM36 49Q23 56 30 72L39 58Z', cream),
    scale:
        path('M11 22L53 4L91 26Q92 74 48 96Q8 76 11 22', sea) +
        path('M17 24L52 9L83 28L24 62ZM35 76L81 43Q78 71 48 88', light) +
        place(ray, 25, 6, 0.62),
    jar:
        path('M24 31Q36 -10 59 8L76 31H70L57 15Q40 7 32 31Z', gold) +
        path('M17 34H83L72 89H28Z', light) +
        path('M16 26H85V38H16ZM22 84H78V96H22Z', gold) +
        place(ray, 21, 33, 0.58),
    pin:
        path('M16 9H89V31H70L58 86L43 97L30 33H16Z', sea) +
        path('M15 9H89L72 20H15ZM29 31H48L43 95Z', cream) +
        path('M15 20H85V33H15Z', gold),
    rook:
        path('M9 38L15 17L28 28Q49 19 48 44L89 8L83 28L99 19L80 53L98 52L84 63L94 84L63 71Q14 87 9 38') +
        path('M9 36L-7 49L14 52ZM35 74L43 86L30 87ZM52 74L61 86L48 87', gold) +
        circle(24, 38, 6, cream) +
        circle(22, 38, 3, ink) +
        path('M45 56L81 29L63 53L77 48L63 61Z', sea),
    ram:
        path('M11 30L41 14L88 29L96 20L91 74L100 90H80L69 66L46 64L54 80L39 87L24 70L6 74L1 57Z') +
        circle(32, 36, 25, cream) +
        circle(35, 39, 17, red) +
        circle(30, 43, 10, ink) +
        circle(14, 56, 3, gold) +
        path('M59 35L69 32L88 41L77 44L86 54L68 50Z', red),
    latch:
        path('M4 42L0 3L19 22L33 7L32 37L17 54L35 64L45 33L77 30L98 66L88 79H22Z', red) +
        path('M38 66L50 31L75 29L98 66Z') +
        path('M47 59L55 37L73 32L85 53L64 45Z', sea) +
        path('M22 78H91L99 90L87 84L80 97L74 83L49 96L46 83L30 95', red) +
        circle(32, 59, 5, cream),
    flag:
        path('M23 4H30V98H23Z') +
        path('M30 10Q42 4 64 13L98 6L74 33L91 51Q80 62 55 50L30 55Z', red) +
        path('M41 17L61 33L41 46Z', cream) +
        circle(26, 5, 6),
    bell:
        path('M12 77L23 59L28 27Q50 1 72 27L78 60L87 77Z', gold) +
        path('M25 62H77L83 70H20ZM54 18Q74 24 73 58L60 59Z', '#bc5027') +
        circle(50, 13, 8) +
        circle(50, 84, 9) +
        path('M30 52L36 28L45 24L39 53Z', cream),
    stove:
        path('M58 6H73V33H83V89H16V33H58Z') +
        circle(49, 60, 20, red) +
        path('M32 68L43 54L50 64L58 44L66 71Z', gold) +
        path('M50 0H80V9H50ZM10 27H90V36H10ZM10 86H90V96H10Z', sea),
    house:
        path('M13 48L56 19L88 51L85 79L76 80L88 96H65L57 80H39L31 97H9L24 79H10Z') +
        path('M14 41V14H31V33L52 11L98 47H2Z', red) +
        path('M22 52H34V67H22ZM42 52H54V67H42ZM65 51H78V76H65Z', gold),
    punt:
        path('M1 65H98L76 91H25Z') +
        path('M46 2H50V77H46Z') +
        path('M42 4L6 60L42 55Z', cream) +
        path('M54 15L88 60L54 60Z', red) +
        path('M12 73H89L82 79H18Z', gold),
    ladder:
        path('M16 100L37 0H48L27 100ZM58 100L79 0H90L69 100Z') +
        path('M39 12H81V19H39ZM35 31H77V38H35ZM30 50H72V57H30ZM27 69H68V76H27ZM21 88H65V95H21Z', gold),
    bench:
        path('M4 42L9 32H94V52H4ZM14 53H29L24 94H8ZM73 53H86L94 94H78Z') +
        path('M9 33H96V40H9ZM16 62H83V68H16Z', red) +
        place(ray, 22, -10, 0.5),
    fire:
        path('M8 81L4 42L19 56L43 3L58 46L80 21L95 80L62 97H27Z', red) +
        path('M22 88L37 53L42 63L56 49L77 86L51 96Z', gold),
    bridge:
        path('M1 42H99V86H78Q50 23 22 86H1ZM10 20H19V43H10ZM81 20H90V43H81Z') +
        path('M0 36H100V44H0ZM14 27H86V31H14Z', red) +
        circle(14, 17, 7) +
        circle(85, 17, 7),
    tracks: path('M8 31L27 14L40 38L36 53L20 58ZM31 75L52 59L68 78L65 93L42 98ZM54 14L73 3L89 25L85 45L64 43Z'),
    wheel:
        circle(50, 50, 46, ink) +
        circle(50, 50, 36, light) +
        path('M44 9H56V91H44ZM9 44H91V56H9ZM15 24L24 15L85 77L77 85ZM24 85L15 76L76 15L85 24Z') +
        circle(50, 50, 11, red),
    coat:
        path('M1 29L34 8L49 23L69 8L99 27L91 52L76 46L85 93H15L25 46L10 54Z', red) +
        path('M36 8L50 24L66 8L57 38H42ZM20 65H80V75H20Z', gold),
    mast: path('M43 5H53V96H43ZM8 30H88V36H8Z') + path('M11 36H85L71 84H20Z', cream) + place(ray, 22, 37, 0.5),
    ray,
}
export type Cut = keyof typeof cuts
export type Life = 'Blade' | 'Bow' | 'Spark' | 'Maker' | 'Round'

const tools = {
    Blade: path('M61 62L93 15L94 38L67 70Z', cream) + path('M54 57L78 73L75 78L51 62Z', gold),
    Bow:
        path('M70 6Q126 42 67 97Q105 38 70 6', gold) +
        path('M70 6L73 13L65 50L70 93L66 96L60 49ZM52 48H101V52H52Z', cream),
    Spark: path('M69 23H76V96H69Z', gold) + place(ray, 43, -7, 0.6),
    Maker: path('M59 81L84 50L94 58L62 88Z') + place(cuts.roll, 56, 23, 0.43),
    Round: place(cuts.scale, 47, 36, 0.6),
}
export function hand(life: Life, color = red) {
    const pure = life !== 'Round' && life !== 'Maker'
    return (
        path('M25 56H62L54 87L68 97H44L40 73L29 98H4L17 86Z') +
        path('M22 30L55 34L72 57L63 68L50 58L60 73L6 70Z', color) +
        path('M28 16L60 12L65 23L58 26L56 39H35Z', '#f0a15e') +
        path('M14 34L24 10L47 2L61 12L75 16L49 20L38 34Z') +
        path('M25 10L50 4L68 13L58 15L28 19Z', color) +
        circle(54, 22, 2, ink) +
        path('M26 35L57 39L40 45L18 62L0 53L15 50L5 44Z', cream) +
        (pure ? circle(31, 51, 5) + circle(42, 54, 5) : '') +
        tools[life]
    )
}
export type Site = 'gate' | 'wood' | 'fen' | 'sun' | 'scar' | 'snow' | 'roof' | 'sea'
const colors = {
    gate: ['#ffbd6e', '#db8051'],
    wood: ['#ffcc73', '#6faa74'],
    fen: ['#86caba', '#46988e'],
    sun: ['#ffb455', '#d5743e'],
    scar: ['#f07746', '#b34839'],
    snow: ['#cdebd9', '#74b0b9'],
    roof: ['#7ebbc3', '#458595'],
    sea: ['#ffc677', '#de8955'],
}
export function vista(site: Site) {
    const [sky, land] = colors[site]
    const ridge = path('M0 84L28 38L49 63L88 20L114 58L135 48L155 66L222 8L252 61L287 27L300 48V140H0Z', land)
    const shore = path('M0 88L88 78L114 92L226 64L300 87V140H0Z', sea)
    const water =
        path('M0 99H300V140H0Z', sea) + path('M8 103H90L47 107ZM120 126H210L165 130ZM215 112H300L242 117Z', light)
    const town = path(
        'M0 92V51L23 35L36 49V29H42V53L63 42L79 58L106 36L127 53V80L184 91' +
            'V38H194V66L225 43L242 55V29H251V68L280 53L300 64V107H0Z',
        land,
    )
    const detail = {
        gate: town + water,
        sea: town + water,
        fen: shore + place(cuts.house, 109, 42, 0.56) + water,
        wood: shore + path('M0 0H93L56 20L76 39L31 50L18 103H3ZM300 0H203L259 37L236 47L293 60Z', sea),
        sun: path('M0 97L36 63L76 84L105 2L118 69L164 45L174 100L265 19L284 80L300 87V140H0Z', land),
        scar: town + place(cuts.fire, 117, 58, 0.6),
        snow: ridge + path('M60 55L88 20L107 45L86 39ZM186 40L222 8L243 44L224 33L208 46L211 33Z', cream),
        roof: ridge + place(cuts.house, 115, 18, 0.64),
    }
    return (
        path('M0 0H300V140H0Z', sky) +
        circle(142, 43, 30, cream) +
        detail[site] +
        path(
            'M0 115L93 104L131 113L232 93L300 113V140H0Z',
            site === 'snow' ? cream : site === 'sun' ? gold : '#246260',
        ) +
        place(tile, 10, 87, 0.55)
    )
}
