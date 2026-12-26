import type { Battle } from './battle.ts'
import { at, patterns, section, windowSec } from './clock.ts'
import type { Drums, Order } from './clock.ts'
import { black } from './fen.ts'
import {
    controls,
    c,
    colors,
    cream,
    disk,
    gold,
    green,
    ink,
    path,
    pink,
    push,
    red,
    portrait,
    widePhone,
} from './ink.ts'
import { print } from './paper.ts'
import type { Phrase } from './round.ts'
import { commands, counts, gesture, report, seal } from './signals.ts'

const letters = 'ASJK'
const titles = ['Lotus Marsh', 'Howling Ice', 'Cinder Works']
const orders: Order[] = ['March', 'Strike', 'Guard', 'Bloom']
const captions = new WeakMap<Battle, { score: string; chain: string; hint: string }>()
function labels(state: Battle) {
    let lines = captions.get(state)
    if (!lines) {
        const hint = state.cleared
            ? state.wind < 0
                ? 'Harvest'
                : 'Parade'
            : state.danger
              ? 'Guard!'
              : state.gap
                ? `${state.gap} to go`
                : 'In range'
        lines = { score: `${state.score} pts`, chain: `FRENZY ×${state.combo}`, hint }
        captions.set(state, lines)
    }
    return lines
}
const calls = Array.from({ length: section / 8 }, (_, i) => `Call ${i + 1}/22`)
const fonts = new Map<number, string>()

export function text(value: string, x: number, y: number, size: number, fill = cream, edge = 0): void {
    let font = fonts.get(size)
    if (!font) {
        font = `1000 ${size}px "Arial Black", Arial, sans-serif`
        fonts.set(size, font)
    }
    c.font = font
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    if (edge) {
        c.strokeStyle = ink
        c.lineWidth = edge
        c.strokeText(value, x, y)
    }
    c.fillStyle = fill
    c.fillText(value, x, y)
    c.lineWidth = size * 0.038
    c.strokeStyle = fill
    c.strokeText(value, x, y)
}

function box(x: number, y: number, w: number, h: number, r: number, fill: string, width = 0): void {
    c.beginPath()
    c.roundRect(x, y, w, h, r)
    c.fillStyle = fill
    c.fill()
    if (width) {
        c.lineWidth = width
        c.strokeStyle = ink
        c.stroke()
    }
}

function recipe(x: number, y: number, order: Order, active: boolean): void {
    push(x, y)
    if (active) {
        box(-146, -26, 295, 52, 27, cream)
    }
    text(order.toUpperCase(), -80, 1, 24, active ? ink : cream)
    for (let k = 0; k < 4; k++) {
        const idx = Number(patterns[order][k])
        const cx = 2 + 35 * k
        disk(cx, 0, 17, colors[idx] ?? cream, 2)
        text(letters.charAt(idx), cx, 1, 22, ink)
    }
    c.restore()
}

function leaflet(y: number, active: string, scale: number): void {
    push(720, y, scale)
    box(-327, -69, 654, 138, 46, ink)
    for (let k = 0; k < 4; k++) {
        const name = orders[k] ?? 'March'
        recipe(k % 2 === 0 ? -151 : 161, k < 2 ? -29 : 29, name, name === active)
    }
    c.restore()
}

function hand(x: number, y: number, s: number): void {
    push(x, y, s)
    path('M-28 -36Q-41 -38 -41 -24L-37 1L-15 24V51Q-5 72 5 51V15Q25 33 33 19Q37 12 30 6L10 -28Z', cream, 6)
    path('M-29 -16V-34Q-20 -49 -12 -35V-22V-39Q-5 -52 5 -40V-20', cream, 5)
    c.restore()
}

function listen(x: number, y: number, t: number): void {
    push(x, y, 1 + 0.08 * Math.sin(t * Math.PI))
    disk(0, 0, 56, cream, 7)
    path('M-25 9V-4L-14 -5L3 -24V23L-14 8Z', ink, 4)
    path('M14 -12Q27 0 14 12 M24 -21Q45 0 24 21', '', 6)
    c.restore()
}
function rhythm(t: number, drums: Drums, phrase: Phrase, h: number): number {
    const phase = t % 1
    const step = Math.floor(t) % 8
    const demo = t < 4
    const call = !demo && step >= 4
    const tutorial = t < 36
    const n = Math.floor(t) % 4
    const first = phrase.before.turn * 8
    const inviting = tutorial && step === 3 && t < 32 && phase > 0.4
    const goal = inviting || call || phrase.call.order === 'Miss' ? patterns.March : patterns[phrase.call.order]
    const preview = tutorial && (demo || call || inviting)
    const cut = phrase.before.stage === 0
    const tall = portrait.matches
    const size = tall ? Math.min(2.42, h / 1230) : Math.min(1, h / (widePhone.matches ? 736 : 804))
    const center = tall ? h * 0.173 + controls.centerY : h * 0.156
    push(720, center, size)
    if (cut) {
        path('M-246 -46L229 -52L242 43L-224 53Z', black)
    } else {
        box(-227, -42, 454, 92, 46, ink)
    }
    for (let i = 0; i < 4; i++) {
        const x = (i - 1.5) * 112
        const now = n === i
        const hit = drums.pads[first + i] ?? -1
        const good =
            hit >= 0 &&
            Math.abs(drums.offsets[first + i] ?? 0) <= windowSec &&
            (!tutorial || !call || hit === Number(goal[i]))
        const show = preview || (!call && phrase.call.order !== 'Miss')
        const pad = call && good ? hit : show ? Number(goal[i]) : -1
        const wrong = !inviting && !demo && !good && (hit !== -1 || !call || i < n)
        const color = wrong ? '#b94662' : (colors[pad] ?? '#4a3861')
        const r = now ? 50 + 9 * (1 - phase) ** 2 : 38
        if (cut) {
            seal(x, r, pad, wrong, good && call, now)
            continue
        }
        disk(x, 0, r, now ? cream : ink, 6)
        disk(x, 0, r - 7, color, 3)
        if (wrong || pad >= 0) {
            text(wrong ? '×' : letters.charAt(pad), x, 2, now ? 48 : 36, wrong ? cream : ink)
        } else {
            disk(x, 0, 8, now ? gold : cream)
        }
        if (good && !demo && call) {
            push(x + 24, -27, 0.68)
            disk(0, 0, 20, green, 4)
            path('M-10 0L-3 7L9 -7', '', 6)
            c.restore()
        }
    }
    if (tutorial) {
        if (cut) {
            gesture(((call ? n : 0) - 1.5) * 112, phase, call || inviting)
        } else if (call || inviting) {
            hand(((call ? n : 0) - 1.5) * 112, 83 + 20 * Math.sin(Math.PI * phase), -0.95)
        } else {
            listen(0, 118, t)
        }
        // A graphic relay: demonstrate, invite the hands, then pass the beat back to the band.
        if (t < 33) {
            const y = (tall ? h * 0.59 - center : h * 0.72) / size
            if (cut) {
                c.translate(0, y)
                counts(step)
            } else {
                for (let i = 0; i < 8; i++) {
                    disk((i - 3.5) * 35, y, i === step ? 14 : 9, i >= 4 ? gold : cream, 4)
                }
            }
        }
    } else {
        const result = call ? (at(t - 4) - drums.last < 0.35 ? drums.feedback : '') : phrase.after.result
        if (cut) {
            print(call ? 'Your beat' : 'Chorus', 0, -89, 27)
            print(result, 0, 92, 36)
        } else {
            text(call ? 'YOUR BEAT' : 'CHORUS', 0, -84, 31, cream, 9)
            text(result, 0, 94, 42, result === 'Perfect' ? green : cream, 10)
        }
    }
    c.restore()
    return inviting ? 0 : preview ? Number(goal[n]) : -1
}
function meter(x: number, y: number, ratio: number, enemy: boolean, size = 1): void {
    push(x, y, size)
    box(0, -17, 290, 34, 20, ink)
    if (ratio > 0) {
        box(6, -11, Math.max(4, 278 * ratio), 22, 10, enemy ? pink : green)
    }
    if (enemy) {
        push(284, -2, 0.82)
        path('M-26 -31L-8 -21H9L26 -31L28 5L0 30L-30 4Z', pink, 7)
        path('M-17 -6L-7 0M17 -6L7 0', '', 6)
        c.restore()
    } else {
        path('M0 21C-66 -24 -7 -42 0 -16 C18 -43 60 -17 0 21Z', red, 6)
    }
    c.restore()
}
function status(h: number, t: number, before: Battle, after: Battle, ready: boolean, glow: boolean): void {
    const outcome = ready ? after : before
    const hp = ready ? before.foe - after.damage : before.foe
    if (before.stage === 0) {
        report(h, t, before, outcome, hp, glow)
        return
    }
    const forecast = outcome.wind > 0 ? 'Tailwind  →' : outcome.wind < 0 ? '←  Headwind' : 'Calm'
    const turn = before.turn % calls.length
    if (portrait.matches) {
        push(0, controls.centerY, Math.min(1.5, (1440 - controls.width) / 686))
        meter(62, 0, outcome.hp / 100, false)
        if (!before.cleared) {
            meter(370, 0, hp / before.maxFoe, true)
        }
        c.restore()
        if (t >= 34) {
            const lines = labels(outcome)
            const y = controls.centerY + h * 0.047
            const row = controls.centerY + h * 0.077
            text(titles[before.stage] ?? '', 249, y, 52, cream, 13)
            text(lines.score, 249, row, 49, gold, 13)
            text(calls[turn] ?? '', 720, y, 48, turn > 18 ? pink : cream, 12)
            if (glow && outcome.frenzy) {
                text(lines.chain, 720, row, 51, gold, 13)
            }
            text(forecast, 1191, y, 51, cream, 13)
            text(lines.hint, 1191, row, 54, outcome.danger ? pink : cream, 13)
        }
        return
    }
    const y = h * 0.096
    const scale = widePhone.matches ? Math.max(0.5, Math.min(1, (1440 - controls.width - 944) / 310)) : 1
    meter(63 + 290 * (1 - scale), y, outcome.hp / 100, false, scale)
    if (!before.cleared) {
        meter(944, y, hp / before.maxFoe, true, scale)
    }
    if (t >= 34) {
        text(titles[before.stage] ?? '', 197, y + 49, 29, cream, 8)
        const lines = labels(outcome)
        text(lines.score, 108, y + 87, 25, gold, 7)
        text(calls[turn] ?? '', 274, y + 87, 25, turn > 18 ? pink : cream, 7)
        if (glow && outcome.frenzy) {
            text(lines.chain, 197, y + 131, 32, gold, 9)
        }
        text(forecast, 1090, y + 49, 28, cream, 8)
        text(lines.hint, 1090, y + 89, 31, outcome.danger ? pink : cream, 8)
    }
}
export function hud(h: number, beat: number, phrase: Phrase, drums: Drums, glow: boolean): number {
    const t = Math.max(0, beat + 4)
    const { before, after } = phrase
    const active = beat % 8 >= 4 ? phrase.call.order : ''
    if (beat >= 29) {
        const show = before.stage === 0 ? commands : leaflet
        if (portrait.matches) {
            show(0.584 * h, active, Math.min(2.05, h / 1280))
        } else {
            show(0.854 * h, active, Math.min(0.99, h / 708))
        }
    }
    status(h, t, before, after, beat % 8 >= 6, glow)
    return rhythm(t, drums, phrase, h)
}
