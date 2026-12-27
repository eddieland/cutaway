import type { View } from '../renderer.ts'
import type { Road } from './field.ts'
import { tileX } from './east.ts'
import type { Contest } from './road.ts'

// Chalk on the near lip of the rut. The arrow points down the charge,
// the shield sits behind the bank and the ring follows the queued step.
export function track(c: CanvasRenderingContext2D, v: View, road: Road, g: Contest) {
    if (g.bank === undefined || road.result) return
    const bank = g.bank
    const y = road.state.hero.y + 0.05
    const after = g.projectedTile(road.order)
    const scale = Math.min(1.45, v.f / 515)
    c.save()
    c.lineCap = c.lineJoin = 'round'
    function ink() {
        c.strokeStyle = '#351d1b'
        c.lineWidth = 5 * scale
        c.stroke()
        c.strokeStyle = '#ffedba'
        c.lineWidth = 2 * scale
        c.stroke()
    }
    c.beginPath()
    for (let tile = g.right.tile; tile >= bank; tile--) {
        v.project(tileX(tile), y, 1.95)
        if (tile === bank) {
            c.moveTo(v.sx, v.sy - 12 * scale)
            c.lineTo(v.sx, v.sy + 12 * scale)
        } else {
            c.moveTo(v.sx + 6 * scale, v.sy - 8 * scale)
            c.lineTo(v.sx - 5 * scale, v.sy)
            c.lineTo(v.sx + 6 * scale, v.sy + 5 * scale)
        }
    }
    ink()
    if (bank > 0) {
        v.project(tileX(bank - 1), y, 1.95)
        c.save()
        c.translate(v.sx, v.sy)
        c.scale(scale, scale)
        c.beginPath()
        c.moveTo(0, -12)
        c.lineTo(11, -9)
        c.quadraticCurveTo(12, 6, 0, 13)
        c.quadraticCurveTo(-12, 6, -11, -9)
        c.closePath()
        c.fillStyle = '#173e49'
        c.fill()
        c.lineWidth = 5
        c.strokeStyle = '#281918'
        c.stroke()
        c.lineWidth = 2
        c.strokeStyle = '#ffedba'
        c.stroke()
        c.beginPath()
        c.moveTo(-5, -1)
        c.lineTo(-1, 3)
        c.lineTo(5, -5)
        c.stroke()
        c.restore()
    }
    if (v.project(tileX(after), y, 0)) {
        c.beginPath()
        c.ellipse(v.sx, v.sy, v.f * 0.028, v.f * 0.01, -0.12, 0, Math.PI * 2)
        ink()
    }
    c.restore()
}
