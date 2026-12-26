import type { Order } from './clock.ts'
import { blue, c, cream, disk, gold, green, ink, oval, path, push, red, spark, tau } from './ink.ts'
import { daisy } from './lettering.ts'

export type Action = Order | 'Miss' | 'Idle'
function sprout(sway: number): void {
    push(0, -121, 1, sway)
    path('M3 0Q6 -63 -89 -67 Q-89 -10 -43 -9L-37 -23 Q-32 -6 3 0Z', green, 7)
    path('M5 -1 Q-1 -72 73 -80 Q95 -16 5 -1Z', '#62d858', 7)
    path('M-54 -42Q-23 -27 0 0 Q18 -35 47 -55', '', 5)
    c.restore()
}
function stick(x: number, y: number, angle: number): void {
    push(x, y, 1, angle)
    path('M0 0V-63', '', 15)
    path('M0 0V-63', '', 6, '#ffbf66')
    disk(0, -66, 13, gold, 6)
    oval(0, 0, 15, 14, ink)
    c.restore()
}

function bud(kind: number, t: number, action: Action, singing: boolean): void {
    const phase = t % 1
    const bounce = Math.sin(Math.PI * phase)
    const step = Math.sin(t * Math.PI)
    const march = action === 'March'
    const trip = action === 'Miss'
    const hit = action === 'Strike'
    const guard = action === 'Guard'
    const jump = (trip || guard ? 3 : march ? 32 : singing ? 19 : 7) * bounce
    const flower = kind === 1
    const cap = kind === 2
    const leader = kind === 0
    push(0, -jump, 1, trip ? -0.32 : step * (hit ? 0.18 : 0.065))
    for (let i = -1; i <= 1; i += 2) {
        const leg = i * step
        const dx = i * 19 + leg * (march ? 27 : 10)
        const dy = -6 - (1 - leg) * (march ? 9 : 4)
        oval(dx, dy, 17, 10, ink, 0, leg * 0.45)
    }
    c.scale(1.04 - 0.04 * bounce, 0.95 + 0.05 * bounce)
    if (leader) {
        push(-54, -103, 1, 0.1 * step)
        path('M0 8Q-42 38 -85 19L-65 12L-77 -2Q-40 12 0 -9Z', red, 6)
        path('M0 6Q-44 7 -64 -43L-34 -33L-28 -46Q-5 -25 0 6Z', red, 6)
        c.restore()
        sprout(-0.15 * step)
        stick(77, -49, 0.64 + 0.72 * Math.max(0, -step))
    } else {
        oval(64, -48, 12, 20, ink, 0, step + 0.3)
    }
    if (flower) {
        daisy(0, -80, 2.18, false)
    }
    path('M-60 -81Q-55 -129 -5 -142Q60 -142 66 -76Q75 -5 8 -7Q-73 -3 -60 -81Z', cream, 8)
    if (leader) {
        path('M-61 -86Q-54 -118 -38 -119Q16 -110 53 -117L64 -92Q12 -82 -61 -86Z', red, 6)
        disk(18, -102, 9, cream)
    }
    if (cap) {
        push(0, -99, 1, 0.035 * step)
        path('M-80 6Q-47 -74 -22 -65Q-5 -93 21 -67Q57 -74 76 0Q46 29 21 7Q3 25 -27 5Q-56 27 -80 6Z', blue, 7)
        path('M0 -66Q-13 -100 38 -87Q40 -63 0 -66Z', green, 6)
        oval(-38, -36, 11, 6, cream, 0, -0.8)
        disk(-18, -46, 5, cream)
        c.restore()
    }
    const blink = (t + kind * 1.83) % 7 > 6.85
    for (let i = -1; i <= 1; i += 2) {
        const x = 16 + 26 * i
        if (trip || blink) {
            push(x, -63, i)
            path('M6 -7L-4 0L6 7', '', 5)
            c.restore()
        } else {
            oval(x, -64, 7.5, 15, ink, 0, hit ? 0.35 * i : 0)
            disk(x + 2, -70, 2.6, cream)
        }
        oval(12 + 39 * i, -45, 9, 5, '#ff917d')
    }
    if (singing) {
        oval(17, -42, 10, 5 + 10 * (1 - phase), ink)
        oval(17, -39 + 6 * (1 - phase), 6, 4, red)
    } else {
        path(trip ? 'M9 -40Q15 -49 24 -40' : 'M9 -43Q15 -32 24 -43', '', 4)
    }
    if (leader) {
        push(41, -17, 1, -0.13 + 0.08 * step)
        path('M-44 -5V32Q-43 42 0 42T44 32V-5Z', red, 7)
        path('M-44 -1L-25 39L-8 0L9 39L29 -3L44 34', '', 6, gold)
        oval(0, -5, 46, 11, cream, 6)
        c.restore()
        stick(-50, -43, -0.68 + Math.max(step, 0) * 1.95)
    } else {
        oval(-50, -33, 14, 21, ink, 0, -step)
    }
    if (guard) {
        push(36, -38, 0.9)
        path('M-49 -35L0 -54L49 -35Q55 28 0 52Q-55 26 -49 -35Z', blue, 9)
        spark(0, -4, 2)
        c.restore()
    }
    c.restore()
}

export function army(
    x: number,
    y: number,
    size: number,
    t: number,
    action: Action,
    sing: boolean,
    cover: boolean,
    stacked = false,
): void {
    const count = cover ? 3 : 5
    for (let i = count - 1; i >= 0; i--) {
        const kind = i === 0 ? 0 : (i % 2) + 1
        const scale = size * (i === 0 ? 1 : i % 2 ? 0.73 : 0.62)
        // In narrow fields put two singers behind the front rank, staggered between faces.
        const back = stacked && i > 2
        const cx = x - size * (i === 0 ? 0 : back ? 34 + 92 * (i - 2) : 40 + i * 92)
        const cy = y + size * (back ? -104 : i % 2 ? 6 : -4)
        oval(cx, cy, 65 * scale, 10 * scale, '#21133065')
        push(cx, cy, scale)
        bud(kind, t, action, sing)
        c.restore()
        if (action === 'Bloom') {
            spark(cx + 32 * Math.sin(i + t * tau), cy - size * (90 + (t % 1) * 130), 1.1, green)
        }
    }
}

function crown(t: number): void {
    push(-8, -277 - 7 * Math.sin(Math.PI * t), 1, 0.09)
    path('M-51 25L-71 -41L-28 -15L0 -56L25 -19L66 -42L50 25Z', gold, 8)
    path('M-49 9H50', '', 6)
    path('M-15 -10L0 -31L14 -10L0 4Z', red, 5)
    disk(-70, -41, 8, gold, 5)
    disk(0, -56, 8, gold, 5)
    disk(66, -42, 8, gold, 5)
    c.restore()
}

function frog(t: number, windup: number, hit: number, boss: boolean): void {
    const skin = boss ? '#8751cf' : '#64e5a4'
    const shade = boss ? '#502885' : '#009b92'
    const chin = boss ? '#cb93ee' : '#bafa88'
    oval(133, -72, 94, 77, shade, 10, -0.31)
    oval(-118, -59, 64, 59, shade, 10)
    path('M-165 -172Q-118 -277 14 -236Q147 -235 172 -123Q212 -8 24 -9Q-214 20 -165 -172Z', skin, 10)
    path('M-167 -93Q-55 -61 105 -118Q105 -19 -8 -16Q-145 1 -167 -93', chin)
    for (let i = -1; i <= 1; i += 2) {
        const right = i === 1
        const x = right ? 48 : -112
        const y = right ? -204 : -197
        oval(x, y, 68, 63, skin, 10)
        oval(x, y + 13, 72, 61, skin)
        push(x, y, 1, 0.2 * i - 0.12)
        const blink = t % 6 > 5.83
        oval(0, 0, 47, blink ? 5 : 46, gold, 8)
        if (!blink) {
            oval(-13, 4, 14 + windup * 6, 29, ink)
            disk(-16, -9, 6, cream)
            path('M-49 -25Q-7 -29 47 -24Q18 -63 -20 -48Q-39 -42 -49 -25Z', skin, 7)
        }
        c.restore()
        for (let k = 0; k < 3; k++) {
            oval(x - 24 + k * 18, y + 73, 6, 9, '#ff7396', 0, 0.37)
        }
    }
    oval(-52, -147, 5, 8, ink, 0, 0.3)
    oval(-31, -148, 5, 8, ink, 0, -0.3)
    push(-33, -98, 1, -0.07)
    c.scale(1, 1 + windup + hit * 0.65)
    path('M-120 -9Q-12 22 122 -22Q21 68 -95 21Z', ink, 5)
    path('M-73 3L-61 21L-49 5M48 -1L60 18L72 -6', cream)
    path('M-38 24Q-4 4 29 19Q0 29 -38 24', red)
    c.restore()
    oval(146, -131, 11, 18, shade, 0, -0.54)
    oval(120, -148, 6, 9, shade, 0, -0.54)
    oval(176, -94, 9, 12, skin)
    for (let i = -1; i <= 1; i += 2) {
        push(i > 0 ? 121 : -151, -31 - hit * 32, i > 0 ? 1 : 0.78)
        path('M-13 -42Q39 -40 42 -1L57 13Q63 34 31 29Q23 42 5 32Q-18 39 -21 25Q-45 19 -21 3Z', skin, 8)
        path('M-21 25L-16 15 M5 32L8 18 M31 29L31 15', '', 5)
        c.restore()
    }
    if (boss) {
        crown(t)
    }
}
export function foe(
    x: number,
    y: number,
    size: number,
    t: number,
    windup: number,
    hit: number,
    boss: boolean,
    stage: number,
): void {
    oval(x, y, size * 197, 18 * size, '#21133072')
    push(x, y, size, -hit * 0.09)
    const b = Math.sin(t * Math.PI) ** 2
    c.scale(1.04 - 0.05 * b, 0.96 + 0.06 * b + windup * 0.13)
    if (stage === 0) {
        frog(t, windup, hit, boss)
    } else if (stage === 1) {
        mammoth(t, windup, boss)
    } else {
        engine(t, windup, hit, boss)
    }
    c.restore()
}

function mammoth(t: number, windup: number, boss: boolean): void {
    const step = Math.sin(t * Math.PI)
    const fur = boss ? '#b3ecff' : '#f5c3eb'
    const mane = boss ? '#5580d6' : '#c664b6'
    for (let i = -1; i <= 1; i += 2) {
        push(107 * i, -38 + 13 * i * step)
        oval(0, 0, 55, 43, mane, 9)
        for (let j = -1; j <= 1; j++) {
            oval(j * 23, 30, 10, 12, cream, 4)
        }
        c.restore()
    }
    path('M-142 -202Q-75 -292 50 -240C152 -240 192 -140 182 -59L149 -69L152 -26L107 -42Q13 3 -122 -54Z', mane, 10)
    push(105, -157, 1, step * 0.14)
    path('M-59 -66Q47 -167 81 -77Q108 7 35 69L34 34Q11 79 -56 61Z', fur, 9)
    path('M-3 -53Q53 -99 54 -27Q42 17 3 20Z', mane)
    c.restore()
    path('M-143 -161Q-235 -141 -235 -218Q-255 -83 -142 -99Z', cream, 8)
    path('M-169 -97Q-211 -259 -55 -258Q85 -262 99 -150L115 -98L85 -113L83 -63L47 -82L-55 -48L-150 -67Z', fur, 10)
    for (let i = -1; i <= 1; i += 2) {
        const x = -55 + i * 62
        oval(x, -160, 32, 38, ink)
        oval(x - 6, -158, 11 + windup * 7, 19, gold)
        disk(x - 9, -167, 6, cream)
        push(x, -201, 1, -i * 0.39 - step * 0.04)
        oval(0, 0, 47, 12, ink)
        c.restore()
    }
    path('M-5 -97Q36 -134 62 -85Q-60 -14 -111 -90Z', ink)
    path('M-24 -58Q-6 -89 24 -77Z', red)
    push(-69, -115, 1, -0.18 + 0.12 * step + windup * 0.92)
    path('M38 0C61 143 -98 146 -122 51L-75 38Q-27 92 -35 -2Q-27 -41 38 0Z', fur, 9)
    path('M-28 23L-3 23 M-32 43L-14 45', '', 6, mane)
    oval(-101, 43, 28, 16, mane, 7, -0.22)
    c.restore()
    path('M79 -106Q69 -12 -86 -7Q-4 -44 6 -110Q43 -142 79 -106Z', cream, 8)
    if (boss) {
        push(-31, -238)
        path('M-77 5L-104 -63L-46 -43L-31 -81L-7 -104L22 -40L84 -76L73 -12L21 18Z', blue, 9)
        path('M-70 -35L-54 -15M-10 -75L-11 -23 M58 -44L42 -20', '', 6, cream)
        c.restore()
    }
}

function engine(t: number, windup: number, hit: number, boss: boolean): void {
    const metal = boss ? red : '#ad90d9'
    const thump = Math.exp(-5 * (t % 1))
    for (let i = -1; i <= 1; i += 2) {
        push(62 + i * 70, -185 + thump * 12)
        path('M-20 0L-26 -85H26L20 0Z', '#7d4567', 8)
        path('M-34 -87H34V-59H-34Z', gold, 9)
        for (let j = 0; j < 3; j++) {
            const smoke = ((t + j) / 3) % 1
            disk(54 * smoke, -110 - 122 * smoke, 18 * (1 - smoke), cream)
        }
        c.restore()
    }
    push(0, -31)
    path('M-122 -42H129C191 -42 205 36 128 36H-129C-203 36 -197 -42 -122 -42Z', '#754261', 10)
    for (let i = -2; i <= 2; i++) {
        push(i * 61, 0, 1, t * Math.PI)
        disk(0, 0, 28, gold, 7)
        path('M-13 0H13M0 -13V13', '', 7)
        c.restore()
    }
    c.restore()
    path('M-175 -69L-144 -194Q-132 -242 -62 -243H75L166 -184L190 -63Z', metal, 10)
    path('M-149 -165Q-145 -211 -115 -211H63L45 -127H-154Z', ink, 6)
    for (let i = 0; i < 2; i++) {
        const x = i * 97 - 112
        push(x, -173, 1, i ? -0.3 : 0.3)
        oval(0, 0, 28, 12 + windup * 12, gold)
        disk(-9, 0, 7, ink)
        c.restore()
    }
    path('M-127 -116H37V-62H-158Z', gold, 8)
    for (let i = 0; i < 5; i++) {
        push(-114 + i * 33, -113)
        path('M0 0L-9 45', '', 10)
        c.restore()
    }
    push(125, -136, 1, 0.15 + 0.38 * windup - hit * 0.75)
    path('M0 0L-245 -72', '', 38)
    path('M0 0L-245 -72', '', 17, '#886184')
    disk(0, 0, 49, gold, 10)
    disk(0, 0, 22, metal, 9)
    push(-255, -86, boss ? 1 : 0.72, -0.24)
    path('M-51 -52H56V55H-51Z', metal, 9)
    path('M-63 -60H68V-39H-63ZM-63 43H68V64H-63Z', gold, 9)
    path('M-13 -18H9L-2 -1H20L-18 31L-8 9H-28Z', cream)
    c.restore()
    c.restore()
}
