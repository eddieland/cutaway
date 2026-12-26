import type { Bay } from './fight.ts'
import { black, blend, clamp, dot, ease, gold, ink, light, line, rect, rust, sea, steel, tri } from './paint.ts'
import type { Layout, Pen } from './paint.ts'
import type { Round } from './round.ts'

const sides = [-1, 1]
const cool = '#4b8c92'
const base = '#183e50'

function chain(p: Pen, x: number, y: number, end: number, s: number, slack: number) {
    p.save()
    p.translate(x, y)
    p.scale(s, s)
    const len = (end - y) / s
    for (let i = len; i > -15; i -= 22) {
        const dx = Math.sin((i * 3) / len) * slack
        rect(p, black, dx - 7, i - 21, 14, 21)
        rect(p, cool, dx - 6, i - 20, 2.8, 14)
        rect(p, steel, dx - 3, i - 16, 6, 11)
        rect(p, ink, dx - 3, i - 6, 6, 14)
        rect(p, '#417981', dx - 3, i - 6, 2, 10)
    }
    p.restore()
}

function bolt(p: Pen, x: number, y: number, c: string) {
    dot(p, black, x, y + 2, 6)
    dot(p, c, x, y, 4.4)
    rect(p, '#fff4c891', x - 2, y - 3, 4, 2)
}

// Each leaf is drawn about the point of the tooth. Its chain travel is independent of its proportions.
function casting(p: Pen, active: boolean, flash: boolean, ratio: number, remaining: number) {
    const accent = flash ? light : gold
    const rim = active ? accent : sea
    for (const side of sides) {
        p.save()
        p.scale(side, 1)
        rect(p, black, 77, -221, 30, 62)
        rect(p, steel, 81, -217, 19, 18)
        rect(p, black, 87, -213, 9, 17)
        // A cast perimeter around four recessed panels.
        tri(p, ink, -1, -235, 146, -201, -1, -143)
        tri(p, ink, 146, -201, 137, -39, -1, -181)
        rect(p, ink, -1, -195, 138, 168)
        tri(p, ink, 0, 0, 137, -32, -1, -76)
        line(p, cool, 3, 0, -233, 145, -199)
        line(p, black, 6, 2, -207, 131, -178)
        rect(p, base, 6, -178, 115, 124)
        for (let i = 0; i < 3; i++) {
            const x = 7 + i * 39
            const y = -179 + 5 * i
            const deep = 146 - 9 * i
            rect(p, black, x - 2, y - 4, 36, deep + 4)
            rect(p, steel, x, y, 32, deep)
            tri(p, '#215267', x, y + deep, x + 32, y, x + 32, y + deep)
            rect(p, cool, x, y, 2.8, deep)
            rect(p, '#408490', x + 2, y, 28, 3)
            rect(p, '#173d4b80', x + 28, y, 4, deep)
            rect(p, '#133c4d7a', x + 4, y, 7, 27 + i * 11)
            tri(p, '#153e4e60', x + 18, y, x + 25, y, x + 17, y + 40 + i * 6)
            rect(p, ink, x + 34, y - 3, 6, deep + 3)
        }
        tri(p, black, 0, -37, 150, -69, 135, -19)
        tri(p, black, -1, -38, 138, -20, -1, 0)
        line(p, ink, 18, -2, -32, 141, -60)
        line(p, cool, 2, 0, -43, 149, -72)
        line(p, active ? rust : '#275464', 9, -1, -11, 138, -38)
        line(p, rim, 6, -1, -14, 138, -41)
        line(p, base, 4, 141, -186, 133, -79)
        bolt(p, 122, -190, accent)
        bolt(p, 122, -59, accent)
        bolt(p, 66, -204, cool)
        bolt(p, 66, -47, cool)
        for (let i = 0; i < 3; i++) {
            line(p, '#163544', 3, 85 + 7 * i, -26 - i, 81 + 7 * i, -13 - i)
        }
        p.restore()
    }
    rect(p, ink, -5, -211, 10, 155)
    p.save()
    p.translate(0, -136)
    p.scale(Math.min(1.1, 1.1 / ratio), Math.min(1.1, 1.1 * ratio))
    p.translate(0, 136)
    dot(p, black, 0, -133, 67)
    dot(p, cool, 0, -139, 64)
    dot(p, ink, 0, -136, 63)
    dot(p, black, 0, -135, 54)
    p.beginPath()
    p.arc(0, -131, 40, -1.26, Math.PI * 1.4)
    p.strokeStyle = '#783629'
    p.lineWidth = 18
    p.stroke()
    p.beginPath()
    p.arc(0, -136, 40, -1.26, Math.PI * 1.4)
    p.strokeStyle = accent
    p.stroke()
    p.beginPath()
    p.arc(0, -136, 47, Math.PI * 0.81, Math.PI * 1.4)
    p.strokeStyle = '#ffe2a0'
    p.lineWidth = 3
    p.stroke()
    if (remaining > 0) {
        p.beginPath()
        p.arc(0, -136, 59, -Math.PI / 2, Math.PI * (2 * remaining - 0.5))
        p.strokeStyle = remaining > 0.25 ? light : gold
        p.lineWidth = 5
        p.stroke()
    }
    p.restore()
    rect(p, base, -8, -213, 16, 56)
    rect(p, cool, -7, -213, 3, 51)
    dot(p, ink, 0, -210, 11)
    bolt(p, 0, -210, gold)
    rect(p, ink, -9, -169, 18, 29)
    if (active) {
        line(p, accent, 5, -13, -140, 0, -125)
        line(p, accent, 5, 13, -140, 0, -125)
    }
}

export function leaf(p: Pen, l: Layout, r: Round, bay: Bay, opening: number) {
    const { ageMs, phase, fight } = r
    const { w, deck, head, size } = l
    const center = (bay + 0.5) * l.bay
    const chosen = r.bay === bay
    const lift = Math.min(size * 0.4, head * 0.24)
    const rest = head - fight.hall.pins.length * size * 0.012
    const active = chosen && (phase === 'drop' || phase === 'impact' || phase === 'pin')
    const gap = deck - rest
    let bottom = rest
    const flash = chosen && phase === 'impact' && ageMs < 65
    if (chosen && phase === 'drop') {
        const fall = clamp((ageMs - 380) / 120)
        const stop = fight.pinsGate(bay) ? l.foot * 1.32 : 0
        bottom = rest - lift * (0.12 + 0.88 * ease(ageMs / 380)) + (gap - stop + lift) * fall * fall
    } else if (chosen && phase === 'impact') {
        const kick = clamp((ageMs - 65) / 90)
        bottom = deck - gap * (0.14 * kick + 0.86 * ease((ageMs - 155) / 365))
    } else if (phase === 'pin') {
        bottom = blend(rest, deck - l.foot * 1.32, chosen ? 1 : ease(ageMs / 440))
    } else if (phase === 'heave') {
        const from = deck - l.foot * 1.32
        bottom = blend(from, rest - lift, ease(r.progress)) + Math.sin(ageMs * 0.008) * 2
    } else if (phase === 'wait' || phase === 'raise' || phase === 'home') {
        bottom = blend(rest - lift, Math.min(35, l.h * 0.06), opening)
    }
    if (bay === 2 && (phase === 'heave' || phase === 'wait')) {
        // Tension runs from the seven hands behind the tooth to the bail.
        const length = Math.min(l.bay * 1.23, l.foot * 5.6)
        const y = deck - l.foot * 0.43
        line(p, gold, 3, w * 0.5 - length, y, w * 0.5 + length, y)
        line(p, gold, 3, w * 0.5 + length, y, center, bottom - size * 0.26)
    }
    const sx = Math.min(l.bay * 0.91, size * 1.25) / 300
    const sy = Math.min(l.h * 0.428, size * 1.1) / 235
    const s = Math.min(sx, sy * 1.15)
    const t = r.elapsedMs * 0.001
    for (const side of sides) {
        const x = center + side * sx * 92
        const slack = active ? 0 : Math.sin(t * 1.24 + bay) * 2
        chain(p, x, 0, bottom - 212 * sy, s, slack)
        if (active) {
            const y = bottom - 124 * sy
            line(p, rust, 5 * s, center + side * 154 * sx, y, center + side * 163 * sx, y - 17 * sy)
            line(p, rust, 5 * s, center + side * 154 * sx, y, center + side * 163 * sx, y + 17 * sy)
            if (phase === 'drop' && ageMs > 380) {
                for (let i = 0; i < 4; i++) {
                    const xx = center + side * sx * (124 + i * 8)
                    line(p, light, 2 * s, xx, y - 41 * i * sy, xx, y - 41 * i * sy - lift * 0.6)
                }
            }
        }
    }
    p.save()
    p.translate(center, bottom)
    p.scale(sx, sy)
    casting(p, active, flash, sx / sy, phase === 'ready' ? 1 - r.progress : 0)
    p.restore()
    if (active && phase === 'drop' && ageMs > 310) {
        for (const side of sides) {
            for (let i = 0; i < 8; i++) {
                const x = center + side * sx * (80 + i * 7)
                line(
                    p,
                    i % 2 === 0 ? sea : light,
                    2 * s,
                    x,
                    deck,
                    x + side * size * 0.11,
                    deck - (i + 3) * l.foot * 0.1,
                )
            }
        }
    }
    if (active && phase === 'impact') {
        const q = r.progress
        if (flash) {
            rect(p, gold, center - w / 6, deck - 4, l.bay, 6)
        }
        for (const side of sides) {
            for (let i = 1; i < 39; i++) {
                const vx = ((i * 27) % 37) / 37
                const vy = ((i * 13) % 41) / 41
                const x = center + side * size * (0.26 + vx * (q * 0.69 + 0.16))
                const y = deck - size * ((q + 0.16) * vy * 0.91 - q * q * 0.89)
                const length = (1 - q) * size * 0.08
                if (y <= deck) {
                    tri(
                        p,
                        i % 6 === 0 ? gold : i % 3 === 0 ? sea : light,
                        x,
                        y,
                        x - side * length * vx,
                        y + length * vy * 2,
                        x - side * length * (vx + 0.32),
                        y + length * vy * 2,
                    )
                }
            }
        }
    }
}

export function structure(p: Pen, l: Layout) {
    const { w, h, bay } = l
    const d = Math.min(bay * 0.072, h * 0.06)
    for (const side of sides) {
        p.save()
        if (side < 0) {
            p.translate(w, 0)
            p.scale(-1, 1)
        }
        rect(p, ink, 0, 0, d * 1.36, h)
        for (let i = 0; i < h; i += d * 1.54) {
            rect(p, steel, 0, i, d, d * 1.4)
            rect(p, base, 0, i + d * 1.21, d, d * 0.2)
            rect(p, cool, 0, i, d, d * 0.1)
        }
        tri(p, ink, 0, 0, bay * 0.24, 0, 0, bay * 0.26)
        p.restore()
    }
    rect(p, black, 0, 0, w, d * 0.48)
}

export function guides(p: Pen, l: Layout, open: number) {
    const { bay, h } = l
    const d = Math.min(bay * 0.072, h * 0.06)
    p.save()
    p.translate(0, -open * h * 0.5)
    for (let i = 1; i < 3; i++) {
        const x = bay * i
        rect(p, ink, x - d * 0.41, 0, 0.82 * d, h * 0.47)
        rect(p, steel, x - d * 0.3, 0, d * 0.32, h * 0.46)
        for (let j = 1; j < 6; j++) {
            dot(p, cool, x, h * 0.075 * j, d * 0.11)
        }
        tri(p, ink, x - d * 0.41, h * 0.47, x + d * 0.41, h * 0.47, x, h * 0.49)
        for (const side of sides) {
            tri(p, ink, x, 0, x + side * bay * 0.17, 0, x, d * 3.6)
            tri(p, black, x, 0, x + side * bay * 0.12, 0, x, d * 2.6)
        }
    }
    p.restore()
}
