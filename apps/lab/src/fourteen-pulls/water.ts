import { createRng } from '@cutaway/core'

import type { Layout, Pen } from './paint.ts'
import { blend, dot, gold, ink, light, line, rect, rust, sea, steel, tri } from './paint.ts'

function beacon(p: Pen, x: number, y: number, r: number) {
    p.save()
    p.translate(x, y)
    p.scale(r, r)
    tri(p, ink, -15, 2, -7, -73, 12, 2)
    rect(p, ink, -7, -71, 14, 72)
    tri(p, light, -4, -61, 4, -61, 11, 0)
    tri(p, light, -4, -61, -5, 0, 11, 0)
    rect(p, rust, -5, -34, 12, 12)
    rect(p, ink, -12, -68, 24, 4)
    rect(p, gold, -6, -78, 12, 10)
    line(p, ink, 2, 0, -78, 0, -68)
    tri(p, ink, -11, -78, 0, -88, 11, -78)
    rect(p, ink, -1, -98, 2, 14)
    tri(p, rust, 0, -98, 22, -94, 0, -92)
    p.restore()
}

export function harbor(p: Pen, l: Layout) {
    const { w, h, horizon, sun, gap } = l
    const rng = createRng(17)
    const sky = p.createLinearGradient(0, 0, 0, horizon)
    sky.addColorStop(0, '#327c8b')
    sky.addColorStop(0.48, sea)
    sky.addColorStop(0.83, '#ffe3a3')
    sky.addColorStop(1, '#ffa65e')
    p.fillStyle = sky
    p.fillRect(0, 0, w, h)
    const radius = Math.min(gap * 0.304, w * 0.112)
    const center = horizon - radius * 0.7
    for (let i = 0; i < 22; i++) {
        const a = i * 0.17 + 3.1
        tri(
            p,
            i % 2 === 0 ? '#fffbd618' : '#fffbd607',
            sun,
            center,
            sun + Math.cos(a) * w * 2,
            center + Math.sin(a) * w * 2,
            sun + Math.cos(a + 0.06) * w * 2,
            center + Math.sin(a + 0.06) * w * 2,
        )
    }
    for (let i = 0; i < 28; i++) {
        const s = rng.range(0.026, 0.18) * w
        const x = rng.range(-s, w)
        const y = rng.range(h * 0.08, horizon)
        for (let j = 0; j < 6; j++) {
            rect(p, '#fff6d435', x + rng.range(-s, s), y + rng.range(-9, 9), s * rng.range(0.5, 1.8), rng.range(1, 6))
        }
    }
    dot(p, '#ffce7338', sun, center, radius * 1.18)
    dot(p, light, sun, center, radius)
    for (let i = 0; i < 11; i++) {
        rect(
            p,
            '#ffcc895e',
            sun + rng.range(-2, 1) * radius,
            center + rng.range(-1, 0.9) * radius,
            radius * rng.next() * 2,
            2,
        )
    }
    for (const [i, c] of ['#acd1bb', '#70afa8', '#448993', steel].entries()) {
        let prev = 0
        for (let j = 0; j <= 110; j++) {
            const x = (w * j) / 110
            const cliff = Math.max(0, 1 - (Math.min(x, w - x) / w) * (2.5 + i * 1.5))
            const crest = 0.6 + Math.cos((x / w) * 21 + i * 11) * 0.22 + rng.range(-0.12, 0.12)
            const y = horizon + gap * (i * 0.055 - 0.075 - cliff * crest * 0.67)
            const step = w / 110
            if (j > 0) {
                rect(p, c, x - step - 0.5, Math.max(y, prev) - 0.5, step + 1, horizon * 1.3)
                tri(p, c, x - step - 0.5, prev, x + 0.5, y, y > prev ? x - step : x, Math.max(prev, y))
            }
            prev = y
        }
    }
    const water = p.createLinearGradient(0, horizon, 0, h)
    water.addColorStop(0, sea)
    water.addColorStop(0.25, '#368390')
    water.addColorStop(0.5, steel)
    water.addColorStop(1, ink)
    p.fillStyle = water
    p.fillRect(0, horizon, w, h - horizon)
    for (let i = 0; i < 2; i++) {
        p.save()
        if (i) {
            p.translate(w, 0)
            p.scale(-1, 1)
        }
        const coast = w * (i ? 0.16 : 0.23)
        for (let j = 0; j < 40; j++) {
            const x = coast * rng.next()
            const y = horizon - (1 - x / coast) * gap * rng.range(0.18, 0.28)
            const wide = gap * rng.range(0.025, 0.13)
            rect(p, steel, x, y, wide, horizon + 5 - y)
            tri(p, steel, x - 2, y + 1, x + wide * 0.45, y - wide * 0.45, x + wide + 2, y + 1)
            rect(p, '#ffcd83', x + 2, y + 4, 2, 3)
        }
        if (!i) {
            beacon(p, coast * 0.66, horizon - gap * 0.068, Math.min(gap / 210, w / 920))
        }
        for (let j = 0; j < 20; j++) {
            const x = coast * rng.next()
            const y = horizon + 5 - (coast - x) * 0.095
            tri(p, ink, x, y, coast * 1.1, horizon + 7, x - 30, horizon + 7)
        }
        p.restore()
    }
    for (let i = 0; i < 480; i++) {
        const y = rng.range(horizon, h)
        const x = rng.range(0, w)
        const c = Math.abs(x - sun) < radius * 0.74 ? '#fff0b0a0' : '#a7e3ce50'
        rect(p, c, x, y, rng.range(1, 0.037 * w), rng.range(0.25, 1.6))
    }
}

export function boat(p: Pen, x: number, y: number, s: number, c: string) {
    p.save()
    p.translate(x, y)
    p.scale(s, s)
    rect(p, ink, -1.5, -91, 3, 90)
    tri(p, c, -5, -85, -5, -17, -53, -17)
    tri(p, c, 3, -69, 4, -17, 43, -17)
    tri(p, '#d39953', -5, -85, -5, -17, -12, -17)
    tri(p, rust, 1, -92, 18, -89, 1, -86)
    line(p, ink, 1, -58, -10, -1, -88)
    line(p, ink, 1, 51, -11, 1, -77)
    rect(p, ink, -35, -11, 68, 12)
    tri(p, ink, -35, 1, -59, -11, -34, -11)
    tri(p, ink, 32, 1, 55, -11, 32, -11)
    rect(p, rust, -59, -13, 114, 3)
    rect(p, '#fff5da', -43, 2, 100, 1.5)
    p.restore()
}

export function waves(p: Pen, l: Layout, t: number, open: number) {
    const { sun, w, h, horizon, gap } = l
    const s = Math.min(gap * 0.0045, w / 630)
    for (let i = 0; i < 118; i++) {
        const q = i / 118
        const x = (i * 163.2 + Math.sin(i * 13 + t * 0.7) * 12 + w) % w
        const y = blend(horizon, h, q) + Math.sin(i + t * 2) * 1.2
        const bright = Math.abs(x - sun) < w * 0.06
        rect(p, bright ? gold : i % 3 === 0 ? sea : '#85dad072', x, y, 6 + q * w * 0.027, 1 + q)
    }
    for (let i = 0; i < 6; i++) {
        const x = w * ((0.32 + i * 0.026 + t * 0.006) % 1)
        const y = horizon - gap * (0.33 + Math.sin(i * 31 + t * 0.35) * 0.06)
        const wing = Math.min(8, w * 0.009)
        const dy = wing * (0.24 + Math.sin(t * 5 + i) * 0.44)
        line(p, ink, 1.4, x - wing, y - dy, x, y)
        line(p, ink, 1.4, x + wing, y - dy, x, y)
    }
    for (let i = 0; i < 3; i++) {
        const size = i === 1 ? 0.88 : 0.59
        const x = w * (0.308 + i * 0.192 - open * 0.54) + Math.sin(t * 0.24 + i) * 5
        const y = horizon + gap * size * 0.037 + Math.cos(t * 1.6 + i) * 1.4
        boat(p, x, y, s * size, i === 1 ? light : '#ffe2a4')
    }
}
