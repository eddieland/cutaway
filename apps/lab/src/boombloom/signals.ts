import type { Battle } from './battle.ts'
import { patterns } from './clock.ts'
import { black, bone, c, colors, controls, path, portrait, push } from './ink.ts'
import { cuts, print } from './paper.ts'

const letters = 'ASJK'
const orders = ['March', 'Strike', 'Guard', 'Bloom'] as const

function slip(x: number, y: number, r: number, fill: string, pad = -1) {
    push(x, y, r / 50)
    path(cuts[pad] ?? 'M-41 -38L39 -40L42 36L-38 40Z', fill)
    c.restore()
}

export function seal(x: number, r: number, pad: number, wrong: boolean, good: boolean, now: boolean) {
    if (now) {
        push(x, 0)
        path('M-18 -68L18 -68L0 -50Z', bone)
        c.restore()
    }
    const fill = wrong ? '#94211a' : (colors[pad] ?? (now ? bone : '#5d4845'))
    slip(x, 0, r - 2, fill, wrong ? -1 : pad)
    if (pad >= 0 || wrong) {
        const y = pad === 0 && !wrong ? 0.09 * r : 0
        print(wrong ? '×' : letters.charAt(pad), x, y, now ? 50 : 38, wrong ? bone : black)
    } else {
        slip(x, 0, 6, now ? black : bone)
    }
    if (good) {
        push(x + 31, -33, 0.84)
        path('M-19 -14L19 -19L18 18L-16 17Z', black)
        path('M-13 -4L-3 3L12 -13L15 -9L0 13L-6 13Z', bone)
        c.restore()
    }
}

export function gesture(x: number, phase: number, point: boolean) {
    push(point ? x : 0, 102 + 11 * Math.sin(phase * Math.PI))
    if (point) {
        // Index to the left of three tucked fingers. The thumb sweeps out to the side.
        path(
            'M-8 -43L-3 -52L7 -51L10 -44L9 -20L19 -22L26 -13L36 -14L42 -6L52 -3L49 17' +
                'L29 30L0 27L-29 -1L-24 -10L-13 -8L-5 0Z',
            black,
        )
        path('M0 31L31 33L29 44L3 43Z', black)
        path('M13 -15L18 4L16 -13ZM27 -9L30 7L31 -6ZM38 -5L41 9L42 -3Z', bone)
    } else {
        path('M-47 -12L-32 -13L-5 -35L-6 34L-30 13L-47 12ZM1 -17L20 -4L18 7L2 17L9 0Z', black)
        path('M10 -32L42 -10L43 7L11 32L30 5L29 -5Z', black)
    }
    c.restore()
}

export function counts(step: number) {
    for (let i = 0; i < 8; i++) {
        push((i - 3.5) * 39, 0, i === step ? 1.37 : 0.77)
        path('M-6 -14L9 -14L5 14L-10 14Z', i === step ? '#ff5128' : i < 4 ? bone : '#ffcd26')
        c.restore()
    }
}

export function commands(y: number, active: string, scale: number) {
    push(720, y, scale)
    for (let k = 0; k < 4; k++) {
        const name = orders[k] ?? 'March'
        push(k % 2 ? 167 : -158, k < 2 ? -31 : 31)
        if (active === name) {
            path('M-157 -19L-19 -24L-24 21L-148 23Z', bone)
        }
        print(name, -87, 0, 26, active === name ? black : bone)
        for (let i = 0; i < 4; i++) {
            const idx = Number(patterns[name][i])
            const x = 4 + i * 40
            slip(x, 0, 18, colors[idx] ?? bone, idx)
            print(letters.charAt(idx), x, idx === 0 ? 2 : 0, 20)
        }
        c.restore()
    }
    c.restore()
}

function meter(x: number, y: number, w: number, ratio: number, enemy: boolean) {
    push(x, y, w / 300)
    if (enemy) {
        c.translate(300, 0)
        c.scale(-1, 1)
        path('M-32 16L-33 -23L-11 -9L10 -24L8 4L-9 19L-12 6Z', black)
    } else {
        path('M-34 -18L-25 -27L-12 1L-3 -26L9 -19L0 4L-13 22L-26 8Z', black)
    }
    path('M10 -9L300 -14L290 10L17 12Z', bone)
    if (ratio > 0) {
        push(10, 0)
        c.scale(ratio, 1)
        path('M0 -9L290 -14L280 10L7 12Z', black)
        c.restore()
    }
    c.restore()
}

const lands = ['Marsh', 'Ice', 'Works']
const turns = Array.from({ length: 22 }, (_, i) => `${i + 1}/22`)
const gaps = ['In range', '1 to go', '2 to go', '3 to go', '4 to go']
const scores = new WeakMap<Battle, { points: string; chain: string; damage: string; life: string }>()
export function report(h: number, t: number, before: Battle, state: Battle, hp: number, glow: boolean) {
    const tall = portrait.matches
    const y = tall ? controls.centerY : h * 0.072
    const scale = tall
        ? Math.min(1.44, (1440 - controls.width) / 734)
        : Math.min(0.89, (1440 - controls.width - 953) / 343)
    const right = tall ? 395 * scale : 942
    meter(tall ? 64 * scale : 352 - 300 * scale, y, 300 * scale, state.hp / 100, false)
    if (!before.cleared) {
        meter(right, y, 300 * scale, hp / before.maxFoe, true)
    }
    if (t < 34) {
        return
    }
    let score = scores.get(state)
    if (!score) {
        score = {
            points: `${state.score} PT`,
            chain: `Frenzy ×${state.combo}`,
            damage: state.damage ? `-${state.damage}` : '',
            life: state.hurt ? `-${state.hurt}` : state.heal ? `+${state.heal}` : '',
        }
        scores.set(state, score)
    }
    const wind = state.wind > 0 ? 'Tailwind' : state.wind < 0 ? 'Headwind' : 'Calm'
    const hint = state.cleared ? (state.wind < 0 ? 'Harvest' : 'Parade') : state.danger ? 'Guard!' : gaps[state.gap]
    const row = y + h * (tall ? 0.045 : 0.061)
    const next = row + h * (tall ? 0.032 : 0.061)
    const reach = tall ? 1190 : right + 145 * scale
    const size = tall ? Math.min(54, h * 0.021) : Math.min(25, h * 0.036)
    print(turns[before.turn % turns.length] ?? '', tall ? 240 : 95, row, size)
    print(score.points, tall ? 720 : 287, row, size)
    print(wind, tall ? 720 : 275, next, size * 0.86)
    if (glow && state.frenzy) {
        push(tall ? 240 : 113, next, size / 25)
        path('M-88 -15L88 -17L82 16L-82 18Z', black)
        print(score.chain, 0, 0, 21, bone)
        c.restore()
    }
    if (state.danger) {
        push(reach, tall ? next : row, size / 25)
        path('M-86 -17L85 -22L72 17L-75 22Z', black)
        c.restore()
    }
    print(hint ?? '', reach, tall ? next : row, size, state.danger ? bone : black)
    if (t % 8 >= 2 && t % 8 < 4) {
        const offset = ((t % 8) - 2) * size * 0.45
        const labelY = h * (tall ? 0.301 : 0.252) - offset
        if (score.damage) {
            print(score.damage, 1274, labelY, size * 1.2)
        }
        if (score.life) {
            print(score.life, 175, labelY, size * 1.2)
        }
    }
    if (tall) {
        print(lands[before.stage] ?? '', reach, row, size)
    }
}
