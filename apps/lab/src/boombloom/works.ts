import { black, bone, c, disk, path, portrait, push, tau } from './ink.ts'
import { paper, sky } from './sky.ts'

const sulfur = paper(
    [0xffb22b, 0xffef45, 0xffe489, 0xffffc2, 0xf9ad20, 0xe26a18, 0xc45726],
    [0xff802a, 0xffff59, 0xffdd4f, 0xfffaca, 0xffb922, 0xff7139, 0xd04c19],
)
const acid = paper(
    [0xc4ea22, 0xfff729, 0xffef67, 0xffffd1, 0xe9b512, 0xf77911, 0xbf591a],
    [0xffd11b, 0xf4ff47, 0xffed87, 0xffffeb, 0xffb72e, 0xff5c15, 0xe44323],
)

// Actual holes in the casting. Hills, smoke and steam can pass behind the spokes.
function cog(x: number, y: number, scale: number, angle: number, fill: string) {
    push(x, y, scale, angle)
    path('M-84 0A84 84 0 1 0 84 0A84 84 0 1 0 -84 0M-62 0A62 62 0 1 1 62 0A62 62 0 1 1 -62 0', fill)
    for (let k = 0; k < 12; k++) {
        path('M-15 -79L-11 -99L11 -99L14 -79Z', fill)
        if (k % 2 === 0) {
            path('M-13 -6L-8 -67L8 -67L13 -6Z', fill)
        }
        c.rotate(tau / 12)
    }
    disk(0, 0, 22, fill)
    c.restore()
}

// The thistles mimic the wheels with spiked seed heads on crooked stems.
function thistle(x: number, y: number, s: number, t: number, fill: string) {
    push(x, y, s, Math.sin(Math.PI * t) * 0.065)
    path('M-4 1L-11 -43L4 -88L-3 -13L-7 -37L7 3Z', fill)
    path('M-6 -25L-43 -36L-37 -41L-55 -62L-23 -48L-23 -55ZM-9 -34L13 -64L13 -58L39 -70L28 -48Z', fill)
    push(3, -98, 1, 0.09 * Math.cos(t * Math.PI))
    for (let k = 0; k < 8; k++) {
        path('M-8 -12L-14 -35L8 -13Z', fill)
        c.rotate(tau / 8)
    }
    disk(0, 0, 18, fill)
    c.restore()
    c.restore()
}

function hammer(fill: string) {
    path('M-39 -70H43L37 -18H53V9H-52V-18H-34Z', fill)
    path('M-51 -83H52V-63H-51Z', fill)
}

// The descending presses hit on the backbeat with the stereo anvils.
function press(x: number, y: number, scale: number, t: number, fill: string, light: string) {
    const phase = (t + 1) % 2
    const lift = Math.sin((Math.PI * phase) / 2) ** 0.75
    push(x, y, scale)
    path('M-95 2V-247H96V3H74V-210H-74V3Z', fill)
    path('M-66 0V-21H65V0ZM-20 -214V-258H19V-219Z', fill)
    push(0, -30 - lift * 86)
    path('M-10 -78V-209H12V-78Z', fill)
    hammer(fill)
    c.restore()
    if (phase < 0.52) {
        for (let i = 0; i < 6; i++) {
            const k = i % 2 ? 1 : -1
            push(
                k * (20 + phase * (142 + i * 15)),
                -28 - phase * (0.53 - phase) * (360 + i * 99),
                1 - phase * 1.9,
                -k * 0.69,
            )
            path('M-5 0L2 -29L5 7Z', light)
            c.restore()
        }
    }
    c.restore()
}

function plume(x: number, y: number, scale: number, t: number, wind: number, color: string) {
    const age = t % 4
    push(x, y, scale)
    c.scale(wind < 0 ? -1 : 1, 1)
    for (let k = 0; k < 3; k++) {
        const f = (age + k * 1.33) % 4
        push(18 * f * f, -13 - 46 * f, (1 - f / 4) * (0.53 + f * 0.74))
        path('M-23 9L-41 -4L-28 -21L-14 -18L-4 -33L25 -32L33 -19L64 -17L80 -7L20 -8L32 5Z', color)
        c.restore()
    }
    c.restore()
}

export function works(h: number, y: number, t: number, travel: number, wind: number, glow: boolean) {
    const tall = portrait.matches
    const horizon = y * (tall ? 0.8 : 0.72)
    const level = Math.min(y / 650, 2.1)
    const dye = sky(horizon, t, glow ? acid : sulfur)
    const lit = dye[3] ?? bone
    const far = dye[4] ?? bone
    const hot = dye[5] ?? bone
    const iron = dye[6] ?? bone
    const pulse = Math.exp(-5 * (t % 4))
    disk(556, horizon * 0.71, Math.min(216, y * 0.22) + pulse * 9, lit)
    // A long bank of flue pipes. One rank exhales on the low organ note.
    for (let i = 0; i < 14; i++) {
        const offset = travel * 0.17
        const n = i + Math.floor(offset / 142)
        const x = i * 142 - 40 - (offset % 142)
        const height = (0.84 + 0.36 * Math.sin(n * 4.72)) * level
        const top = horizon - 198 * height
        push(x, horizon)
        c.scale(1, height)
        path('M-79 2V-92L-59 -105V-168H-65V-180H-28V-168H-34V-110H-9V-210H26V-66L77 -92V2Z', far)
        path('M-16 -213H33V-196H-16Z', far)
        c.restore()
        if (n % 3 === 0) {
            plume(x + 9, top, level * (0.77 + pulse * 0.17), t, wind, lit)
        }
    }
    // Run the teeth in opposite directions at the same pitch speed.
    for (let i = 0; i < 5; i++) {
        const offset = travel * 0.42
        const x = i * 523 - 95 - (offset % 523)
        const size = Math.min(level, 1.11)
        cog(x, horizon - 34 * size, 1.34 * size, (-t * tau) / 16, hot)
        cog(x + size * 182, horizon - 79 * size, 0.7 * size, (t * tau) / 8, hot)
        press(x + 343, horizon, size, t, hot, lit)
    }
    c.fillStyle = dye[2] ?? bone
    c.fillRect(0, horizon, 1440, y - horizon + 1)
    c.fillStyle = iron
    c.fillRect(0, horizon - 7 * level, 1440, 14 * level)
    for (let i = 0; i < 16; i++) {
        const offset = travel * 0.63
        const n = i + Math.floor(offset / 116)
        const x = i * 116 - 34 - (offset % 116)
        push(x, horizon, 1)
        path('M-58 0L0 34L58 0L37 0L0 24L-37 0Z', iron)
        c.restore()
        if (n % 4 === 1) {
            thistle(x, horizon, 0.74 * level, t, iron)
            thistle(x - 32, horizon, 0.45 * level, t, iron)
        }
    }
    for (let i = 0; i < 5; i++) {
        thistle(
            391 * i - 44 - ((travel * 0.84) % 391),
            y,
            level * (0.48 + 0.11 * Math.cos(i + Math.floor((travel * 0.84) / 391))),
            t,
            hot,
        )
    }
    const hat = (t + 0.43) % 1
    for (let i = 0; i < 25; i++) {
        const x = ((i * 461 + 9000 - travel * 0.22 + hat * wind * 78) % 1490) - 23
        push(x, horizon + (((i * 53) % 90) - 71 * hat) * level, level * (1 - hat * 0.84), wind * 0.44)
        path('M-3 0L2 -26L5 -8L1 4Z', lit)
        c.restore()
    }
    c.fillStyle = black
    c.fillRect(0, y - 1, 1440, h - y + 2)
    for (let i = 0; i < 24; i++) {
        push(i * 68 - (travel % 68), y)
        path('M-21 1V-5H18V1Z', black)
        c.restore()
    }
}

function crusher(t: number, breath: number, blow: number) {
    path('M-121 -46L-103 -178L-90 -187L-103 -46ZM170 -48L133 -140L158 -147L195 -48Z', black)
    cog(40, -119, 1.22, (-t * tau) / 12, black)
    cog(-112, -52, 0.55, (-t * tau) / 6, black)
    cog(187, -51, 0.535, (-t * tau) / 6, black)
    const kick = Math.exp(-6 * (t % 1))
    push(26, -231 + kick * 9, 1, 0.023 * Math.sin(t * Math.PI))
    path('M-170 74L-151 -22L-68 -63L129 -37L182 16L185 111L143 82L122 44L68 19L-48 29L-117 66L-126 94Z', black)
    path('M95 20L135 53L153 170L108 139L46 14Z', black)
    for (let i = 0; i < 3; i++) {
        const top = -151 + i * 28 - kick * (i % 2 ? 12 : 24)
        const x = i * 52 - 19
        push(x, top, 1, 0.1)
        path('M-12 0L-18 149H19L11 0Z', black)
        path('M-20 9H22V-8H-21Z', black)
        c.restore()
        if (i === 0) {
            plume(x, top - 18, 0.6, t, 1, bone)
        }
    }
    // Lift a counterweighted sledge during the brass warning, then drive it into the road.
    push(-102, 32, 1, 0.42 + 0.54 * breath - 1.52 * blow + 0.053 * Math.cos(t * Math.PI))
    path('M-187 -15L32 -22L78 -61L116 -20L72 16L44 -1L-179 9Z', black)
    push(-184, 46, 1.43)
    hammer(black)
    c.restore()
    c.restore()
    path('M-133 3L-76 -17L-92 5Z', bone)
    c.restore()
}

function shears(t: number, breath: number, blow: number) {
    const open = 0.18 + 0.08 * Math.cos(t * Math.PI) + breath * 0.44 - blow * 0.48
    cog(52, -80, 0.82, (-t * tau) / 8, black)
    cog(-63, -36, 0.38, (-t * tau) / 4, black)
    push(0, -92)
    path('M-94 -26L-44 -63L25 -37L79 32L6 19L-52 -8L-86 33Z', black)
    for (let i = -1; i <= 1; i += 2) {
        push(-53, -7, 1, i * open)
        c.scale(1, i)
        path('M13 7L-42 14L-143 -16L-107 -36L-118 -17L-11 -15L30 -39Z', black)
        c.restore()
    }
    c.restore()
}

export function forgeFoe(x: number, y: number, size: number, t: number, boss: boolean, danger: boolean, blow: number) {
    // The hammer takes the forward travel. Its carriage recoils as the head falls.
    push(x + (boss ? 14 + blow * 92 : 0), y, size)
    if (portrait.matches) {
        c.scale(0.79, 1.05)
    }
    const breath = danger ? 0.91 - 0.09 * Math.cos(t * Math.PI) : 0
    if (boss) {
        crusher(t, breath, blow)
    } else {
        shears(t, breath, blow)
    }
    c.restore()
}
