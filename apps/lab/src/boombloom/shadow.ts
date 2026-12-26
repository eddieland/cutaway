import { section } from './clock.ts'
import type { Drums } from './clock.ts'
import { black, bone, fen } from './fen.ts'
import { hud } from './hud.ts'
import { c, path, portrait, push, widePhone } from './ink.ts'
import { cutButtons, printTitle } from './paper.ts'
import { procession } from './procession.ts'
import type { Phrase } from './round.ts'
import { landscape, shore, weather } from './scenery.ts'
import { wader } from './wader.ts'

cutButtons()

export function cover(h: number) {
    const tall = portrait.matches
    const y = h * (tall ? 0.766 : 0.805)
    document.body.classList.add('shadow')
    fen(h, y, 1.3, 0, 0, false, true, tall)
    const size = Math.min(tall ? 1.43 : 1.2, y / (tall ? 742 : 579))
    wader(1120, y, size, 0.27, true, false, 0)
    procession(tall ? 639 : 661, y, tall ? 1.6 : Math.min(1.06, h / 793), 4.12, 'March', false, tall)
    if (tall) {
        printTitle(720, h * 0.244, Math.min(2.37, h / 1090))
    } else {
        printTitle(419, h * 0.303, Math.min(1.39, h / 689))
    }
}

function splinters(x: number, y: number, t: number, size: number, color: string) {
    for (let i = 0; i < 13; i++) {
        const angle = i * 2.4
        const radius = (35 + 140 * t) * size
        push(x + Math.cos(angle) * radius, y + Math.sin(angle) * radius, size * (1 - t), angle)
        path('M-21 -3L30 -7L71 1L7 5Z', color)
        c.restore()
    }
}

export function shadow(h: number, beat: number, phrase: Phrase, drums: Drums, glow: boolean) {
    const { before, after, call } = phrase
    const tall = portrait.matches
    const t = Math.max(0, beat + 4)
    const step = beat % 8
    const answer = step >= 4
    const action = answer ? call.order : 'Idle'
    const y = h * (tall ? 0.511 : widePhone.matches ? 0.638 : 0.664)
    const move = answer ? (step - 4) / 4 : 0
    const advance = move - 0.025 * Math.sin(move * Math.PI * 8)
    const travel = phrase.startX + 96 * after.steps * advance
    const gap = before.gap - after.steps * advance
    const size = tall ? Math.min(1.6, y / 635) : Math.min(1.12, y / 438)
    const impact = step >= 6 ? Math.exp(-5 * (step - 6)) : 0
    const recoil = (after.hurt ? -40 : after.damage ? 22 : 0) * impact
    const leader = (tall ? 707 - 14 * gap : 764 - 31 * gap) + recoil
    const lunge = action === 'Strike' ? Math.sin(move * Math.PI) * 68 : 0
    const rush = before.danger && answer ? Math.max(0, 1 - Math.abs(step - 6) * 2) : 0
    const boss = before.boss
    const foeSize = Math.min(tall ? 1.31 : 1.05, y / (tall ? 773 : 658)) * (boss ? 1 : 1.07)
    const foeX = 1118 + (boss ? 10 : 17) * gap + (after.damage ? 50 * impact : 0) - rush * 92
    const falling = step >= 6 && after.damage >= before.foe
    const danger = step < 6 ? before.danger : after.danger
    fen(h, y, t, travel, before.wind, glow, false, tall)
    if (!before.cleared) {
        push(foeX, y)
        if (falling) {
            c.scale(1, 2 * (1 - move))
        }
        wader(0, 0, foeSize, t, boss, danger, rush)
        c.restore()
    }
    procession(leader + lunge, y, size, t, action, glow, tall)
    if (answer && action !== 'Miss' && t % 1 < 0.52) {
        const age = t % 1
        push(leader + lunge + (62 + age * 33) * size, y - (104 + 25 * age) * size, size * (1 - 1.9 * age))
        path('M-8 0L2 -25L10 -22ZM0 6L21 -7L25 1Z', black)
        c.restore()
    }
    if (answer && after.damage && step >= 5 && step < 6) {
        const f = step - 5
        push(leader + 56 + (foeX - leader - 80) * f, y - (86 + 85 * Math.sin(f * Math.PI)) * size, size, f - 0.5)
        path('M-72 -4L-19 -4V-10L21 0L-21 10V4H-72Z', black)
        c.restore()
    }
    if (step >= 6 && step < 7 && (after.damage || after.hurt)) {
        const x = after.damage ? foeX - (boss ? 196 : 128) * foeSize : leader
        splinters(x, y - 92 * size, step - 6, size * 0.56, after.damage ? bone : black)
    }
    if (step >= 6 && step < 7 && after.heal) {
        splinters(leader - 160, y - 90 * size, step - 6, size, bone)
    }
    if (beat > section - 4) {
        const slide = (beat - section + 4) / 4
        c.save()
        c.beginPath()
        c.rect(1440 * (1 - slide * slide), 0, 1440, h)
        c.clip()
        const shoreY = h * (tall ? 0.51 : widePhone.matches ? 0.62 : 0.667)
        const field = tall ? shoreY / 0.667 : h
        landscape(field, shoreY, t, 1, travel, glow)
        weather(field, t, 1, after.wind)
        shore(h, shoreY, 1, travel, false, t)
        c.restore()
    }
    return hud(h, beat, phrase, drums, glow)
}
