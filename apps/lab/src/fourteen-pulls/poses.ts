import type { Hand, Play } from './fight.ts'
import { black, blend, dot, gold, ink, light, line, rect, rust, tri } from './paint.ts'
import type { Layout, Pen } from './paint.ts'

export function place(l: Layout, pos: { bay: number; offset: number }) {
    return (pos.bay + 0.5 + pos.offset) * l.bay
}

// All the tools use the same 42-unit silhouettes as the walking crew.
function stroke(p: Pen, color: string, w: number, x: number, y: number, a: number, b: number) {
    line(p, black, w + 3, x, y, a, b)
    line(p, color, w, x, y, a, b)
}

function lantern(p: Pen, time: number) {
    const glow = 1 + Math.sin(time * 7) * 0.08
    stroke(p, light, 5, 3, -23, 8, -45)
    p.translate(8, -58)
    dot(p, '#ffb53552', 0, 0, 19 * glow)
    p.scale(0.82, 0.82)
    for (let i = 0; i < 8; i++) {
        p.rotate(Math.PI / 4)
        stroke(p, gold, 1.7, 0, 16, 0, 18 * glow)
    }
    p.beginPath()
    p.arc(0, -10, 5, Math.PI, Math.PI * 2)
    p.strokeStyle = ink
    p.lineWidth = 3
    p.stroke()
    rect(p, black, -10, -12, 20, 25)
    rect(p, gold, -7, -8, 14, 16)
    dot(p, light, 0, 0, 5)
    rect(p, ink, -11, -12, 22, 3)
    rect(p, ink, -11, 9, 22, 3)
}

export function washed(play: Play, hand: Hand) {
    return play.water !== undefined && play.crew[hand]?.bay === play.water && !play.brace && play.pier === undefined
}

export function ladder(p: Pen, h: number, loose: boolean) {
    p.save()
    if (loose) {
        p.rotate(-0.62)
    }
    const len = loose ? h * 0.56 : h
    p.translate(-12, 0)
    for (let j = 2; j < len; j += 11) {
        stroke(p, '#d99252', 3, 0, -j, 16, -j)
    }
    for (const x of [0, 16]) {
        stroke(p, '#e1a461', 4, x, 0, x, -len)
        for (let j = 8; j < len; j += 41) {
            rect(p, ink, x - 3, -j, 6, 5)
            rect(p, gold, x - 3, -j + 1, 6, 2)
        }
    }
    p.restore()
}

function ballast(p: Pen) {
    stroke(p, light, 5, 4, -26, 11, -18)
    rect(p, black, -13, -25, 30, 25)
    rect(p, '#ab5730', -11, -23, 26, 21)
    rect(p, gold, -10, -23, 24, 4)
    for (const x of [-7, 7]) {
        rect(p, ink, x, -23, 4, 21)
        dot(p, light, x + 2, -21, 1.4)
    }
    stroke(p, light, 4, -6, -26, -12, -20)
}

function hook(p: Pen) {
    stroke(p, light, 5, 2, -22, 14, -32)
    stroke(p, gold, 4, 10, -22, 24, -58)
    p.beginPath()
    p.arc(15, -61, 9, 0, Math.PI * 1.16, true)
    p.lineWidth = 8
    p.strokeStyle = black
    p.stroke()
    p.lineWidth = 4.5
    p.strokeStyle = gold
    p.stroke()
    tri(p, gold, 3, -57, 7, -68, 11, -55)
}

function receive(p: Pen, climbing: boolean) {
    for (const d of [-1, 1]) {
        stroke(p, light, 5, d * 4, -23, d * 13, -34)
        stroke(p, light, 5, d * 13, -34, d * 12, -44)
        stroke(p, light, 4, d * 12, -44, d * 8, -44)
        if (!climbing) {
            stroke(p, gold, 2.5, d * 13, -49, d * 17, -54)
        }
    }
}

export function tools(p: Pen, play: Play, h: Hand, time: number, fall: number) {
    if (h === play.bandage) {
        stroke(p, rust, 3, -6, -18, 5, -21)
        rect(p, light, 1, -22, 3, 3)
    }
    if (h === 'Lamp' && play.bait) {
        lantern(p, time)
    } else if (h === 'Hook' && play.pier !== undefined) {
        hook(p)
    } else if (h === 'Pack' && play.brace) {
        ballast(p)
    } else if (h === 'Mallet' && play.swing !== undefined) {
        p.translate(-5, -23)
        p.rotate(washed(play, h) ? 1.89 : -0.65 + fall * 1.86)
        stroke(p, light, 5, 0, 0, 0, -23)
        stroke(p, '#bf6138', 5, 0, -16, 0, -45)
        rect(p, black, -18, -52, 36, 17)
        rect(p, gold, -16, -50, 32, 13)
        rect(p, light, -16, -50, 32, 3)
        for (let i = -1; i <= 1; i++) {
            stroke(p, light, 2, 21, -42 + 5 * i, 28, -42 + 9 * i)
        }
    } else if ((h === play.catch || (h === 'Rung' && play.climb !== undefined)) && !washed(play, h)) {
        receive(p, h === 'Rung')
    }
}

// The low throw has a dotted flight. Keep drawing it even when a lamp is waiting at the other end.
export function flight(p: Pen, l: Layout, play: Play, time: number, dropped: boolean) {
    const source = play.crew[play.driver]
    const target = play.catch && play.crew[play.catch]
    if (!source || !target) {
        return
    }
    const x = place(l, source)
    const z = place(l, target)
    const distance = Math.abs(x - z)
    const s = l.foot
    const thrown = play.catch !== 'Lamp' && play.catch && !washed(play, play.catch) && play.pier === undefined
    const count = Math.max(5, Math.round(distance / (s * 0.3)))
    for (let i = 0; i < count; i++) {
        const t = (i + ((time * 2.5) % 1)) / count
        if (distance * t < s * 0.38 || t > (thrown ? 0.82 : 0.96)) {
            continue
        }
        const y = l.deck - s * (0.93 + 0.25 * t + 0.79 * 4 * t * (1 - t))
        const u = blend(x, z, t)
        dot(p, black, u, y, s * (thrown ? 0.086 : 0.064))
        dot(p, gold, u, y, s * (thrown ? 0.052 : 0.035))
    }
    if (!thrown || dropped) {
        return
    }
    const tip = z - Math.sign(z - x) * Math.min(s * 0.13, distance * 0.1)
    const y = l.deck - s * (1.46 + Math.sin(time * 6) * 0.06)
    p.save()
    p.translate(tip, y)
    p.rotate(-Math.sign(z - x) * Math.atan(distance / (s * 2.9)))
    p.scale(s / 42, s / 42)
    for (let i = -1; i <= 1; i++) {
        stroke(p, light, 2.6, i * 9, -17, i * 9, -30 + i * i * 6)
    }
    tri(p, black, -19, -14, 12, -14, 7, 14)
    tri(p, gold, -14, -12, 10, -12, 6, 10)
    line(p, light, 2.5, -14, -12, 5, 9)
    line(p, rust, 2.5, 9, -11, 6, 9)
    p.restore()
}

export function mooring(p: Pen, l: Layout, play: Play, time: number) {
    const h = play.crew.Hook
    if (play.pier === undefined || !h || play.water === undefined) {
        return
    }
    const d = play.pier === 2 ? 1 : -1
    const s = l.foot / 42
    const x = place(l, h) + d * 6 * s
    const tied = play.climb === undefined ? play.catch && play.crew[play.catch] : play.crew.Rung
    const z = tied ? place(l, tied) : (play.water + 0.5) * l.bay
    const y = l.deck - s * 91
    const edge = play.pier === 2 ? l.w - 8 : 8
    const bottom = l.deck - 6 * s
    stroke(p, gold, 5 * s, place(l, h) + d * 15 * s, l.deck - 61 * s, x, y)
    stroke(p, ink, 8 * s, edge, y, x, y)
    stroke(p, gold, 3 * s, edge, y, x, y)
    dot(p, ink, edge, y, 11 * s)
    dot(p, gold, edge, y, 7 * s)
    dot(p, black, edge, y, 3 * s)
    stroke(p, gold, 5 * s, x, y, z, bottom)
    const links = Math.ceil(Math.abs(z - x) / (12 * s))
    for (let i = 0; i < links; i++) {
        const t = (i + ((time * 1.8) % 1)) / links
        const u = blend(z, x, t)
        const v = blend(bottom, y, t)
        dot(p, ink, u, v, 5 * s)
        dot(p, gold, u, v, 3.5 * s)
        dot(p, ink, u, v, 1.5 * s)
    }
    p.save()
    p.translate(x, y)
    p.rotate(Math.atan2(bottom - y, z - x))
    for (let i = 0; i < 3; i++) {
        const m = (20 + i * 9 + 2 * Math.sin(time * 5)) * s
        tri(p, black, m, 0, m + 9 * s, -8 * s, m + 9 * s, 8 * s)
        tri(p, light, m + 2 * s, 0, m + 8 * s, -6 * s, m + 8 * s, 6 * s)
    }
    p.restore()
    dot(p, '#ffb64244', x, y, 27 * s)
    dot(p, ink, x, y, 16 * s)
    dot(p, gold, x, y, 13 * s)
    dot(p, ink, x, y, 10 * s)
    stroke(p, light, 5 * s, x - 3 * s, y + 5 * s, x + 4 * s, y - 5 * s)
    dot(p, gold, x - 3 * s, y + 5 * s, 2 * s)
    for (let i = -1; i <= 1; i++) {
        stroke(p, light, 2.5 * s, x + i * 10 * s, y - 18 * s, x + i * 16 * s, y - (32 - i * i * 5) * s)
    }
}
