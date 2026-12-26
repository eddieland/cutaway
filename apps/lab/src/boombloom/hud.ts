import { at, patterns, windowSec } from './clock.ts'
import type { Drums } from './clock.ts'
import { black, c, controls, path, push, portrait, widePhone } from './ink.ts'
import { print } from './paper.ts'
import type { Phrase } from './round.ts'
import { commands, counts, gesture, report, seal } from './signals.ts'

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
    const tall = portrait.matches
    const size = tall ? Math.min(2.42, h / 1230) : Math.min(1, h / (widePhone.matches ? 736 : 804))
    const center = tall ? h * 0.173 + controls.centerY : h * 0.156
    push(720, center, size)
    path('M-246 -46L229 -52L242 43L-224 53Z', black)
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
        const r = now ? 50 + 9 * (1 - phase) ** 2 : 38
        seal(x, r, pad, wrong, good && call, now)
    }
    if (tutorial) {
        gesture(((call ? n : 0) - 1.5) * 112, phase, call || inviting)
        if (t < 33) {
            c.translate(0, (tall ? h * 0.59 - center : h * 0.72) / size)
            counts(step)
        }
    } else {
        const result = call ? (at(t - 4) - drums.last < 0.35 ? drums.feedback : '') : phrase.after.result
        print(call ? 'Your beat' : 'Chorus', 0, -89, 27)
        print(result, 0, 92, 36)
    }
    c.restore()
    return inviting ? 0 : preview ? Number(goal[n]) : -1
}

export function hud(h: number, beat: number, phrase: Phrase, drums: Drums, glow: boolean): number {
    const t = Math.max(0, beat + 4)
    const { before, after } = phrase
    const active = beat % 8 >= 4 ? phrase.call.order : ''
    if (beat >= 29) {
        if (portrait.matches) {
            commands(0.584 * h, active, Math.min(2.05, h / 1280))
        } else {
            commands(0.854 * h, active, Math.min(0.99, h / 708))
        }
    }
    const ready = beat % 8 >= 6
    report(h, t, before, ready ? after : before, ready ? before.foe - after.damage : before.foe, glow)
    return rhythm(t, drums, phrase, h)
}
