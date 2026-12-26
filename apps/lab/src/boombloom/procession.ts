import type { Call } from './clock.ts'
import { black, bone, c, path, push, tau } from './ink.ts'

type Action = Call['order'] | 'Idle'

function standard(t: number, high: boolean) {
    const top = high ? -154 : -139
    c.fillStyle = black
    c.fillRect(-2, top, 5, 35 - top)
    push(0, top)
    path('M-7 0L0 -20L8 0L0 6Z', black)
    // Cut the same V out of the cloth as the one between the prongs.
    c.transform(1, Math.sin(t * Math.PI) * 0.1, 0, 1, 0, 8)
    path('M1 0L-57 -7L-118 3L-79 22L-125 52L-46 42L1 52ZM-64 5L-43 22L-25 4L-41 37L-51 34Z', black)
    path('M0 49L-38 47L-101 67L-37 55L0 56Z', black)
    c.restore()
}

// Contact on the integer, a short compression, then spring up. Both feet pass beneath
// the hips at the apex. The rear foot lifts separately so the stride reads in profile.
function marcher(t: number, id: number, action: Action, frenzy: boolean) {
    const phase = t % 1
    const march = action === 'March'
    const guard = action === 'Guard'
    const trip = action === 'Miss'
    const strike = action === 'Strike'
    const captain = id === 0
    const banner = id === 2 || id === 7
    const beat = Math.cos(t * Math.PI)
    // Hold the downbeat for just over a quarter beat. A heavier kit takes longer
    // to lift, but the whole line touches ground together.
    const planted = banner ? 0.37 : captain ? 0.32 : 0.27
    const flight = Math.max(0, (phase - planted) / (1 - planted))
    const spring = 4 * flight * (1 - flight)
    const bend = Math.sin(Math.PI * Math.min(phase / planted, 1))
    const lift = spring * (guard || trip ? 1 : march ? 22 : frenzy ? 15 : 6)
    const lean = trip ? -0.48 : banner ? 0 : strike ? 0.18 * (1 - spring) : guard ? 0.14 : 0.05
    c.translate(0, -lift)
    for (let side = -1; side <= 1; side += 2) {
        const step = side * beat
        const x = (march ? 20 : 14) * step + side * 3
        const heel = Math.max(0, -side * Math.sin(t * Math.PI)) * (march ? 21 : 14)
        // Two tapered links, one continuous silhouette from the hip to a flat foot.
        const knee = 0.63 * x + 7 + 6 * bend
        c.beginPath()
        c.moveTo(-6, -41 + bend * 10)
        c.lineTo(knee - 5, -21 - heel * 0.7 + bend * 4)
        c.lineTo(x - 4, -heel)
        c.lineTo(x + 14, -heel)
        c.lineTo(x + 4, -heel - 6)
        c.lineTo(knee + 5, -22 - heel * 0.7 + bend * 4)
        c.lineTo(6, -43 + bend * 10)
        c.fillStyle = black
        c.fill()
    }
    push(0, -36 + bend * 10 + (guard ? 5 : 0), 1, lean + 0.073 * beat)
    // Torn mantles stream backward, opening on the sung reply.
    push(0, -10, 1, 0.18 * Math.sin(t * tau - 0.7) + (march ? 0.22 : 0))
    path('M4 1L-34 -16L-22 0L-37 -3L-12 10L-23 15L6 12Z', black)
    c.restore()
    path('M-9 -18L10 -19L14 -4L6 7L-16 4Z', black)
    push(1, -15, 1, trip ? 0.54 : action !== 'Idle' && !guard ? -0.16 * (1 - spring) : 0)
    path(
        'M-5 5L-14 -9L-37 -18L-23 -23L-45 -43L-29 -40L-37 -54L-11 -46L0 -20L29 -51' +
            'L21 -31L30 -33L18 -17L37 -6L12 -8L9 4Z',
        black,
    )
    c.restore()
    path('M-19 -6L-3 -18L2 -14L-16 1Z', bone)
    const drum = captain || id % 5 === 0
    const arm = trip ? 0.6 : banner ? 0 : -0.23 * beat - (drum && !guard ? 0.29 : 0)
    push(6, -7, 1, arm)
    path('M-4 0L13 11L32 3L31 -4L12 3L0 -6Z', black)
    push(30, 0)
    const sway = lean + 0.073 * beat + arm
    if (banner) {
        c.rotate(0.065 - sway + 0.04 * beat)
        standard(t, id === 2)
    } else if (guard && captain) {
        c.rotate(0.16 - sway)
        path('M-5 -29L18 -40L28 -17L26 15L5 31L-2 22L6 -7Z', black)
    } else if (drum) {
        path('M-6 4L25 -1L21 20L-2 25Z', black)
        push(-6, 0, 1, 0.21 + (1 - spring) * 1.31)
        path('M-2 2L-3 -29L-7 -32L-5 -41L4 -43L8 -34L3 -30L2 3Z', black)
        c.restore()
    } else if (guard || id % 5 === 3 || id === 1) {
        path('M-4 -16L6 -20L11 -7L7 13L0 18L-5 10L-1 -5Z', black)
    } else {
        // Punch upward in the gap between crests. A level thrust would disappear
        // into the next marcher at the tight spacing on the first few beats.
        c.rotate((strike ? 0.15 - 0.08 * spring : 0.072 + 0.027 * beat) - sway)
        if (strike) {
            c.translate(0, -28 + 25 * spring)
        }
        path('M-2 32V-71L-7 -70L0 -95L8 -71L2 -72L2 34Z', black)
        if (id % 5 === 4) {
            path('M0 -85L13 -86L16 -72L5 -74Z', black)
        }
    }
    c.restore()
    c.restore()
    c.restore()
}

export function procession(
    x: number,
    y: number,
    size: number,
    t: number,
    action: Action,
    frenzy: boolean,
    tall: boolean,
) {
    const count = tall ? 7 : 10
    const room = size * 25
    const spacing = (x - room - (tall ? 87 : 67)) / (count - 1)
    for (let i = count - 1; i >= 0; i--) {
        const scale = i === 0 ? size * 1.27 : size * (1 - (i % 3) * 0.082)
        push(x - i * spacing - (i ? room : 0), y, scale)
        c.scale(i === 0 ? 0.89 : Math.min(0.88, spacing / (scale * 101)), 1)
        marcher(t, i, action, frenzy)
        c.restore()
    }
    // Small showers of soil only at footfall.
    const age = t % 1
    if (age < 0.32 && action !== 'Idle') {
        for (let i = 1; i < count; i++) {
            const dx = 88 * age + (i % 3) * 7
            push(x - i * spacing - room - dx, y - size * 24 * Math.sin(9.8 * age), size * (1 - 3 * age))
            path('M-8 0L-4 -6L4 -3L2 2ZM-16 4L-22 -5L-14 1Z', black)
            c.restore()
        }
    }
}
