import type { View } from './renderer.ts'
import type { Thing } from './world.ts'

// Integer rectangles in two-pixel units. The last two are flecks beyond the edge.
const ink = [
    [-5, -5, 9, 10],
    [-4, -6, 6, 12],
    [-7, -3, 13, 6],
    [-6, -4, 11, 8],
    [4, -1, 3, 4],
    [-5, -8, 2, 5],
    [-6, -10, 2, 3],
    [3, -7, 2, 4],
    [-10, -2, 5, 2],
    [-8, 2, 3, 1],
    [5, 2, 5, 2],
    [8, 4, 2, 1],
    [-5, 4, 1, 5],
    [-2, 5, 2, 6],
    [2, 4, 1, 4],
    [4, 3, 1, 2],
    [-11, 7, 2, 2],
    [8, -9, 2, 2],
] as const
function stamp(
    c: CanvasRenderingContext2D,
    x: number,
    y: number,
    turn: number,
    value: number,
    heavy: boolean,
    fresh: boolean,
) {
    c.save()
    c.translate(x, y)
    // Quarter turns keep edges on the pixel grid. Never rotate the number.
    const a = turn === 0 ? 1 : turn === 2 ? -1 : 0
    const b = turn === 1 ? 1 : turn === 3 ? -1 : 0
    c.transform(a, b, -b, a, 0, 0)
    const extra = (heavy ? 2 : 0) + (fresh ? 1 : 0)
    for (let layer = 2; layer >= 0; layer--) {
        const pad = layer + extra + (heavy && layer > 0 ? 1 : 0)
        c.fillStyle =
            layer === 2
                ? '#150d1d'
                : layer === 1
                  ? heavy
                      ? '#f8be47'
                      : value
                        ? '#be94d3'
                        : '#79706a'
                  : value
                    ? '#52266b'
                    : '#e9e3d3'
        for (const [u, v, w, h] of ink) {
            const d = w === 2 && h === 2 ? layer : w <= 2 || h <= 2 ? layer + (heavy ? 1 : 0) : pad
            c.fillRect(2 * u - d, 2 * v - d, 2 * (w + d), 2 * (h + d))
        }
    }
    c.restore()
    c.save()
    c.font = `${heavy ? 27 : 23}px "Bellwick Book", sans-serif`
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.fillStyle = value ? '#fffef5' : '#292132'
    c.fillText(String(value), x, y + 1)
    c.restore()
}
export class Splats {
    marks = Array.from({ length: 8 }, () => ({
        target: undefined as Thing | undefined,
        at: -2,
        value: 0,
        heavy: false,
        turn: 0,
        offset: 0,
    }))
    next = 0
    add(target: Thing, value: number, at: number, heavy = value >= 7) {
        const m = this.marks[this.next % this.marks.length]
        if (!m) {
            return
        }
        m.target = target
        m.at = at
        m.value = Math.min(99, Math.max(0, Math.floor(value)))
        m.heavy = heavy && m.value > 0
        m.turn = Math.imul(++this.next, 0x9e3779b1) >>> 30
        m.offset = 0
        for (const old of this.marks) {
            if (old !== m && old.target === target && old.at > at - 1 && old.offset === 0) {
                m.offset = 56
            }
        }
    }
    draw(c: CanvasRenderingContext2D, view: View, t: number, hero?: Thing) {
        let prevX = -200,
            prevY = -200
        for (let i = 0; i < this.marks.length; i++) {
            const m = this.marks[(this.next + i) % this.marks.length]
            if (!m) {
                continue
            }
            const o = m.target
            if (!o || t < m.at || t >= m.at + 1 || !view.project(o.x, o.y + 1.18, o.z) || view.depth > 19) {
                continue
            }
            let x = Math.round(view.sx)
            let y = Math.round(view.sy)
            if (hero && view.height >= 580) {
                // Under each road health bar, leave the fighter and the changing wrist clear.
                const side = o === hero ? -1 : 1
                x = Math.round(view.width / 2) + side * (Math.min(182, Math.floor(view.width / 2) - 32) - m.offset)
                y = 96
            } else if (m.offset) {
                x += x + 84 > view.width ? -m.offset : m.offset
            }
            if (Math.abs(x - prevX) < 56 && Math.abs(y - prevY) < 56) {
                x = prevX + 84 > view.width || (prevX > 78 && x < prevX) ? prevX - 56 : prevX + 56
            }
            prevX = x
            prevY = y
            stamp(c, x, y, m.turn, m.value, m.heavy, t - m.at < 0.065)
        }
    }
}
