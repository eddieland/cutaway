import { black, bone } from './fen.ts'
import { c, path, portrait, push } from './ink.ts'

function sentry(t: number, breath: number, blow: number) {
    for (let i = 0; i < 3; i++) {
        push((i - 1) * 40, -80, 1, Math.sin(t * Math.PI + i * 3.14) * 0.17)
        path('M-4 0L-66 -24L-85 82L-57 -4L0 13ZM6 2L43 -17L69 84L58 -35L0 -12Z', black)
        c.restore()
    }
    push(0, -86 + 6 * Math.cos(Math.PI * t), 1, breath * 0.36 - blow * 0.5)
    path('M-75 -6Q-37 -89 61 -63L131 -111L106 -47L61 -8L33 12L-14 23L-92 15Z', black)
    path('M-79 -1L-105 -82L-157 -103L-108 -94L-129 -134L-90 -95L-54 -27Z', black)
    path('M-4 -45L5 -88L41 -119L31 -52L90 -155L85 -53Z', black)
    push(-68, 2, 1, breath * 0.59 - blow)
    path('M3 -19L-57 -53L-101 -49L-141 -18L-92 -34L-44 -22L-82 0L-142 -4L-85 17L-34 6L0 16Z', black)
    c.restore()
    path('M-23 -27L-6 -35L-31 0Z', bone)
    c.restore()
}

function pillar(t: number, i: number) {
    const lift = Math.max(0, Math.sin(t * Math.PI) * (i % 2 ? -1 : 1))
    const x = i * 59 - 54
    push(x, -lift * 39, 1)
    c.transform(1, 0, lift * (i < 2 ? 0.18 : -0.15), 1, 0, 0)
    path('M-30 -174L-4 -79L-29 -11L-41 1L13 1L24 -69L13 -103L30 -156L22 -187Z', black)
    c.restore()
}

// A low, hooked prow on a walking cathedral of reed pipes. The entire throat hinges on the warning.
function giant(t: number, breath: number, blow: number) {
    const beat = Math.cos(Math.PI * t)
    const stamp = Math.exp(-6 * (t % 1))
    for (let i = 0; i < 4; i++) {
        pillar(t, i)
    }
    push(2, -170 + stamp * 11 - breath * 20, 1, 0.036 * beat + breath * 0.061 - blow * 0.18)
    path('M-126 -16Q-88 -137 34 -131Q156 -126 184 -26L199 40L144 8L115 62L65 54L36 75L-54 51L-87 70Z', black)
    path('M105 -68L164 -102L213 -115L175 -94L206 -92L159 -77L155 -49L201 -78L168 -10L184 18L123 -31Z', black)
    for (let i = 0; i < 5; i++) {
        const rise = i === 1 ? 110 : 94 - i * 14
        push(i * 35 - 43, -98 + 2 * Math.abs(i - 2) ** 3, 1, 0.12 + 0.085 * i)
        c.scale(1, (rise + 14 * stamp) / 100)
        path('M-14 60L-10 -61L-18 -90L13 -102L8 -72L11 40Z', black)
        c.restore()
    }
    push(-65, -92, 1, beat * 0.05)
    path('M-4 6L-2 -144L-9 -144L2 -173L12 -144L5 -144L4 0Z', black)
    path('M3 -139L71 -150L126 -143L187 -157L144 -138L178 -134L89 -128L53 -116L4 -110Z', black)
    path('M1 -106L49 -114L117 -119L70 -112L2 -97Z', black)
    c.restore()
    push(-60, -10, 1, 0.07 * beat + 0.42 * breath - 0.42 * blow)
    path('M35 -62L-88 -62Q-208 -49 -208 117Q-176 42 -99 37L-69 53L29 10Z', black)
    path('M-44 -28L-120 -90L-137 -139L-106 -107L-98 -152L-86 -100L-57 -68L-56 -128L-36 -95L3 -48Z', black)
    path('M-55 7Q-36 120 -172 92Q-95 144 -42 90L-24 121L-14 70L28 26Z', black)
    path('M-12 -48L-6 -4L-26 57L-20 -24L-80 -3Z', black)
    path('M-139 -7L-77 -25L-107 -1Z', bone)
    c.restore()
    c.restore()
}

export function wader(x: number, y: number, size: number, t: number, boss: boolean, danger: boolean, blow: number) {
    push(x, y, size)
    if (portrait.matches && boss) {
        c.scale(0.83, 1.08)
    }
    const breath = danger ? 0.81 - 0.19 * Math.cos(t * Math.PI) : 0
    if (boss) {
        giant(t, breath, blow)
    } else {
        sentry(t, breath, blow)
    }
    c.restore()
}
