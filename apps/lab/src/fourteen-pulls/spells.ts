import { RX, RY } from './arena.ts'
import { tones } from './cast.ts'
import { danger } from './fight.ts'
import type { Move } from './fight.ts'
import { box, glow, paper } from './ink.ts'

export function sigil(move: Move): HTMLCanvasElement {
    const g = paper(32, 32)
    const [, hot, light, white, dark] = tones[move]
    glow(g, hot, 16, 16, 17)
    for (let y = -14; y <= 14; y++) {
        for (let x = -14; x <= 14; x++) {
            const d = Math.hypot(x, y)
            const dx = Math.abs(x)
            const dy = Math.abs(y)
            let depth = 0
            if (move === 'Ring') {
                depth = 4.3 - Math.abs(d - 10)
            }
            if (move === 'Slam') {
                depth = 10 - d + Math.cos(Math.atan2(y, x) * 8) * 3
            }
            if (move === 'Cross') {
                depth = Math.min(14 - Math.max(dx, dy), 5 - Math.min(dx, dy))
            }
            if (move === 'Cleave') {
                depth = Math.min(22 - dx - dy, 6 - Math.abs(dx - dy))
            }
            if (depth < 0) {
                continue
            }
            let c = dark
            if (depth > 1) {
                c = hot
            }
            if (depth > 2) {
                c = light
            }
            if (depth > 3 && (y <= 0 || d < 9)) {
                c = white
            }
            if (move === 'Slam' && d < 6) {
                c = d < 4 ? white : hot
            }
            box(g, c, x + 16, y + 16)
        }
    }
    for (let i = 0; i < 8; i++) {
        const angle = ((i + 0.5) * Math.PI) / 4
        box(g, i % 2 ? white : light, 15 + Math.cos(angle) * 15, 15 + Math.sin(angle) * 15, 2, 2)
    }
    return g.canvas
}

// Use the hit test itself to stencil the floor, including the inner edge of the Ring.
function stencil(move: Move): HTMLCanvasElement {
    const g = paper(2 * RX + 1, 2 * RY + 1)
    const [, hot, light, white] = tones[move]
    const mask = (x: number, y: number) => {
        const radius = Math.hypot(x / RX, y / RY)
        return radius <= 1 && danger(move, { angle: Math.atan2(y / RY, x / RX), radius })
    }
    for (let x = -RX; x <= RX; x++) {
        for (let y = -RY; y <= RY; y++) {
            if (mask(x, y)) {
                const edge = !mask(x + 2, y) || !mask(x - 2, y) || !mask(x, y + 2) || !mask(x, y - 2)
                box(g, edge ? white : (x + y) % 9 === 0 ? light : hot, x + RX, y + RY)
            }
        }
    }
    return g.canvas
}

export const masks = {
    Slam: stencil('Slam'),
    Ring: stencil('Ring'),
    Cross: stencil('Cross'),
    Cleave: stencil('Cleave'),
}
