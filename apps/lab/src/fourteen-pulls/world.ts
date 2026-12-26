import { createRng } from '@cutaway/core'

import { RX, RY, firelight, paintArena } from './arena.ts'
import { fist, helm, mantle, party, roleInk, skull, tones, crown } from './cast.ts'
import { danger, dodge, WARNING } from './fight.ts'
import type { Fight, Move, Raider, Spot } from './fight.ts'
import { box, brush, lightSprite, oval, paper, stamp } from './ink.ts'
import type { Brush } from './ink.ts'
import { masks, sigil } from './spells.ts'
import { lettering } from './type.ts'

export type Phase = 'ready' | 'choose' | 'warn' | 'hit' | 'finish'
const eyes = lightSprite('#ff3b2866', 13)
const guesses = { Slam: sigil('Slam'), Ring: sigil('Ring'), Cross: sigil('Cross'), Cleave: sigil('Cleave') }
const rng = createRng(19)
const debris = Array.from({ length: 130 }, () => ({
    a: rng.range(-Math.PI, Math.PI),
    r: Math.sqrt(rng.next()),
    lift: rng.range(6, 32),
    speed: rng.range(0.6, 1.6),
}))
const you = lettering('YOU', '#ffea79', 1)
const orange = '#ff9343'
const shadow = '#180e24a8'
const sample: Spot = { angle: 0, radius: 0 }

function boss(g: Brush, t: number, up: number, down: number, dead: boolean): void {
    if (dead) {
        return
    }
    const inhale = Math.round(1.3 * Math.sin(t * 3.8))
    const rise = Math.round(6 * up - 5 * down)
    const y = inhale - rise
    oval(g, shadow, 0, 17, 34, 10)
    g.save()
    g.translate(0, y)
    stamp(g, mantle, 0, 5)
    stamp(g, helm, 0, -10 + inhale)
    const hand = Math.round(10 + Math.sin(t * 3.8) * 2 - 14 * up + 9 * down)
    const x = 24 + Math.round(6 * up)
    stamp(g, fist, -x, hand)
    g.scale(-1, 1)
    stamp(g, fist, -x, hand)
    g.restore()
    stamp(g, eyes, 0, y - 3 + inhale)
    if (up > 0.5) {
        box(g, '#fff5a6', -8, y - 3 + inhale, 5)
        box(g, '#fff5a6', 3, y - 3 + inhale, 5)
    }
}

function hazard(g: Brush, move: Move, progress: number, hit: boolean): void {
    const [, hot, light, white] = tones[move]
    g.globalAlpha = hit ? Math.max(0, 1 - progress * 3) : 0.42 + progress * 0.35 + 0.08 * Math.sin(progress * 20)
    g.drawImage(masks[move], -RX, -RY)
    g.globalAlpha = 1
    for (const p of debris) {
        sample.radius = p.r
        sample.angle = p.a
        if (!danger(move, sample)) {
            continue
        }
        const scale = p.r * (hit ? 1 + progress * p.speed * 0.45 : 1)
        const x = Math.cos(p.a) * scale * RX
        const y = Math.sin(p.a) * scale * RY
        if (hit) {
            const fade = 1 - progress * p.speed * 1.9
            if (fade > 0) {
                const height = Math.sin(fade * Math.PI) * p.lift
                box(g, hot, x, y - height, 3, 3 + 6 * fade)
                box(g, light, x, y - height, 2, 3)
                box(g, white, x, y - height - 1, 1, 2)
            }
        } else {
            const f = (progress * p.speed * 2 + p.lift) % 1
            box(g, f < 0.55 ? light : white, x, y - f * 7, 1, 1 + f * 3)
        }
    }
    if (hit && progress < 0.34) {
        const radius = progress * 340
        for (let i = 0; i < 260; i++) {
            const a = i * 0.025
            box(g, light, radius * Math.cos(a), ((radius * RY) / RX) * Math.sin(a), 2, 1)
        }
    }
}

function position(r: Raider, phase: Phase, age: number): void {
    if (phase === 'warn') {
        dodge(r, age, sample)
        return
    }
    const t = phase === 'ready' ? 1 : phase === 'choose' ? Math.min(1, age * 2.2) : 0
    sample.angle = r.impact.angle + t * (r.start.angle - r.impact.angle)
    sample.radius = r.impact.radius + t * (r.start.radius - r.impact.radius)
}

function raider(
    g: Brush,
    r: Raider,
    t: number,
    phase: Phase,
    age: number,
    move: Move | null,
    name: HTMLCanvasElement | null,
    won: boolean,
): void {
    position(r, phase, age)
    const x = Math.round(Math.cos(sample.angle) * sample.radius * RX)
    const y = Math.round(Math.sin(sample.angle) * sample.radius * RY)
    const hit = phase === 'hit'
    const ending = phase === 'finish'
    const knocked = hit && r.hit
    const bounce = knocked ? Math.max(0, Math.sin(Math.min(1, age * 2) * Math.PI)) * 7 : 0
    if (!r.hp || (ending && !won && age > 0.4)) {
        stamp(g, skull, x, y - 2 - bounce)
        if (knocked && name) {
            stamp(g, name, x, y + 8)
        }
        return
    }
    const moving = r.start.angle !== r.goal.angle || r.start.radius !== r.goal.radius
    const running = moving && phase === 'warn' && age > r.delayS && age < r.delayS + r.travelS
    const hpColor = roleInk[r.role]
    if (phase === 'warn' && move && danger(move, sample)) {
        box(g, '#4d152b', x - 1, y - 30, 4, 11)
        box(g, '#ffecc5', x, y - 28, 2, 4)
        box(g, '#ffecc5', x, y - 23, 2, 2)
    }
    if (running) {
        for (let i = 1; i < 5; i++) {
            const f = Math.max(0, (age - r.delayS - i * 0.03) / r.travelS)
            const a = r.start.angle + (r.goal.angle - r.start.angle) * f
            const d = r.start.radius + (r.goal.radius - r.start.radius) * f
            box(g, hpColor, Math.cos(a) * d * RX, Math.sin(a) * d * RY - 2, 3, 2)
        }
    }
    const jump = ending && won ? Math.abs(Math.sin(t * 7 + r.id)) * 8 : 0
    const step = Math.sin(t * (running ? 26 : 4) + r.id * 3)
    const head = y - 7 - Math.round(bounce + jump + step * (running ? 2 : 0.75))
    oval(g, shadow, x, y + 1, 9, 3)
    g.save()
    g.translate(x, head)
    if (x > 0) {
        g.scale(-1, 1)
    }
    stamp(g, party[r.role], 0, 0)
    g.restore()
    if (ending) {
        return
    }
    box(g, '#120e24', x - 7, head - 14, 15, 4)
    box(g, knocked ? '#ff6042' : hpColor, x - 6, head - 13, (13 * r.hp) / r.maxHp, 2)
    if (hit && r.healed) {
        box(g, '#6dff9c', x - 3, head - 20, 7, 2)
        box(g, '#6dff9c', x, head - 23, 2, 7)
    }
    if (hit && !r.hit && move && (danger(move, r.start) || danger(move, r.home))) {
        const dy = head - 18 - Math.floor(age * 4)
        box(g, '#7bffbc', x - 3, dy - 1, 2, 2)
        box(g, '#7bffbc', x - 2, dy, 2, 2)
        for (let i = 0; i < 5; i++) {
            box(g, '#7bffbc', x + i, dy - i, 2, 2)
        }
    }
    if (knocked && age < 0.35) {
        for (let i = 0; i < 6; i++) {
            const a = (i * Math.PI) / 3
            const glowR = 7 + age * 24
            box(g, i % 2 ? '#ff4435' : '#ffd169', x + Math.cos(a) * glowR, head + Math.sin(a) * glowR, 2, 2)
        }
    }
    if (name) {
        const dx = x < 0 ? -5 : 5
        const bottom = y > 0
        const tagY = bottom ? head + 16 : head - (phase === 'warn' || hit ? 30 : 22)
        stamp(g, name, x + dx, tagY)
    }
    if (hit && age > 0.3 && age < 0.81) {
        const u = Math.min(1, (age - 0.3 - (r.id % 3) * 0.04) * 2.6)
        const d = 1 - u
        if (u > 0) {
            const lift = r.role === 'bow' ? 10 : 3
            for (let j = 0; j < 5; j++) {
                const v = d + 0.017 * j
                box(g, j === 0 ? '#fffdda' : hpColor, x * v, head * v - Math.sin(v * Math.PI) * lift, 2, j < 2 ? 2 : 1)
            }
        }
    }
}

function finalBlow(g: Brush, age: number, fallen: boolean): void {
    const wave = age * 275
    g.globalAlpha = Math.max(0, 1 - age * 1.6)
    oval(g, fallen ? '#ffefac' : '#ffab40', 0, 0, wave + 1, wave * 0.82 + 1)
    g.globalAlpha = 1
    if (!fallen || age < 0.32) {
        return
    }
    const t = age - 0.32
    for (const p of debris) {
        const v = t * p.speed
        if (v < 1) {
            const radius = p.r * v * 133
            const x = Math.cos(p.a) * radius
            const y = Math.sin(p.a) * radius - p.lift * 4 * v * (1 - v)
            box(g, p.speed > 1 ? '#ff7730' : '#ffe49b', x, y, 2, 3)
        }
    }
    const jump = Math.max(0, 1 - t) * Math.abs(Math.sin(t * 10)) * 31
    stamp(g, crown, 0, 1 - jump)
}

function tag(r: Raider): HTMLCanvasElement {
    const word = lettering(r.name, roleInk[r.role], 1)
    const g = paper(word.width + 4, 10)
    box(g, '#100d21c9', 0, 0, g.canvas.width, 10)
    g.drawImage(word, 2, 1)
    return g.canvas
}

export class World {
    readonly g: Brush
    readonly tags
    star = 5
    laggard = 4
    bg: HTMLCanvasElement
    x = 0
    y = 0
    constructor(canvas: HTMLCanvasElement, fight: Fight) {
        this.g = brush(canvas)
        this.tags = fight.guild.map(tag)
        this.bg = canvas
    }

    resize(width: number, height: number, top: number, bottom: number): void {
        const scale = Math.max(0.75, Math.min(width / 246, (bottom - top) / 225))
        const w = Math.round(width / scale)
        const h = Math.round(height / scale)
        this.x = Math.round(w / 2)
        this.y = Math.round((top + bottom) / 2 / scale) - 4
        this.g.canvas.width = w
        this.g.canvas.height = h
        this.g.imageSmoothingEnabled = false
        this.bg = paintArena(w, h, this.x, this.y)
    }

    callouts(f: Fight, guess: Move, age: number): void {
        const { g } = this
        let last = -3
        for (const r of f.guild) {
            if (!r.hp || r.id - last < 4 || (r.home.angle === r.start.angle && r.home.radius === r.start.radius)) {
                continue
            }
            last = r.id
            const footX = Math.round(Math.cos(r.start.angle) * r.start.radius * RX)
            const y = Math.round(Math.sin(r.start.angle) * r.start.radius * RY)
            const named = r.id === this.star || r.id === this.laggard
            const dy = y > 0 ? (named ? 29 : 19) : named ? -47 : -37
            // Point sideways near the top rim to leave the pull tracker unobstructed.
            const side = y + dy < -95 ? Math.sign(footX) || 1 : 0
            const x = footX + side * 25
            const cy = y + (side ? -9 : dy) + Math.round(Math.sin(age * 6))
            const outline = tones[guess][2]
            box(g, '#160e25', x - 11, cy - 11, 23, 23)
            box(g, outline, x - 10, cy - 10, 21, 21)
            box(g, '#1d132b', x - 9, cy - 9, 19, 19)
            for (let i = 0; i < 4; i++) {
                if (side) {
                    box(g, outline, x - side * (10 + i), cy - 3 + i, 1, 7 - i * 2)
                } else {
                    box(g, outline, x - 3 + i, cy + (y > 0 ? -1 : 1) * (10 + i), 7 - 2 * i)
                }
            }
            g.drawImage(guesses[guess], x - 8, cy - 8, 17, 17)
        }
    }

    paint(f: Fight, t: number, phase: Phase, age: number, selected: Move, preview: Move | null): void {
        const { x, y, g } = this
        const { move } = f
        const windup = phase === 'warn' && move ? age / WARNING[move] : 0
        const blow = phase === 'hit' ? Math.max(0, 1 - age * 3.8) : 0
        const finish = phase === 'finish'
        const shake = blow * (f.hits ? 4 : 2)
        g.save()
        g.translate(Math.round(Math.sin(age * 144) * shake), Math.round(Math.cos(age * 123) * shake))
        g.drawImage(this.bg, 0, 0)
        firelight(g, x, y, t)
        g.translate(x, y)
        if (phase === 'choose' || (phase === 'ready' && preview)) {
            g.globalAlpha = preview ? 0.38 : 0.17
            g.drawImage(masks[preview ?? selected], -RX, -RY)
            g.globalAlpha = 1
        }
        if (move && (phase === 'hit' || phase === 'warn')) {
            hazard(g, move, phase === 'hit' ? age : windup, phase === 'hit')
        }
        boss(g, t, windup ** 2, blow, finish && !f.hp && age > 0.32)
        if (phase === 'ready') {
            const yTag = Math.round(Math.sin(t * 4) * 2) - 43
            box(g, '#190f24', -12, yTag - 6, 25, 12)
            stamp(g, you, 0, yTag)
            for (let i = 0; i < 4; i++) {
                box(g, orange, i - 3, yTag + 6 + i, 7 - 2 * i)
            }
        }
        for (const r of f.guild) {
            const named = r.id === this.star || r.id === this.laggard
            const name = named ? (this.tags[r.id] ?? null) : null
            raider(g, r, t, phase, age, move, name, !f.hp)
        }
        if (f.guess && (phase === 'choose' || phase === 'ready')) {
            this.callouts(f, f.guess, age)
        }
        if (finish) {
            finalBlow(g, age, !f.hp)
        }
        g.restore()
    }
}
