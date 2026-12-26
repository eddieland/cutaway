import { section } from './clock.ts'
import { fen } from './fen.ts'
import { hud } from './hud.ts'
import { black, bone, c, path, portrait, push, resize, widePhone } from './ink.ts'
import { mountain, iceFoe } from './mountain.ts'
import { cutButtons, printTitle } from './paper.ts'
import { procession } from './procession.ts'
import type { Round } from './round.ts'
import { wader } from './wader.ts'
import { works, forgeFoe } from './works.ts'

const marsh = { backdrop: fen, foe: wader }
const lands = [marsh, { backdrop: mountain, foe: iceFoe }, { backdrop: works, foe: forgeFoe }]

cutButtons()

export function draw() {
    const h = resize()
    const tall = portrait.matches
    const y = h * (tall ? 0.766 : 0.805)
    fen(h, y, 1.3, 0, 0, false, true)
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

export function scene(round: Round, beat: number): number {
    const h = resize()
    const phrase = round.phrases[Math.max(0, Math.floor(beat / 8))]
    if (!phrase) {
        return -1
    }
    const { before, after, call } = phrase
    const tall = portrait.matches
    const t = Math.max(0, beat + 4)
    const step = beat % 8
    const glow = step >= 5 ? after.frenzy : before.frenzy
    const answer = step >= 4
    const action = answer ? call.order : 'Idle'
    const y = h * (tall ? 0.511 : widePhone.matches ? 0.638 : 0.664)
    const move = answer ? (step - 4) / 4 : 0
    const advance = move - 0.025 * Math.sin(move * Math.PI * 8)
    const travel = phrase.startX + 96 * after.steps * advance
    const crossing = Math.max(0, ((beat % section) - section + 4) / 4)
    const gap = Math.max(0, before.gap - after.steps * advance)
    const spacing = gap + (after.stage === before.stage ? 0 : (after.gap - gap) * crossing * crossing)
    const size = tall ? Math.min(1.6, y / 635) : Math.min(1.12, y / 438)
    const impact = step >= 6 ? Math.exp(-5 * (step - 6)) : 0
    const recoil = (after.hurt ? -40 : after.damage ? 22 : 0) * impact
    const leader = (tall ? 691 - 10 * spacing : 749 - 27 * spacing) + recoil
    // Keep a strip of sky between the captain and a descending weapon.
    const lean = before.danger ? -76 : action === 'Strike' ? 48 : 0
    const lunge = Math.sin(move * Math.PI) * lean
    const rush = before.danger && answer ? Math.max(0, 1 - Math.abs(step - 6) * 2) : 0
    const boss = before.boss
    const foeSize = Math.min(tall ? 1.31 : 1.05, y / (tall ? 773 : 658)) * (boss ? 1 : 1.07)
    const foeX = 1118 + (boss ? 10 : 17) * gap + (after.damage ? 50 * impact : 0) - rush * 92
    const falling = step >= 6 && after.damage >= before.foe
    const danger = step < 6 ? before.danger : after.danger
    const land = lands[before.stage] ?? marsh
    land.backdrop(h, y, t, travel, before.wind, glow)
    // The next instrument enters on the last four swung eighths. Unroll its
    // landscape behind a single continuous line of marchers on the same clock.
    const next = lands[before.stage + 1]
    if (crossing > 0 && next) {
        const x = 1570 - 1700 * crossing * crossing * (3 - 2 * crossing)
        c.save()
        c.beginPath()
        c.moveTo(x + 98, 0)
        c.lineTo(x - 53, y * 0.48)
        c.lineTo(x + 13, y * 0.44)
        c.lineTo(x - 110, y + 2)
        c.lineTo(1440, y + 2)
        c.lineTo(1440, 0)
        c.clip()
        next.backdrop(h, y, t, travel, after.wind, glow)
        c.restore()
    }
    if (!before.cleared) {
        push(foeX, y)
        if (falling) {
            c.scale(1, 2 * (1 - move))
        }
        land.foe(0, 0, foeSize, t, boss, danger, rush)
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
        push(
            leader + lunge + 56 + (foeX - leader - lunge - 80) * f,
            y - (86 + 85 * Math.sin(f * Math.PI)) * size,
            size,
            f - 0.5,
        )
        path('M-72 -4L-19 -4V-10L21 0L-21 10V4H-72Z', black)
        c.restore()
    }
    if (step >= 6 && step < 7 && (after.damage || after.hurt)) {
        const x = after.damage ? foeX - (boss ? 196 : 128) * foeSize : leader + lunge
        splinters(x, y - 92 * size, step - 6, size * 0.56, after.damage ? bone : black)
    }
    if (step >= 6 && step < 7 && after.heal) {
        splinters(leader - 160, y - 90 * size, step - 6, size, bone)
    }
    return hud(h, beat, phrase, round.drums, glow)
}
