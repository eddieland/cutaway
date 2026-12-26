import { c, disk, path, push } from './ink.ts'

export const black = '#000000'
export const bone = '#fff2bc'
const ember = '#ff4c23'

// A small set of long, overlapping cuts. Move between dyes on the bass pulse.
const dawn = [0xf74b28, 0xffb828, 0xffd853, 0xfff4bf, 0xff9320, 0xe65217, 0xb33114]
const dusk = [0xb60f42, 0xff6224, 0xffb527, 0xffe792, 0xfa7b14, 0xd63f18, 0x912121]
const flare = [0xa32176, 0xff3958, 0xffb050, 0xffebb5, 0xff6442, 0xd52c51, 0x8c1947]
const blaze = [0xe40d42, 0xff6838, 0xffcc42, 0xfff6a4, 0xff8520, 0xe33026, 0x9a1436]

function dye(from: number, to: number, ratio: number) {
    let color = 0
    for (let i = 0; i < 24; i += 8) {
        const a = (from >> i) & 255
        const b = (to >> i) & 255
        color |= Math.round(a + (b - a) * ratio) << i
    }
    return color
}
function paper(a: number[], b: number[]) {
    return Array.from({ length: 65 }, (_, i) => {
        const tone = a.map((v, j) => dye(v, b[j] ?? v, i / 64))
        const sky = Array.from({ length: 14 }, (_step, k) => dye(tone[0] ?? 0, tone[1] ?? 0, k / 13))
        return [...tone, ...sky].map((v) => `#${v.toString(16).padStart(6, '0')}`)
    })
}
const calm = paper(dawn, dusk)
const fire = paper(blaze, flare)

function peak(x: number, y: number, scale: number, color: string, lift: number) {
    push(x, y, scale)
    c.scale(1, lift)
    path('M-430 5L-245 -63L-172 -87L-138 -136L-117 -128L-78 -192L-59 -243L-22 -258L-3 -247L23 -165L48 -185', color)
    path('M-420 6L-84 -143L-27 -214L23 -165L48 -185L90 -105L137 -89L228 -44L391 5Z', color)
    c.restore()
}

function reed(x: number, y: number, size: number, lean: number, color: string) {
    push(x, y, size, lean)
    path('M-4 6Q5 -49 -31 -127Q9 -72 4 6M-3 2Q-6 -40 -48 -62Q-5 -52 5 2', color)
    path('M0 8Q15 -63 62 -100Q24 -53 8 8M7 6L22 -86L16 7', color)
    path('M0 1Q26 -72 10 -148L14 -146Q32 -68 8 2M6 -138L-4 -186L5 -198L15 -177L19 -139Z', color)
    c.restore()
}

function birds(t: number, y: number, wind: number, cover: boolean, tall: boolean) {
    const clap = (t + 1) % 2
    const rise = Math.sin(Math.PI * Math.min(1, clap * 1.9))
    for (let i = 0; i < 12; i++) {
        const x = ((i * 61 + (i % 3) * 177 + 45 * t) % 1650) - 70
        if (cover && !tall && (x < 730 || x > 1250)) {
            continue
        }
        const dy = Math.sin(i * 42) * 34 - rise * (21 + (i % 4) * 7) + (i % 3) * 9
        push(wind < 0 ? 1440 - x : x, y + dy, (tall ? 0.93 : 0.54) + (i % 4) * 0.16, -rise * 0.26)
        c.scale(1, 0.58 + 0.41 * Math.sin(2 * Math.PI * (t - i * 0.061)))
        path('M-29 -9L-9 -8L1 -1L15 -13L29 -13L14 -8L0 7L-12 -3Z', black)
        c.restore()
    }
}

export function fen(
    h: number,
    y: number,
    t: number,
    travel: number,
    wind: number,
    frenzy: boolean,
    cover: boolean,
    tall: boolean,
) {
    const bass = Math.exp(-3.6 * (t % 2))
    const shade = 0.45 - 0.36 * Math.cos((Math.PI * t) / 8) + 0.19 * bass
    const swatch = (frenzy ? fire : calm)[Math.min(64, Math.floor(shade * 64))] ?? []
    const horizon = y * (tall ? 0.79 : 0.748)
    for (let i = 0; i < 14; i++) {
        c.fillStyle = swatch[7 + i] ?? ember
        c.fillRect(0, (i * horizon) / 14, 1440, horizon / 14 + 1)
    }
    const sun = swatch[3] ?? bone
    const radius = Math.min(tall ? 478 : 309, y * (cover ? 0.404 : 0.448))
    const center = cover ? 1124 : 1094
    disk(center, y - radius * (tall ? 0.82 : 0.96), radius + 6 * bass, sun)
    const height = Math.min(y / 560, tall ? 2.5 : 1.18)
    for (let i = 0; i < 11; i++) {
        const x = ((i * 787 + 2100 - travel * 0.09 + t * 6 * wind) % 1890) - 282
        push(x, horizon * (0.48 + ((i * 97) % 39) / 100), 0.54 + (i % 5) / 5)
        path('M-127 0L9 -6L-9 -11L184 -5L97 -3L212 0Z', sun)
        c.restore()
    }
    for (let i = 0; i < 6; i++) {
        const scroll = travel * 0.21
        const size = 0.39 + Math.sin((i + Math.floor(scroll / 411)) * 4.14) * 0.29
        peak(i * 411 - 225 - (scroll % 411), horizon, 1.14, swatch[4] ?? ember, height * (size + 0.034 * bass))
    }
    const mid = swatch[5] ?? ember
    const near = swatch[6] ?? black
    for (let i = 0; i < 7; i++) {
        const scroll = travel * 0.47
        const x = i * 337 - 144 - (scroll % 337)
        const index = i + Math.floor(scroll / 337)
        push(x, horizon, 0.86)
        c.scale(1, height * (cover ? 0.48 : 0.76 + 0.17 * Math.sin(index * 5) + 0.046 * bass))
        path('M-215 9L-91 -34L-51 -25L0 -66L94 -37L146 -40L242 9Z', mid)
        if (index % 3 !== 2 && (x < 870 || x > 1330)) {
            // Mangroves hold their canopies clear of the water on long, crooked legs.
            path('M-65 -17L-13 -81L-43 -124L-83 -157L-35 -134L-1 -90L37 -136L5 -76L58 -22L6 -57L-1 -18L-9 -62Z', mid)
            path('M-152 -142L-113 -160L-89 -161L-38 -187L74 -171L121 -147L32 -150L-54 -139Z', mid)
            path('M-120 -151L-114 -121L-112 -150M-85 -158L-77 -99L-74 -157M35 -166L44 -105L43 -166', mid)
        }
        c.restore()
    }
    c.fillStyle = swatch[2] ?? bone
    c.fillRect(0, horizon, 1440, y - horizon + 1)
    // The sun breaks into slivers on the water.
    for (let i = 0; i < 38; i++) {
        const x = i % 2 === 0 ? center + Math.sin(i * 5) * 118 : ((i * 279 - travel * 0.52 + 4600) % 1650) - 85
        const dy = (y - horizon) * (((i * 53) % 100) / 100)
        push(x, horizon + dy)
        c.scale(0.68 + 0.35 * Math.cos(i + t * Math.PI), height)
        path('M-112 0L91 -3L120 0L12 1L70 3Z', i % 2 === 0 ? sun : (swatch[4] ?? ember))
        c.restore()
    }
    const lean = wind * 0.21 + Math.sin(t * Math.PI) * 0.062
    for (let i = 0; i < 16; i++) {
        const scroll = travel * 0.69
        const x = i * 126 - 96 - (scroll % 126)
        const variation = Math.abs(Math.cos((i + Math.floor(scroll / 126)) * 6.93))
        reed(x, y + 5, (0.03 + variation ** 5 * 0.14) * height, lean, near)
    }
    const hat = (t + 0.43) % 1
    for (let i = 0; i < (cover ? 0 : 21); i++) {
        const x = (i * 431 + 1570 + 75 * hat * wind) % 1510
        const base = y * (0.81 + (i % 6) * 0.03)
        push(x, base - 0.55 * y * (1 - hat), height, wind * 0.22)
        path('M0 -19L2 0L-1 0Z', sun)
        c.restore()
    }
    birds(t, y * (cover ? (tall ? 0.548 : 0.224) : tall ? 0.672 : 0.517), wind, cover, tall)
    c.fillStyle = black
    c.fillRect(0, y - 1, 1440, h - y + 2)
    for (let i = 0; i < 42; i++) {
        const x = i * 39 - (travel % 39)
        push(x, y, 0.07 + 0.08 * Math.abs(Math.sin(i + Math.floor(travel / 39))))
        path('M-66 2L-39 -4L-21 -3L-28 -11L-13 -5L-4 -27L1 -8L19 -19L11 -5L35 -2L51 2Z', black)
        c.restore()
    }
    for (let i = 0; i < 4; i++) {
        const side = i % 2 ? 1 : -1
        const scale = (i < 2 ? 0.84 : 0.61) * Math.min(height, 1.4)
        reed(side * 723 + 720, y + 10, scale, lean * 0.3 + (i < 2 ? 0.04 : 0.23) * side, black)
    }
}
