import { track } from './track.ts'
import type { View } from '../renderer.ts'
import type { Road } from './field.ts'
import { bird, gate, sow } from './road.ts'
import type { Contest } from './road.ts'

export function effects(c: CanvasRenderingContext2D, v: View, road: Road, g: Contest) {
    const actor = road.focus
    if (!actor) return
    const o = actor.body
    const { hero } = road.state
    if (g.move === 'charge') track(c, v, road, g)
    const n = g.right.due - g.tick
    const wind = (2 - n + road.fraction) * 0.5
    if (wind > 0 && !road.result && (g.move === 'toll' || g.move === 'knell')) {
        // The halo closes around the weight during the two warning ticks.
        if (v.project(o.x + actor.clapperX, o.y + actor.clapperY, o.z + actor.clapperZ)) {
            const radius = Math.max(12, ((0.59 - 0.24 * wind) * v.f) / v.depth)
            c.beginPath()
            c.arc(v.sx, v.sy, radius, 0, 2 * Math.PI)
            for (let i = 0; i < 8; i++) {
                const x = Math.cos((i * Math.PI) / 4),
                    y = Math.sin((i * Math.PI) / 4)
                c.moveTo(v.sx + x * (radius + 3), v.sy + y * (radius + 3))
                c.lineTo(v.sx + x * (radius + 9), v.sy + y * (radius + 9))
            }
            c.lineWidth = 5
            c.strokeStyle = '#511e0f'
            c.stroke()
            c.lineWidth = 2.5
            c.strokeStyle = wind > 0.5 ? '#fffbd5' : '#ffbf38'
            c.stroke()
        }
        // The echo crosses the gap and reaches the player's feet on the due tick.
        const z = o.z + (hero.z - o.z) * wind
        if (v.project(o.x, road.ground(z) + 0.15, z)) {
            const k = v.f / v.depth
            c.lineWidth = 2
            c.strokeStyle = '#ffcf61'
            c.beginPath()
            c.ellipse(v.sx, v.sy, (0.5 + wind) * k, 0.18 * k, 0, 0, 2 * Math.PI)
            c.stroke()
        }
    }
    if (wind > 0 && !road.result && g.move === 'fan') {
        for (let i = 0; i < 38; i++) {
            const u = (wind * 2 + i * 0.37) % 1
            const x = o.x + Math.sin(1.7 * i) * (1 + u)
            if (v.project(x, o.y + 0.45 + (1 - u) * (i % 6) * 0.38, o.z + 2.3 + 3 * u)) {
                c.fillStyle = i % 2 ? '#fff9dd' : '#b8ebff'
                c.fillRect(v.sx, v.sy, 4, 3)
            }
        }
    }
    if (n <= 2 && !road.result && g.move === 'pound' && v.project(o.x, road.ground(o.z + 3) + 0.08, o.z + 3)) {
        const scale = v.f / v.depth
        c.strokeStyle = '#ff9b4e'
        c.fillStyle = '#d33a1666'
        c.lineWidth = 3
        c.beginPath()
        c.ellipse(v.sx, v.sy, scale * 0.94, scale * 0.35, 0, 0, 2 * Math.PI)
        c.fill()
        c.stroke()
    }
    if (road.aid < 0.32) {
        for (let i = 31; i < 33; i++) {
            const p = road.state.people[i]?.target
            if (!p) {
                continue
            }
            v.project(p.x, p.y + 1.6, p.z)
            c.beginPath()
            c.moveTo(v.sx, v.sy)
            v.project(o.x, o.y + 2.4, o.z + 1)
            c.lineTo(v.sx, v.sy)
            c.strokeStyle = '#fff19f'
            c.lineWidth = 2
            c.stroke()
        }
    }
    if (road.slash < 0.14 && g.left.weapon !== 'Blade') {
        v.project(hero.x, hero.y + 1.32, hero.z - 0.5)
        c.beginPath()
        c.moveTo(v.sx, v.sy)
        v.project(o.x, o.y + 1.6, o.z + 0.8)
        c.lineTo(v.sx, v.sy)
        c.strokeStyle = g.left.weapon === 'Bow' ? '#ffe4b7' : '#6affff'
        c.lineWidth = 3
        c.stroke()
    }
    const t = road.burst
    if (t < 1.45 && g.site !== gate && g.site !== sow) {
        const salt = g.site === bird
        const x = g.site.x + (salt ? -1.7 : 1.9)
        for (let i = 0; i < 52; i++) {
            const u = t * (1 + (i % 5))
            const y = o.y + 0.72 + (1 + (i % 9)) * t - 8 * t * t
            if (y < o.y || !v.project(x + u * Math.sin(i * 7), y, g.site.z + (salt ? 1.6 : 0) + u * Math.cos(i * 5)))
                continue
            c.fillStyle = salt ? '#fffbe5' : i % 2 ? '#f5aa38' : '#b2753a'
            c.fillRect(v.sx, v.sy, 3 + (i % 5), 4 + (i % 4))
        }
    }
    if (t < 2.1 && g.site === gate) {
        const w = road.wagon
        for (let i = 0; i < 68; i++) {
            const u = t * (1 + (i % 7) * 0.69)
            const h = 1 + (3 + (i % 11)) * t - 7 * t * t
            if (h < 0) {
                continue
            }
            v.project(w.x + u * Math.sin(i * 7), w.y + h, w.z + u * Math.cos(i * 7))
            c.fillStyle = i % 3 ? '#ffffea' : '#c8e0ee'
            c.fillRect(v.sx, v.sy, 3 + (i % 6), 3 + (i % 4))
        }
    }
}
