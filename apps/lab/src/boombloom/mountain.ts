import { black, c, disk, path, portrait, push } from './ink.ts'
import { paper, sky } from './sky.ts'

const snow = '#f5ffff'
const north = paper(
    [0x299fe9, 0xcbffff, 0xe8ffff, 0xffffff, 0x86dffa, 0x45b2e9, 0x217ac0],
    [0x6093fc, 0x88ffed, 0xc0fffb, 0xe4ffff, 0x7dcfea, 0x47a8dd, 0x3376c8],
)
const aurora = paper(
    [0x997afa, 0x8bfff8, 0xc4ffff, 0xfcffff, 0x71e5fa, 0x519de7, 0x545ed2],
    [0x6c96ff, 0x65ffd6, 0x97ffed, 0xeaffff, 0x66dbe1, 0x5796f2, 0x506adc],
)

// Ice pines only put out branches on the lee side of the ridge.
function pine(x: number, y: number, size: number, wind: number, t: number, fill: string) {
    push(x, y, size)
    c.transform(1, 0, -0.09 * wind - 0.04 * Math.sin(t * Math.PI), 1, 0, 0)
    path('M-5 0L0 -198L6 0Z', fill)
    for (let i = 0; i < 5; i++) {
        push(0, -38 - i * 28, 1 - i * 0.147)
        path('M-24 13L0 -49L18 -25L10 -28L57 -9L21 -13L69 9L12 -2L22 8L-5 1Z', fill)
        c.restore()
    }
    c.restore()
}

export function mountain(h: number, y: number, t: number, travel: number, wind: number, glow: boolean) {
    const tall = portrait.matches
    const ridge = y * (tall ? 0.82 : 0.73)
    const bass = Math.exp(-4 * (t % 2))
    const frost = sky(ridge, t, glow ? aurora : north)
    const far = frost[4] ?? snow
    const near = frost[5] ?? snow
    const fir = frost[6] ?? snow
    const peak = y * (tall ? 0.26 : 0.38)
    const scale = Math.min(2.3, y / 485)
    disk(335, ridge - peak * 0.67, Math.min(166, peak * 0.52) + bass * 4, frost[3] ?? snow)
    // Two ridges, ice needles against the moon and the broken edge of a glacier.
    for (let i = 0; i < 8; i++) {
        const offset = travel * 0.16
        const n = i + Math.floor(offset / 274)
        push(i * 274 - 105 - (offset % 274), ridge)
        c.scale(1, (peak * (0.88 + 0.29 * Math.sin(n * 4.7) + 0.035 * bass)) / 215)
        path('M-256 2L-142 -45L-72 -133L-74 -113L-6 -222L7 -213L22 -158L36 -184L85 -81L178 4Z', far)
        path('M-90 -94L-6 -222L7 -213L22 -158L2 -179L-28 -123L-23 -155Z', snow)
        path('M-6 -222L12 -131L23 -145L38 -84L28 -103L56 5L118 5L83 -81L36 -184L22 -158L7 -213Z', near)
        c.restore()
    }
    for (let i = 0; i < 15; i++) {
        const offset = travel * 0.42
        const n = i + Math.floor(offset / 137)
        const x = i * 137 - 90 - (offset % 137)
        const top = ridge - peak * (0.09 + 0.062 * Math.sin(n * 4))
        push(x, top)
        c.scale(1, scale)
        path('M-162 76L-121 -6L-47 -12L-17 -28L-28 -7L44 -29L67 0L147 41L171 78Z', near)
        c.restore()
        if (n % 4 !== 0) {
            pine(x, top, scale * (0.34 + 0.23 * Math.cos(n * 3)), wind, t, fir)
            pine(x + 36, top + 6, scale * 0.24, wind, t, fir)
        }
    }
    c.fillStyle = frost[2] ?? snow
    c.fillRect(0, ridge, 1440, y - ridge + 2)
    for (let i = 0; i < 14; i++) {
        const x = ((3125 + i * 747 - travel * 0.82) % 1660) - 108
        push(x, ridge + (((7 * i) % 15) / 15) * (y - ridge))
        path('M-109 0L18 -9L-3 -4L142 0Z', i % 3 === 0 ? far : snow)
        c.restore()
    }
    // Long gusts on the wind note, a fresh scatter of snow on the swung hat.
    const gust = (t % 4) / 4
    const drift = wind === 0 ? 1 : wind
    const hat = (t + 0.43) % 1
    for (let i = 0; i < 8; i++) {
        const x = ((i * 461 + gust * 2000) % 2000) - 280
        push(drift > 0 ? x : 1440 - x, ridge - peak * (0.27 + ((i * 47) % 93) / 100), 1, -0.08 * wind)
        c.scale(drift, scale * 0.7)
        path('M-277 12Q-60 3 55 -8L13 2L273 -18Q183 -3 -42 10L-16 2Z', snow)
        c.restore()
    }
    for (let i = 0; i < 38; i++) {
        const x = ((i * 347 + 123 + 82 * hat * drift) % 1540) - 50
        const alt = ridge - peak * (0.23 + ((i * 61) % 100) / 100 - 0.17 * hat)
        push(x, alt, (0.85 - 0.72 * hat) * scale, 0.36 * drift)
        path('M-13 0L-3 -2L0 -17L3 -2L13 0L3 2L0 17L-3 2Z', snow)
        c.restore()
    }
    c.fillStyle = black
    c.fillRect(0, y - 1, 1440, h - y + 2)
    for (let i = 0; i < 23; i++) {
        push(i * 69 - (travel % 69), y, 0.62 + 0.29 * Math.sin(i + Math.floor(travel / 69)))
        path('M-61 1L-31 -7L-35 -3L-16 -11L-25 -2L10 -5L42 5Z', black)
        c.restore()
    }
}

// Each pair of hooves trades the downbeat. The knees fold in opposite directions.
function stride(t: number, rear: boolean) {
    const reach = Math.sin(t * Math.PI)
    for (let i = -1; i <= 1; i += 2) {
        const lift = Math.max(0, i * reach) * 49
        const foot = i * (33 + Math.cos(t * Math.PI) * 19)
        const knee = (rear ? 24 : -25) + foot * 0.55
        c.beginPath()
        c.moveTo(-21, -198)
        c.lineTo(knee - 9, -100 - lift * 0.7)
        c.lineTo(foot - 5, -lift - 14)
        c.lineTo(foot - 19, -lift)
        c.lineTo(foot + 6, -lift)
        c.lineTo(knee + 9, -91 - lift * 0.7)
        c.lineTo(23, -185)
        c.fillStyle = black
        c.fill()
    }
}

function stag(t: number, breath: number, blow: number) {
    const stamp = Math.exp(-6 * (t % 1))
    for (let i = -1; i <= 1; i += 2) {
        push(20 + i * 75, 0)
        stride(t, i > 0)
        c.restore()
    }
    push(0, -195 + stamp * 9, 1, Math.cos(Math.PI * t) * 0.034)
    path('M-90 -43L-34 -44L42 -25L110 -43L142 -32L132 17L95 38L64 7L-13 15L-48 48L-89 32Z', black)
    path('M102 -34L207 -92L162 -53L219 -64L146 -26L179 -25L131 -2Z', black)
    push(-57, 4, 1, 0.24 * breath - 0.45 * blow)
    path('M-31 20L-65 -90L-95 -153L-42 -126L5 -87L48 -81L21 -66L79 -45L50 -45L79 -16L24 -26L41 4Z', black)
    push(-67, -110, 1, 0.27 * breath - 0.28 * blow)
    // A rack of forked ice, open to the sky between each branch.
    path(
        'M-5 -8L34 -60L36 -107L50 -76L75 -97L45 -58L42 -40L104 -59L153 -150L139 -87L198 -123' +
            'L127 -62L172 -70L220 -99L191 -69L268 -88L200 -52L141 -47L74 -23L22 -15L7 7Z',
        black,
    )
    path('M-5 -23L-35 -54L-22 -91L-19 -62L-10 -58L4 -119L11 -86L31 -112L13 -66L18 -42Z', black)
    path('M-27 -30L16 -31L74 -23L21 2L-6 12L-24 63L-33 24L-79 40L-103 28Z', black)
    path('M-41 2L-12 -13L-26 5Z', snow)
    c.restore()
    c.restore()
    c.restore()
}

function fox(t: number, breath: number, blow: number) {
    const phase = Math.sin(t * Math.PI)
    for (let i = -1; i <= 1; i += 2) {
        push(i * 62, 0)
        c.scale(0.65, 0.37)
        stride(t, i > 0)
        c.restore()
    }
    push(0, -78 + 5 * phase)
    path('M-111 -24L-48 -19L52 -27L79 -14L98 24L49 5L-55 24L-91 20Z', black)
    push(61, -17, 1, phase * 0.12)
    path('M-3 -2L92 -105L80 -67L150 -105L73 -24L141 -38L74 -1L106 0L28 22L-7 19Z', black)
    c.restore()
    push(-70, -7, 1, breath * 0.58 - blow * 0.79)
    path('M-16 -37L-22 -94L1 -57L42 -81L18 -39L47 -14L18 -12L32 16L-12 6L-96 8Z', black)
    path('M-28 -16L-10 -24L-17 -14Z', snow)
    c.restore()
    c.restore()
}

export function iceFoe(x: number, y: number, size: number, t: number, boss: boolean, danger: boolean, blow: number) {
    push(x, y, size)
    if (portrait.matches) {
        c.scale(0.8, 1.04)
    }
    const breath = danger ? 0.86 - 0.14 * Math.cos(t * Math.PI) : 0
    if (boss) {
        stag(t, breath, blow)
    } else {
        fox(t, breath, blow)
    }
    c.restore()
}
