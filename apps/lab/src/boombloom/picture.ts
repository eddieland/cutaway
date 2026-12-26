import { section } from './clock.ts'
import { hud, text } from './hud.ts'
import { cream, red, gold, green, tau, resize, ink, c, push, path, disk, spark, portrait, widePhone } from './ink.ts'
import { title } from './lettering.ts'
import type { Round } from './round.ts'
import { landscape, shore, weather } from './scenery.ts'
import { army, foe } from './troupe.ts'

function note(x: number, y: number, s: number): void {
    push(x, y, s, 0.31)
    disk(0, 0, 11, ink)
    path('M8 0V-44Q27 -42 25 -26', '', 7)
    c.restore()
}
export function draw(): void {
    const h = resize()
    if (portrait.matches) {
        const y = h * 0.607
        const scale = Math.min(1.6, h / 1510)
        landscape(h, y, 0.4, 0, 0, false)
        shore(h, y, 0, 0, true, 0)
        army(441, y - 8, scale * 0.94, 1.8, 'March', true, true)
        foe(1120, y - 8, scale * 0.81, 0.38, 0, 0, true, 0)
        title(h * 0.265, scale)
        note(116, h * 0.422, 1.6)
        note(212, h * 0.451, 1)
        note(865, h * 0.433, 1.16)
        return
    }
    const y = h * 0.79
    const size = Math.min(1, h / 840)
    landscape(h, y, 0.4, 0, 0, false)
    shore(h, y, 0, 0, true, 0)
    army(358, y - 8, 1.22 * size, 1.8, 'March', true, true)
    foe(1190, y - 8, size * 0.98, 0.38, 0, 0, true, 0)
    title(h * 0.301, size * 0.925)
    note(211, h * 0.424, 1)
    note(271, h * 0.452, 0.64)
    note(1047, h * 0.412, 0.74)
    spark(909, h * 0.55, 1.3)
}

export function scene(round: Round, beat: number): number {
    const h = resize()
    const t = Math.max(0, beat + 4)
    const phase = t % 1
    const phrase = round.phrases[Math.max(0, Math.floor(beat / 8))]
    if (!phrase) {
        return -1
    }
    const { before, after, call } = phrase
    const step = beat % 8
    const answer = step >= 4
    const action = answer ? call.order : 'Idle'
    const glow = step >= 5 ? after.frenzy : before.frenzy
    const tall = portrait.matches
    const y = h * (tall ? 0.51 : widePhone.matches ? 0.62 : 0.667)
    const field = tall ? y / 0.667 : h
    const lift = answer ? (step - 4) / 4 : 0
    const travel = phrase.startX + 96 * after.steps * lift
    const size = tall ? Math.min(1.82, h / 1580) : Math.min(1.13, h / 756)
    const hit = step >= 6 ? Math.exp(-(step - 6) * 5) : 0
    const fall = step >= 6 && after.damage >= before.foe && !before.cleared
    const danger = step >= 6 ? after.danger : before.danger
    const gap = before.gap - after.steps * lift
    const foeX = (tall ? 1080 + 19 * gap : 1006 + 52 * gap) + hit * (after.damage ? 62 : 0)
    const leader = (tall ? 565 - 13 * gap : 654 - 36 * gap) + (action === 'Strike' ? 90 * Math.sin(Math.PI * lift) : 0)
    landscape(field, y, t, before.stage, travel, glow)
    weather(field, t, before.stage, before.wind)
    shore(h, y, before.stage, travel, false, t)
    // The incoming instrument is already playing, pull its landscape across the last answer.
    if (before.stage < 2 && beat % section > section - 4) {
        const slide = ((beat % section) - section + 4) / 4
        c.save()
        c.beginPath()
        c.rect(1440 * (1 - slide * slide), 0, 1440, h)
        c.clip()
        landscape(field, y, t, before.stage + 1, travel, glow)
        weather(field, t, before.stage + 1, after.wind)
        shore(h, y, before.stage + 1, travel, false, t)
        c.restore()
    }
    const foeSize = (before.boss ? 0.82 : 0.53) * size
    const strike = before.danger && answer ? Math.max(0, 1 - Math.abs(step - 6) * 2) : 0
    if (before.boss && !before.cleared) {
        const dust = 1 - Math.exp(-5 * phase)
        const foot = foeX - 115 * strike + foeSize * (Math.floor(t) % 2 ? 147 : -143)
        for (let i = -1; i <= 1; i += 2) {
            disk(foot + i * 60 * dust, y - 34 * Math.sin(Math.PI * dust), 14 * (1 - dust), cream)
        }
    }
    if (!before.cleared) {
        foe(
            foeX - 115 * strike,
            y,
            foeSize * (fall ? 2 * (1 - lift) : 1),
            t,
            danger ? 0.75 + 0.25 * Math.sin(t * Math.PI) : 0,
            hit,
            before.boss,
            before.stage,
        )
    }
    army(leader - (after.hurt ? 68 * hit : 0), y, 0.96 * size, t, action, answer, false, tall)
    if (fall && before.boss) {
        push(foeX, y - 180 - 145 * (step - 6), 0.8 + phase * 0.4, 0.09)
        path('M-40 21L-56 -30L-19 -11L0 -47L22 -12L58 -32L40 21Z', gold, 7)
        spark(0, -4, 1)
        c.restore()
    }
    if (danger) {
        text('!', foeX - 221 * foeSize, y - 289 * foeSize, tall ? 118 : 80, red, tall ? 19 : 12)
    }
    if (after.damage > 0 && answer) {
        const flight = Math.min(1, Math.max(0, step - 5))
        const x = leader + flight * (foeX - leader - 40)
        const sy = y - size * (76 + 112 * Math.sin(flight * Math.PI))
        if (step < 6) {
            spark(x, sy, 2.48, gold)
            disk(x, sy, 11, cream, 5)
        }
        if (hit > 0) {
            for (let i = 0; i < 10; i++) {
                const angle = (i * tau) / 10
                spark(
                    foeX + 129 * (1 - hit) * Math.sin(angle),
                    sy + 119 * (1 - hit) * Math.cos(angle),
                    hit * 6,
                    i % 2 === 0 ? cream : gold,
                )
            }
        }
    }
    if (step >= 6 && beat >= 32) {
        const font = tall ? 84 : 54
        const labelY = y - (205 + 46 * (step - 6)) * size
        if (after.damage) {
            text(`−${after.damage}`, foeX + 114, labelY - 16, font, gold, 10)
        }
        if (after.hurt) {
            text(`−${after.hurt}`, leader, labelY, font, red, 10)
        }
        if (after.heal) {
            text(`+${after.heal}`, leader - 120, labelY, font, green, 10)
        }
    }
    if (answer && call.order !== 'Miss') {
        note(leader + 105, y - 172 * size - phase * 34, tall ? 1.2 : 0.68)
        note(leader - 235, y - 150 * size - phase * 39, tall ? 0.95 : 0.5)
    }
    return hud(h, beat, phrase, round.drums, glow)
}
