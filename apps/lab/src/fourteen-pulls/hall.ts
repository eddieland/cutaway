import { createRng } from '@cutaway/core'

import { boards, gang, rail, wedge } from './crew.ts'
import { bays } from './fight.ts'
import { guides, leaf, structure } from './iron.ts'
import { buffer, clamp, ease, Layout, light, rect, sea } from './paint.ts'
import type { Pen } from './paint.ts'
import type { Round } from './round.ts'
import { boat, harbor, waves } from './water.ts'

export function scene(canvas: HTMLCanvasElement) {
    const p = canvas.getContext('2d', { alpha: false })
    if (!p) {
        throw new Error('Canvas required')
    }
    const l = new Layout()
    const back = buffer(1, 1)
    const grain = buffer(180, 180)
    const random = createRng(43)
    for (let i = 0; i < 16000; i++) {
        rect(grain, random.chance(0.5) ? '#efffdfa0' : '#021517b0', random.int(180), random.int(180), 1, 1)
    }
    const paper = p.createPattern(grain.canvas, 'repeat')
    const resize = () => {
        const scale = Math.min(2, globalThis.devicePixelRatio)
        const { clientWidth: w, clientHeight: h } = canvas
        l.set(w, h)
        canvas.width = Math.round(w * scale)
        canvas.height = Math.round(h * scale)
        back.canvas.width = canvas.width
        back.canvas.height = canvas.height
        p.scale(scale, scale)
        back.scale(scale, scale)
        const fade = p.createLinearGradient(0, l.deck + 14, 0, h)
        fade.addColorStop(0, '#081e2a00')
        fade.addColorStop(1, '#081e2a')
        l.fade = fade
        harbor(back, l)
        structure(back, l)
    }
    resize()
    new ResizeObserver(resize).observe(canvas)
    return (r: Round) => {
        const { phase, progress, elapsedMs, ageMs } = r
        const open = phase === 'home' ? 1 : phase === 'raise' ? ease(progress) : 0
        const t = elapsedMs / 1000
        if (l.w < 1 || l.h < 1) {
            return
        }
        p.drawImage(back.canvas, 0, 0, l.w, l.h)
        waves(p, l, t, open)
        if (open > 0) {
            const s = Math.min(l.w / 195, l.gap / 84)
            boat(p, l.w * (1.26 - open * 0.72), l.horizon + s * 18 + Math.sin(t) * 2, s, light)
        }
        if (phase === 'pin' || phase === 'heave') {
            p.globalAlpha = phase === 'pin' ? 0.83 : 0.83 * (1 - ease(progress))
            rect(p, '#061926', 0, 0, l.w, l.h)
            p.globalAlpha = 1
        }
        guides(p, l, open)
        rail(p, l, r)
        gang(p, l, r)
        for (const b of bays) {
            leaf(p, l, r, b, open)
        }
        p.save()
        if (phase === 'impact' && r.bay !== undefined && ageMs > 65) {
            const jolt = (ageMs - 65) / 90
            p.translate(0, 3 * Math.sin(jolt * 5) * Math.exp(-jolt * 1.4))
        }
        boards(p, l, r)
        p.restore()
        if (phase === 'impact' && !r.saved) {
            wedge(p, ((r.result?.bay ?? r.fight.play.carrier) + 0.5) * l.bay, l.deck - l.foot * (1 + progress), l.foot)
        }
        if (phase === 'pin') {
            wedge(p, l.bay * ((r.bay ?? 1) + 0.5), l.deck - l.foot * 1.15, l.foot)
        }
        if (r.fight.play.water !== undefined && !r.fight.over) {
            flood(p, l, t, r, r.fight.play.water * l.bay)
        }
        if (paper) {
            p.globalAlpha = 0.096
            p.fillStyle = paper
            p.fillRect(0, 0, l.w, l.h)
            p.globalAlpha = 1
        }
    }
}

function flood(p: Pen, l: Layout, t: number, r: Round, x: number) {
    const recede = r.phase === 'drain' ? clamp(1 - r.progress) : 1
    for (let i = 0; i < 20; i++) {
        const y =
            l.deck -
            recede *
                l.foot *
                ((r.fight.play.brace || r.fight.play.pier !== undefined ? 0.21 : 0.44) +
                    Math.sin(t * 5 + i * 0.7) * 0.07)
        rect(p, '#417d8cd9', x + (l.bay * i) / 20, y, l.bay * 0.05, l.deck - y + 4)
        rect(p, i % 3 === 0 ? light : sea, x + (l.bay * i) / 20, y, l.bay * 0.05, 1.5)
    }
}
