import { createRng } from '@cutaway/core'
import type { Rng } from '@cutaway/core'

import { box, glow, oval, paper, lightSprite, stamp } from './ink.ts'
import type { Brush } from './ink.ts'

export const RX = 108
export const RY = 89
const tau = Math.PI * 2

function tower(g: Brush, r: Rng, x: number, y: number, w: number, stone: string, side: string): void {
    const h = g.canvas.height
    box(g, stone, x, y, w, h)
    box(g, side, x, y, w * 0.36, h)
    box(g, stone, x - 1, y, w + 2, 4)
    for (let j = 0; j < w; j += 4) {
        box(g, stone, x + j - 1, y - 3, 2, 4)
    }
    if (r.chance(0.73)) {
        for (let j = 0; j < w * 1.8; j++) {
            const dx = Math.floor(j / 3.6)
            box(g, stone, x + dx, y - j, w - 2 * dx)
        }
        box(g, stone, x + w / 2, y - w * 1.8 - 6, 1, 9)
        if (w > 10) {
            box(g, stone, x + w / 2, y - w * 1.8 - 5, 6, 2)
            box(g, stone, x + w / 2 + 4, y - w * 1.8 - 4, 5, 2)
        }
    }
    for (let j = y + 7; j < h; j += 10) {
        box(g, stone, x - 1, j + 6, w + 2, 2)
        for (let i = 2; i < w - 2; i += 4) {
            if (r.chance(0.6)) {
                box(g, r.chance(0.35) ? '#ffb069' : '#d96151', x + i, j, 1, 3)
            }
        }
    }
}

function sky(g: Brush, r: Rng, cy: number): void {
    const { width: w, height: h } = g.canvas
    const horizon = cy + 20
    const dusk = g.createLinearGradient(0, 0, 0, horizon)
    const colors = ['#12102b', '#302050', '#61337b', '#ae4479', '#fa6553', '#ffac58']
    for (const [i, c] of colors.entries()) {
        dusk.addColorStop(i / 5, c)
    }
    g.fillStyle = dusk
    g.fillRect(0, 0, w, h)
    for (let i = 0; i < w * 0.39; i++) {
        const x = r.int(w)
        const y = r.int(cy * 0.69)
        box(g, '#ffd89777', x, y)
        if (r.chance(0.13)) {
            box(g, '#fff1ad', x - 1, y, 3)
            box(g, '#fff1ad', x, y - 1, 1, 3)
        }
    }
    const narrow = w < 350
    const sx = w / 2 - (narrow ? 70 : 153)
    const sy = cy - (narrow ? Math.min(119, Math.max(83, cy - 107)) : 54)
    glow(g, '#ff884b', sx, sy, 70)
    oval(g, '#ffdb84', sx, sy, 24, 24)
    oval(g, '#ffefac', sx, sy - 3, 21, 20)
    // Flat anvils and broken bands at several heights, catching the last sunlight.
    for (let i = 0; i < w * 0.26; i++) {
        const x = r.int(w)
        const y = r.int(Math.round(cy * 0.52)) + cy * 0.42
        const width = r.int(36) + 8
        const color = y < cy * 0.61 ? '#51256866' : '#ab385b80'
        box(g, color, x, y, width, r.int(4) + 1)
        box(g, color, x + width * 0.4, y - 2, width * 0.4, 2)
        box(g, '#ffaf7555', x - 9, y + 4, width * 0.7, 1)
    }
    for (const [level, stone] of ['#c44858', '#8c365b', '#57254d', '#311a3d'].entries()) {
        const y = horizon + level * 14 - 10
        let top = 0
        for (let x = 0; x < w; x++) {
            top = top * 0.91 + r.range(-2, 2)
            const peak = Math.sin(x * 0.052 + level) * 6 + Math.cos(x * 0.023 + level * 3) * 8
            box(g, stone, x, y + top + peak, 1, h)
        }
        for (let i = 0; i < w / 14; i++) {
            const x = r.int(w)
            tower(g, r, x, y - r.int(32), r.int(5) + 4, stone, stone)
        }
    }
    if (narrow) {
        for (let i = 0; i < 16; i++) {
            const x = i % 2 === 0 ? r.int(45) : w - 10 - r.int(44)
            tower(g, r, x, cy - 74 - r.int(35), 5 + r.int(5), '#592550', '#763056')
        }
        tower(g, r, 16, cy - 97, 12, '#281635', '#3c1c41')
        tower(g, r, w - 42, cy - 99, 14, '#35173d', '#56204c')
        tower(g, r, w - 29, cy - 92, 10, '#261538', '#391d41')
    }
    for (const direction of [-1, 1]) {
        g.save()
        g.translate(Math.floor(w / 2), 0)
        g.scale(direction, 1)
        for (let i = 0; i < 7; i++) {
            tower(g, r, 175 + i * 7, cy - 39 + r.int(28), 14, '#39204a', '#502250')
        }
        tower(g, r, 192, cy - 68, 20, '#311838', '#4a1c43')
        tower(g, r, 172, cy - 34, 15, '#281635', '#3c1c41')
        for (let i = 0; i < 23; i++) {
            box(g, '#241531', 124 + i * 6, cy + 21 - i * 1.3, 6, h)
            box(g, '#241531', 124 + i * 6, cy + 17 - i * 1.3, 3, 5)
        }
        for (let i = 0; i < 12; i++) {
            const x = 114 + i * 12
            box(g, '#100e22', x, cy + 39 - i * 1.8, 9, h)
            box(g, '#100e22', x + 2, cy + 36 - i * 1.8, 5, 4)
            box(g, '#a03645', x + 3, cy + 42 - i * 1.8, 3, h)
            box(g, '#ec633c', x + 3, cy + 42 - i * 1.8, 1, h)
        }
        g.restore()
    }
}

function curtain(g: Brush, r: Rng, cy: number, side: number): void {
    const { width: w, height: h } = g.canvas
    const wall = w > 320 ? Math.min(39, (w - 300) * 0.3) : 6
    g.save()
    g.translate(side === 1 ? 0 : w, 0)
    g.scale(side, 1)
    box(g, '#110e24', 0, 0, wall, h)
    for (let y = 0; y < h; y += 10) {
        const width = wall + r.int(5)
        box(g, '#22142c', 0, y, width, 10)
        box(g, '#42203b', width - 3, y, 4, 9)
        box(g, '#7a3243', width, y + 1, 1, 6)
        box(g, '#311833', 0, y, wall, 1)
        box(g, '#110e25', wall - r.int(15), y, 1, 10)
    }
    for (let j = 0; j < 32; j++) {
        const reach = 13 + Math.floor(75 / (j + 2))
        box(g, '#110d24', wall - 3, j, reach, 1)
    }
    if (w > 315) {
        const x = wall + 9
        const length = cy - 32
        box(g, '#151025', wall, 19, 42, 4)
        box(g, '#a04a44', wall, 20, 43, 1)
        for (let j = 0; j < 25; j++) {
            const end = length - Math.abs(12 - j) * 1.5 - r.int(5)
            const c = j < 4 || j > 21 ? '#6e1939' : j < 10 ? '#aa2440' : '#8e1d39'
            box(g, c, x + j, 22, 1, end - 22)
            box(g, '#fd7741', x + j, end - 5, 1, 1)
        }
        for (const k of [-1, 1]) {
            box(g, '#ea5432', x + 12 + 10 * k, 23, 1, length - 43)
            for (let j = 0; j < 9; j++) {
                box(g, '#ff9d49', x + 12 + j * k * 0.75, length - 36 - j, 2, 3)
                box(g, '#ff9d49', x + 12 + j * k * 0.75, length - 52 + j, 2, 3)
            }
        }
        box(g, '#ffb443', x + 12, length - 47, 2, 16)
    }
    for (let i = 0; i < w * 0.52; i += 4) {
        const height = Math.max(0, cy + 52 + i * 0.41 + r.int(16))
        box(g, '#110e20', i, height, 5, h)
        box(g, '#421a31', i, height, 4, 2)
    }
    g.restore()
}

// A low resolution mosaic. Every tile, rim stud and telegraph shares the same projection.
function dais(g: Brush, r: Rng, cx: number, cy: number): void {
    const w = RX + 10
    const h = RY + 9
    oval(g, '#110d20', cx, cy + 16, w + 1, h)
    for (let i = 0; i < 30; i++) {
        const a = (i * Math.PI) / 30
        const x = cx + w * Math.cos(a)
        const y = cy + h * Math.sin(a)
        const next = cx + w * Math.cos(a + Math.PI / 30)
        box(g, i % 3 ? '#342038' : '#502639', next, y, x - next - 1, 30)
        box(g, '#ff7a37', x - 2, y, 1, 23)
        glow(g, '#ff402d99', x - 2, y + 18, 9)
    }
    oval(g, '#1a1026', cx, cy + 6, w + 1, h)
    oval(g, '#834449', cx, cy + 3, w + 1, h)
    oval(g, '#231429', cx, cy + 1, w + 1, h)
    const blocks = ['#373049', '#39344e', '#403650', '#3d344e', '#413750', '#39314b', '#423850']
    const tile = Array.from({ length: 1024 }, () => blocks[r.int(blocks.length)] ?? '#392e45')
    for (let y = -h; y <= h; y++) {
        for (let x = -w; x <= w; x++) {
            const dy = (y * RX) / RY
            const dist = Math.hypot(x, dy)
            if (dist > w) {
                continue
            }
            const angle = Math.atan2(dy, x)
            const row = Math.floor((y + 105) / 10)
            const col = x + 200 + (row % 2) * 9
            let c = tile[row * 32 + Math.floor(col / 18)] ?? '#383047'
            if (col % 18 === 0 || (y + 105) % 10 === 0) {
                c = '#2c253c'
            } else if ((y + 105) % 10 === 1 || col % 18 === 1) {
                c = '#4d405c'
            }
            if (r.chance(0.052)) {
                c = r.chance(0.5) ? '#54405a' : '#2f283f'
            }
            if (Math.abs(dist - 53) < 0.65 || Math.abs(dist - 56) < 0.6 || Math.abs(dist - 94) < 0.6) {
                c = '#6d4c5e'
            }
            if (dist < 50 && Math.cos(angle * 12) > (dist - 32) / 17) {
                c = '#35283f'
            }
            if (dist < 39) {
                c = '#38293f'
            }
            if (dist > 102) {
                const join = Math.cos(angle * 48)
                c = join > 0.88 ? '#291d32' : join > 0 ? '#6f4b5d' : '#604258'
                if (dist < 104 || dist > 116) {
                    c = '#332133'
                }
                if (Math.abs(dist - 105) < 0.65 || Math.abs(dist - 115) < 0.7) {
                    c = '#cb8057'
                }
                if (Math.abs(dist - 110) < 1.2) {
                    c = '#36263b'
                }
                if (join < -0.6 && Math.abs(dist - 110) < 0.75) {
                    c = '#feb65c'
                }
            }
            box(g, c, cx + x, cy + y)
        }
    }
    for (let i = 0; i < 16; i++) {
        const a = (i * tau) / 16
        const x = cx + Math.cos(a) * (RX + 2)
        const y = cy + Math.sin(a) * (RY + 2)
        for (let j = -5; j <= 5; j++) {
            const length = 5 - Math.abs(j)
            box(g, '#311e34', x - length, y + j, 2 * length + 1)
            if (length > 1) {
                box(g, length === 4 ? '#ffeb89' : '#fe913c', x - length + 2, y + j, 2 * length - 3)
            }
        }
        glow(g, '#ff812c66', x, y, 11)
    }
}

export function paintArena(w: number, h: number, cx: number, cy: number): HTMLCanvasElement {
    const g = paper(w, h)
    const r = createRng(14)
    sky(g, r, cy)
    curtain(g, r, cy, 1)
    curtain(g, r, cy, -1)
    const shade = g.createLinearGradient(0, cy + 35, 0, h)
    shade.addColorStop(0, '#0b091900')
    shade.addColorStop(1, '#0b0919')
    g.fillStyle = shade
    g.fillRect(0, 0, w, h)
    dais(g, r, cx, cy)
    const fall = g.createLinearGradient(0, cy + 99, 0, cy + 133)
    fall.addColorStop(0, '#110c1b00')
    fall.addColorStop(1, '#110c1bef')
    g.fillStyle = fall
    g.fillRect(0, cy + 99, w, h)
    return g.canvas
}

const torchLight = lightSprite('#ff4822bb', 27)
const coals = createRng(22)
const sparks = Array.from({ length: 130 }, () => ({
    dx: coals.range(-1, 1),
    dy: coals.next(),
    speed: coals.range(3, 13),
}))

export function firelight(g: Brush, cx: number, cy: number, t: number): void {
    for (const s of sparks) {
        const x = cx + s.dx * cx + Math.sin(s.speed + t) * 4
        const y = g.canvas.height - ((s.dy * g.canvas.height + t * s.speed) % g.canvas.height)
        if (Math.hypot(x - cx, (y - cy) * 1.2) > 110) {
            box(g, s.speed > 9 ? '#ffdf85' : '#ff845790', x, y, 1, s.speed > 10 ? 2 : 1)
        }
    }
    for (let i = 0; i < 4; i++) {
        const x = cx + (i % 2 ? 1 : -1) * 95
        const y = cy + (i < 2 ? -62 : 63)
        oval(g, '#1b1026', x, y, 9, 4)
        box(g, '#241a32', x - 5, y - 10, 11, 11)
        box(g, '#824040', x - 3, y - 10, 2, 9)
        box(g, '#dd6d36', x - 6, y - 4, 13, 1)
        box(g, '#442239', x - 7, y - 12, 15, 6)
        box(g, '#a24d3a', x - 9, y - 14, 19, 4)
        box(g, '#f9a553', x - 9, y - 13, 19, 1)
        stamp(g, torchLight, x, y - 18)
        for (let j = -6; j <= 6; j++) {
            const tall = 3 + (6 - Math.abs(j)) * (1.5 + Math.sin(j * 14 + Math.floor(t * 13) + i) * 0.9)
            box(g, '#ff4421', x + j, y - 14, 1, -tall)
            box(g, '#ffa424', x + j, y - 14, 1, -tall * 0.68)
            box(g, '#fff074', x + j, y - 14, 1, -tall * 0.34)
        }
    }
}
