import { hands } from './fight.ts'
import type { Hand, Position } from './fight.ts'
import { black, blend, clamp, dot, ease, gold, ink, light, line, rect, rust, sea, steel, tri } from './paint.ts'
import type { Layout, Pen } from './paint.ts'
import type { Round } from './round.ts'

function person(p: Pen, h: Hand, c: string, stride: number, lean: number, work: number, lamp: boolean) {
    const front = 5 * stride
    p.lineCap = 'round'
    line(p, c, 6, -1, -12, -6 - front, -3)
    line(p, c, 6, 1, -12, 6 + front, -3)
    p.save()
    p.translate(0, -11)
    p.rotate(lean)
    rect(p, c, -6, -15, 12, 16)
    dot(p, c, 0, -21, 5.8)
    rect(p, c, 3, -22, 4, 3)
    line(p, c, 4, 4, -12, 10 + work * 3, -5 - work * 6)
    line(p, c, 4, -5, -12, -9, -5)
    p.lineCap = 'butt'
    switch (h) {
        case 'Mallet': {
            p.rotate(work * 0.56)
            rect(p, c, 8, -30, 3.5, 27)
            rect(p, c, -10, -33, 27, 8)
            break
        }
        case 'Coil': {
            dot(p, c, -8, -10, 10.4)
            dot(p, ink, -9, -10, 5.5)
            rect(p, c, 10, -28, 3, 27)
            break
        }
        case 'Brim': {
            tri(p, c, -17, -20, 0, -31, 17, -20)
            tri(p, c, -13, 3, 0, -16, 12, 3)
            break
        }
        case 'Pack': {
            rect(p, c, -17, -25, 9, 28)
            rect(p, c, 10, -13, 4, 12)
            break
        }
        case 'Hook': {
            rect(p, c, 9, -31, 3, 30)
            rect(p, c, 5, -32, 13, 4)
            rect(p, c, 4, -31, 3, 7)
            break
        }
        case 'Lamp': {
            line(p, c, 6, -3, -13, -12, -25)
            line(p, c, 3, 7, -10, 14, lamp ? -22 : -8)
            const y = lamp ? -23 : -9
            rect(p, lamp ? gold : c, 10, y, 9, 11)
            if (lamp) {
                dot(p, light, 14, y + 4, 3)
            }
            break
        }
        case 'Rung': {
            rect(p, c, -15, -29, 3, 37)
            rect(p, c, -6, -33, 3, 41)
            for (let i = 0; i < 5; i++) {
                rect(p, c, -14, -28 + i * 8, 10, 3)
            }
            break
        }
    }
    p.restore()
}

export function wedge(p: Pen, x: number, y: number, s: number) {
    tri(p, black, x - s * 0.69, y + 3, x + s * 0.53, y - s * 0.47, x + s * 0.53, y + 3)
    tri(p, gold, x - s * 0.58, y, x + s * 0.46, y - s * 0.41, x + s * 0.46, y)
    line(p, light, Math.max(1.3, s * 0.04), x - s * 0.56, y, x + s * 0.46, y - s * 0.41)
    line(p, rust, s * 0.07, x - s * 0.5, y, x + s * 0.46, y)
}

function place(l: Layout, pos: Position) {
    return (pos.bay + 0.5 + pos.offset) * l.bay
}

function actor(p: Pen, l: Layout, r: Round, h: Hand, index: number) {
    const { phase, progress, fight, elapsedMs } = r
    const { play } = fight
    const post = play.crew[h]
    const old = r.previous[h]
    const end = fight.over
    const working = phase === 'ready' || phase === 'start' || phase === 'drop'
    const winding = phase === 'cross'
    const time = elapsedMs * 0.001
    const onRope = h === play.mate && play.taut
    const dive = h === play.driver && play.taut
    const step = winding ? ease((progress - index * 0.023) * 1.36) : 1
    const group = (index - 3) * Math.min(l.bay * 0.34, l.foot * 1.6)
    const restX = l.w * 0.5 + group
    if (!end && !post) {
        return
    }
    const x = post ? place(l, post) : restX
    const destination = end ? restX : x
    const from = old ? place(l, old) : index < 3 ? -l.foot : l.w + l.foot
    const left = play.carrier < play.other
    let scale = l.foot / 42
    let u = blend(from, destination, step)
    let v = l.deck
    let lean = 0.07 * Math.sin(time * 3 + index)
    let stride = 0
    let face = u < l.w / 2 ? 1 : -1
    const close = phase === 'impact' || phase === 'drain'
    const struck = r.bay === post?.bay && r.bay !== undefined
    if (end) {
        face = 1
        if (phase === 'pin') {
            u = blend(x, restX, ease(progress * 1.6))
            if (!post) {
                v += l.foot * (1 - ease(progress * 1.7))
            }
        } else if (phase === 'heave' || phase === 'wait') {
            lean = -0.43 + Math.sin(time * 6) * 0.05
        } else if (h !== 'Lamp') {
            const away = phase === 'home' ? 1 : ease((progress - 0.12 - index * 0.05) * 1.9)
            u = blend(restX, -l.foot, away)
            stride = Math.sin(time * 14 + index)
            face = -1
        }
    } else if (winding && step < 1) {
        stride = Math.sin(time * 16 + index * 1.3)
        face = destination > from ? 1 : -1
        lean = 0.24
        v -= Math.abs(stride) * l.foot * 0.047
    } else if (h === play.driver || onRope) {
        face = (h === play.driver) === left ? 1 : -1
        if (dive) {
            lean = 0.64
        }
        if (onRope) {
            lean = -0.5
        }
    }
    if (!end && (phase === 'drop' || close)) {
        const fall = close ? 1 : ease(progress * 1.3)
        if (struck && (dive || (play.bait && h === 'Lamp'))) {
            // The two ends of the pull are in different bays. Clear the tooth before contact.
            u += face * (dive ? 0.235 * l.bay : l.foot * 0.72) * fall
            lean = blend(lean, 1.18, fall)
        }
        if (close && h === r.victim) {
            if (phase === 'drain') {
                return
            }
            v += progress * l.foot * 1.3
            lean = 1.5
        }
    }
    if (phase === 'drain') {
        v += ease(progress) * l.foot * 1.2
    }
    if (!end && fight.hall.gap === post?.bay && !fight.hall.bridge) {
        v += l.foot * 0.18
    }
    p.save()
    p.translate(u, v)
    if (winding && step < 1) {
        scale *= 0.89 + step * 0.11
    }
    p.scale(scale * face, scale)
    const lamp = h === 'Lamp' && (play.bait || end)
    const swing = h === 'Mallet' && phase === 'drop' ? progress : 0
    const dark = phase === 'home' || phase === 'raise'
    // An ink keyline keeps the silhouettes readable against the foam and the rails.
    for (let j = 0; j < 5; j++) {
        p.save()
        const offset = 1.55
        p.translate(j === 0 ? -offset : j === 1 ? offset : 0, j === 2 ? -offset : j === 3 ? offset : 0)
        person(p, h, j < 4 ? black : dark ? ink : light, stride, lean, swing, lamp)
        p.restore()
    }
    p.restore()
    if (!end && h === play.driver && working) {
        const s = Math.min(l.foot * 1.07, l.bay * 0.26)
        const slip = dive && phase === 'drop' ? ease(progress * 1.3) : 0
        const y = l.deck - l.foot * (1.12 - slip * 0.91) + Math.sin(time * 4) * 1.4
        const grip = u + face * s * 0.25
        line(p, black, scale * 7, u + face * scale * 4, l.deck - l.foot * 0.54, grip, y + 2)
        line(p, light, scale * 4.5, u + face * scale * 4, l.deck - l.foot * 0.54, grip, y + 2)
        dot(p, light, grip, y + 3, 3 * scale)
        wedge(p, u, y, s)
        if (phase === 'drop') {
            return
        }
        const flare = 1 + Math.sin(time * 4) * 0.1
        for (let i = -1; i <= 1; i++) {
            line(p, ink, 4, u + s * i * 0.26, y - s * 0.54, u + s * i * 0.41 * flare, y - s * (0.78 - i * i * 0.12))
            line(p, gold, 2.6, u + s * i * 0.26, y - s * 0.54, u + s * i * 0.41 * flare, y - s * (0.78 - i * i * 0.12))
        }
    }
}

export function gang(p: Pen, l: Layout, r: Round) {
    const { fight, phase } = r
    const { play } = fight
    p.save()
    p.beginPath()
    p.rect(0, 0, l.w, l.deck + l.foot * 0.15)
    p.clip()
    let index = 0
    for (const h of hands) {
        actor(p, l, r, h, index++)
    }
    const hook = play.crew[play.mate]
    const driver = play.crew[play.driver]
    const y = l.deck - l.foot * 0.43
    if (fight.over) {
        p.restore()
        return
    }
    if (play.slack && driver && hook && (phase === 'ready' || phase === 'drop')) {
        const x = place(l, driver)
        const z = place(l, hook)
        p.beginPath()
        p.moveTo(x, y)
        p.quadraticCurveTo((x + z) / 2, y + l.foot * 0.9, z, y)
        p.strokeStyle = black
        p.lineWidth = 5
        p.stroke()
        p.strokeStyle = sea
        p.lineWidth = 2.5
        p.stroke()
    } else if (play.taut && driver && hook && phase !== 'cross') {
        const x = place(l, driver)
        const z = place(l, hook)
        if (phase !== 'drain' && !(phase === 'impact' && r.saved)) {
            line(p, black, 6, x, y, z, y)
            line(p, gold, 3.6, x, y, z, y)
            const d = l.foot * 0.72
            dot(p, ink, z, y, d * 0.26)
            dot(p, gold, z, y, d * 0.18)
            for (let j = 0; j < 3; j++) {
                const m = blend(x, z, 0.35 + j * 0.1 + clamp(Math.sin(r.elapsedMs * 0.008)) * 0.03)
                tri(p, light, m, y - 5, m, y + 5, m + Math.sign(z - x) * 6, y)
            }
        }
    }
    p.restore()
}

export function boards(p: Pen, l: Layout, r: Round) {
    const { w, h, bay, deck, foot } = l
    const { hall } = r.fight
    const gap = hall.gap
    const bottom = h - deck
    const edge = Math.min(14, bottom * 0.24)
    const missing = gap === undefined ? -w : (gap + 0.5) * bay
    for (let i = 0; i < 27; i++) {
        const x = (i * w) / 27
        if (i % 9 === 4 && Math.abs(x - missing) < bay * 0.1) {
            continue
        }
        rect(p, black, x, deck, w / 27, bottom * 0.71)
        rect(p, '#885240', x + 1, deck, w / 27 - 1, edge)
        rect(p, '#df9252', x + 1, deck, w / 27 - 1, edge * 0.34)
        rect(p, ink, x + 1, deck + edge + 3, w / 27 - 2, bottom * 0.27)
        dot(p, black, x + w / 54, deck + edge * 0.64, edge * 0.16)
    }
    for (let j = 0; j < hall.cuts.length; j++) {
        const cut = hall.cuts[j]
        if (!cut) {
            continue
        }
        const x = bay * (cut.bay + 0.5)
        const tip = bay * 0.38
        const c = j === hall.cuts.length - 1 ? gold : steel
        line(p, c, 2, x - tip, deck + edge, x, deck + edge * 1.8)
        line(p, c, 2, x, deck + edge * 1.8, x + tip, deck + edge)
        const u = x + cut.offset * bay
        line(p, light, 2, u - 4, deck + 2, u + 2, deck - 5)
        line(p, light, 2, u + 2, deck - 5, u + 5, deck + 1)
        rect(p, cut.victim ? rust : sea, u, deck + edge * 1.9, 1.5, edge * 0.58)
    }
    // Fresh chalk carries the eye from the tooth to the place the carrier will duck.
    const { play } = r.fight
    if (play.taut && (r.phase === 'ready' || r.phase === 'drop')) {
        const side = Math.sign(play.other - play.carrier)
        const start = bay * (play.carrier + 0.5 + side * 0.3)
        for (let i = 0; i < 5; i++) {
            const u = start + side * bay * i * 0.045
            rect(p, light, u, deck - 1, side * bay * 0.029, 2.6)
        }
    }
    if (hall.bridge) {
        const length = Math.min(foot * 1.4, bay * 0.4)
        rect(p, ink, missing - length / 2, deck, length, edge + 3)
        rect(p, gold, missing - length / 2, deck, length, 2)
        rect(p, gold, missing - length / 2, deck + edge, length, 2)
        for (let i = 0; i < 8; i++) {
            rect(p, gold, missing + length * (i / 8 - 0.44), deck, 2, edge)
        }
    }
    p.fillStyle = l.fade
    p.fillRect(0, deck + edge, w, bottom - edge)
}

export function rail(p: Pen, l: Layout, r: Round) {
    const { bay, deck, foot } = l
    const high = deck - foot * 0.42
    for (let i = 0; i < 3; i++) {
        if (r.fight.hall.railGone && i === 1) {
            continue
        }
        line(p, ink, 3, i * bay, high, (i + 1) * bay, high)
        for (let j = 0; j < 4; j++) {
            rect(p, ink, (i + j / 4) * bay - 2, high - 2, 4, deck - high + 2)
        }
    }
}
