import { createRng } from '@cutaway/core'

import type { Stage } from './drive.ts'
import type { Point } from './road.ts'

export type Pen = CanvasRenderingContext2D
export const ink = '#192536'
export const sun = '#ffda37'
export const paper = '#fff9db'
export const red = '#f3412f'

export function pen(canvas: HTMLCanvasElement) {
    const ctx = canvas.getContext('2d')
    if (!ctx) {
        throw new Error('Canvas unavailable')
    }
    return ctx
}
export function box(c: Pen, x: number, y: number, w: number, h: number, color: string, r = 0) {
    c.fillStyle = color
    if (!r) {
        c.fillRect(x, y, w, h)
        return
    }
    c.beginPath()
    c.roundRect(x, y, w, h, r)
    c.fill()
}
export function oval(c: Pen, x: number, y: number, w: number, h: number, color: string) {
    c.fillStyle = color
    c.beginPath()
    c.ellipse(x, y, w, h, 0, 0, Math.PI * 2)
    c.fill()
}
export function shape(c: Pen, color: string, ...xy: number[]) {
    c.fillStyle = color
    c.beginPath()
    for (let j = 0; j < xy.length; j += 2) {
        c.lineTo(xy[j] ?? 0, xy[j + 1] ?? 0)
    }
    c.closePath()
    c.fill()
}
export function place(c: Pen, p: Point, n = 0) {
    c.translate(p.x, p.y)
    c.rotate(p.angle)
    c.translate(0, n)
}

function pine(c: Pen, x: number, y: number, r: number, tint: number) {
    oval(c, x + 1, y + 0.2, r * 1.25, r * 0.57, '#27583266')
    box(c, x - 0.45, y - 2, 0.9, 2.4, '#714a31')
    for (let i = 0; i < 2; i++) {
        const w = r * (1 - 0.25 * i)
        const b = y - r * (0.35 + i * 0.86)
        const top = b - w * 1.95
        shape(c, tint ? '#146957' : '#196353', x - w, b, x, top, x + w, b, x, b + 0.28 * w)
        shape(c, tint ? '#35a058' : '#208c60', x - w, b, x, top, x, b + 0.28 * w)
        shape(c, tint ? '#7ec847' : '#56b458', x - w, b, x, top, x - 0.12 * w, top + 0.75 * w)
    }
}

function boat(c: Pen, x: number, y: number) {
    c.save()
    c.translate(x, y)
    oval(c, 0, 1, 8, 1.6, '#abf4da')
    shape(c, ink, -6, -1, 6, -1, 3.6, 1, -4, 1)
    shape(c, red, -5.8, -0.8, 5.8, -0.8, 4.3, 0.1, -4.8, 0.1)
    box(c, -0.3, -10, 0.4, 9, ink)
    shape(c, paper, -0.5, -9, -0.5, -1.6, -5, -1.6)
    shape(c, '#fff', 0.45, -8, 0.45, -1.6, 5, -1.6)
    shape(c, sun, -0.3, -10, -0.3, -8, -3, -9)
    c.restore()
}

function tower(c: Pen, x: number, y: number) {
    c.save()
    c.translate(x, y)
    oval(c, 2, 0, 7, 2.7, '#28473655')
    oval(c, 0, 0, 4.6, 1.9, '#70483a')
    shape(c, paper, -4, 0, -2.2, -14, 2.2, -14, 4, 0)
    shape(c, red, -3.8, -2, -3.35, -5.5, 3.35, -5.5, 3.8, -2)
    shape(c, red, -3, -9, -2.5, -12, 2.5, -12, 3, -9)
    shape(c, '#37304940', 1, -14, 2.2, -14, 4, 0, 1.6, 0)
    box(c, -0.9, -2.8, 1.8, 3, ink, 0.6)
    box(c, -0.7, -8.6, 1.4, 1.8, ink, 0.35)
    box(c, -3.4, -14, 6.8, 1.2, ink)
    box(c, -2.1, -17.4, 4.2, 3.4, ink)
    box(c, -1.6, -17, 2.8, 2.6, sun)
    shape(c, red, -3, -17.4, 0, -20, 3, -17.4)
    c.restore()
}

function flag(c: Pen, x: number, y: number) {
    box(c, x - 0.2, y - 8, 0.4, 8, ink)
    for (let i = 0; i < 6; i++) {
        for (let j = 0; j < 4; j++) {
            box(c, x + i * 0.95, y - 8 + j * 0.95 + 0.4 * Math.sin(i), 1, 1, (i + j) % 2 ? ink : paper)
        }
    }
}

function stand(c: Pen, x: number, y: number) {
    oval(c, x + 1, y + 1, 8, 2.4, '#48593260')
    box(c, x - 6, y - 4, 12, 5, '#be6740')
    box(c, x - 5.5, y - 3.4, 11, 3.2, ink)
    for (let i = 0; i < 7; i++) {
        const u = x - 7 + i * 2
        const color = i % 2 ? paper : red
        box(c, u, y - 4, 2.05, 1.5, color, 0.4)
        shape(c, color, u, y - 4, u + 1.5, y - 8, u + 3.55, y - 8, u + 2.1, y - 4)
    }
    box(c, x - 6, y - 0.5, 12, 1, paper)
    box(c, x - 0.2, y - 12, 0.4, 4, ink)
    shape(c, sun, x, y - 12, x + 4, y - 11, x, y - 10)
}

export function view(width: number, height: number) {
    const tall = height > width
    const scale = tall ? Math.min(width / 126, height / 182) : Math.min(width / 186, height / 124)
    return { scale, angle: tall ? Math.PI / 2 : 0, width, height }
}
export type View = ReturnType<typeof view>
export function world(c: Pen, v: View) {
    c.translate(v.width / 2, v.height / 2)
    c.scale(v.scale, v.scale)
    c.rotate(v.angle)
    c.translate(-73, -45)
}

function asphalt(c: Pen, s: Stage, path: Path2D) {
    c.lineJoin = 'round'
    c.lineCap = 'butt'
    const stripe = (width: number, color: string) => {
        c.strokeStyle = color
        c.lineWidth = width
        c.stroke(path)
    }
    stripe(16, '#75853966')
    stripe(14, '#bfaa64')
    stripe(13, ink)
    stripe(12.4, paper)
    c.setLineDash([2, 2])
    stripe(12.5, '#ef4937')
    c.setLineDash([])
    stripe(10.2, '#373c48')
    stripe(9.4, '#525565')
    stripe(6, '#585b69')
    c.setLineDash([2.5, 3])
    stripe(0.32, '#f7eccf99')
    c.setLineDash([])
    for (let m = 9; m < s.track.lengthM - 8; m += 23) {
        c.save()
        place(c, s.track.at(m))
        shape(c, '#fff6db99', -1, -1.7, 0.1, -1.7, 1.4, 0, 0.1, 1.7, -1, 1.7, 0.3, 0)
        c.restore()
    }
    c.save()
    place(c, s.track.at(0))
    for (let i = 0; i < 3; i++) {
        for (let j = 0; j < 10; j++) {
            box(c, i - 1.5, j - 5, 1.03, 1.03, (i + j) % 2 ? ink : paper)
        }
    }
    c.restore()
    const h = s.driver.habit
    if (!s.mark) {
        return
    }
    c.save()
    place(c, s.track.at(s.mark))
    if (h.panic === 'shade') {
        box(c, -11, -7, 22, 14, '#17233a70')
        for (let x = -11; x <= 11; x += 4) {
            oval(c, x, -8, 3, 3, '#196353')
        }
    } else if (h.panic === 'crest') {
        for (let i = -4; i <= 4; i += 2) {
            shape(c, '#ffcf4a', i - 1, -4, i, -4, i + 1.2, 0, i, 4, i - 1, 4, i + 0.2, 0)
        }
    } else {
        for (let x = -12; x < 12; x += 3) {
            box(c, x, 5.2, 3.1, 2.5, ink)
            box(c, x, 5.3, 2.95, 1.7, x % 2 ? sun : ink)
        }
    }
    c.restore()
}

/** Paint once per course or resize. Props stay upright when the course turns for portrait. */
export function island(c: Pen, s: Stage, v: View) {
    const rng = createRng(237 + s.driver.plan)
    const { width, height, scale, angle } = v
    const margin = c.canvas.height / c.getTransform().d
    const sea = c.createLinearGradient(0, 0, width * 0.33, height)
    sea.addColorStop(0, '#198fb2')
    sea.addColorStop(0.5, '#18b4bf')
    sea.addColorStop(1, '#168eae')
    c.fillStyle = sea
    c.fillRect(0, -margin, width, margin * 2)
    c.save()
    c.scale(scale, scale)
    for (let i = 0; i < (width * margin * 2) / (scale * scale * 40); i++) {
        const x = rng.range(0, width / scale)
        const y = rng.range(-margin / scale, margin / scale)
        box(c, x, y, rng.range(1, 8), rng.range(0.2, 0.9), rng.chance(0.5) ? '#9ffdea55' : '#00649233', 0.5)
        if (i % 6 === 0) {
            box(c, x + 1, y - 1, 2, 0.4, '#b7fffa99')
        }
    }
    c.restore()
    c.save()
    world(c, v)
    const path = new Path2D()
    for (const p of s.track.points) {
        path.lineTo(p.x, p.y)
    }
    path.closePath()
    c.lineJoin = 'round'
    c.save()
    c.translate(Math.sin(angle) * 4, Math.cos(angle) * 4)
    for (const [widthM, color] of [
        [49, '#56e2d48a'],
        [40, '#c6ffed'],
        [38, '#ad673f'],
        [36, '#e99353'],
    ] as const) {
        c.strokeStyle = color
        c.lineWidth = widthM
        c.stroke(path)
    }
    c.restore()
    const grass = ['#9ecc59', '#edb962', '#b8e6d8', '#b0d25e', '#ffca77', '#a1dcb0'][s.driver.plan] ?? '#9ecc59'
    const autumn = s.driver.plan === 1 || s.driver.plan === 4
    const frost = s.driver.plan === 2
    for (const [w, color] of [
        [35, '#ffdf92'],
        [29, '#f7c569'],
        [28, '#74a74b'],
        [26, grass],
    ] as const) {
        c.strokeStyle = color
        c.lineWidth = w
        c.stroke(path)
    }
    c.fillStyle = grass
    // oxlint-disable-next-line unicorn/no-array-fill-with-reference-type -- Canvas fills a Path2D.
    c.fill(path, 'nonzero')
    const props: { x: number; y: number; size: number; kind: number; distance: number }[] = []
    const halfW = width / (2 * scale)
    const halfH = height / (2 * scale)
    c.save()
    c.resetTransform()
    for (let i = 0; i < 2700; i++) {
        const x = rng.range(-22, 168)
        const y = rng.range(-20, 112)
        const inside = c.isPointInPath(path, x, y)
        let distance = Infinity
        for (let j = 0; j < s.track.points.length; j += 8) {
            const p = s.track.points[j]
            if (p) {
                distance = Math.min(distance, (x - p.x) ** 2 + (y - p.y) ** 2)
            }
        }
        if (distance < 75 || (!inside && distance > 147)) {
            continue
        }
        const u = angle ? 45 - y : x - 73
        const w = angle ? x - 73 : y - 45
        const kind = rng.int(20)
        props.push({ x: u, y: w, size: rng.range(1.7, 3.5), kind: distance < 110 ? 0 : kind, distance })
    }
    c.restore()
    asphalt(c, s, path)
    c.restore()
    c.save()
    c.translate(width / 2, height / 2)
    c.scale(scale, scale)
    // Reserve clearings for the grandstands before planting trees around them.
    const shops: typeof props = []
    for (const p of props) {
        if (p.distance > 425 && shops.every((b) => Math.hypot(b.x - p.x, b.y - p.y) > 34)) {
            shops.push(p)
            if (shops.length === 2) {
                break
            }
        }
    }
    const trees: typeof props = []
    for (const p of props.toSorted((a, b) => a.y - b.y)) {
        const { x, y, size, kind } = p
        if (shops.includes(p)) {
            stand(c, x, y)
            continue
        }
        if (shops.some((b) => Math.abs(b.x - x) < 9 && y > b.y - 11 && y < b.y + 4)) {
            continue
        }
        if (kind < 15) {
            if (kind === 0) {
                oval(c, x, y, size * 0.7, 0.55, '#494b2722')
            } else if (kind < 4) {
                oval(c, x, y, 0.39, 0.35, kind === 1 ? paper : '#ffe145')
                oval(c, x + 0.8, y - 0.35, 0.31, 0.29, paper)
            } else {
                shape(c, '#38533155', x - 0.55, y - 0.7, x, y - 0.32, x + 0.5, y - 0.95, x + 0.2, y, x - 0.25, y)
            }
            continue
        }
        if (trees.some((b) => Math.hypot(b.x - x, b.y - y) < size + b.size)) {
            continue
        }
        const r = Math.min(size, (Math.sqrt(p.distance) - 6.5) / 2.7)
        trees.push(p)
        if (autumn && kind % 2) {
            oval(c, x + 1, y, r * 1.3, r * 0.55, '#72342044')
            box(c, x - 0.45, y - 3, 0.9, 3, '#784738')
            oval(c, x, y - r * 1.4, r, r * 1.22, '#ae4529')
            oval(c, x - 0.26, y - r * 1.66, r * 0.94, r, kind === 15 ? '#f17027' : '#ff9b24')
            oval(c, x - 0.7, y - r * 2.1, r * 0.55, r * 0.44, '#ffd84a')
        } else {
            pine(c, x, y, r, kind % 2)
            if (frost) {
                shape(c, paper, x - r * 0.5, y - r * 1.85, x, y - r * 2.67, x + r * 0.5, y - r * 1.85, x, y - r * 1.68)
            }
        }
    }
    const line = s.track.at(0)
    const a = line.angle + angle
    flag(
        c,
        (angle ? 45 - line.y : line.x - 73) + Math.sin(a) * 10,
        (angle ? line.x - 73 : line.y - 45) - Math.cos(a) * 10,
    )
    if (!angle && halfW > 115) {
        oval(c, -105, -15, 12, 6, '#94ece0')
        oval(c, -105, -16, 10, 5, '#ffd582')
        oval(c, -105, -17, 8, 4, grass)
        tower(c, -105, -16)
        boat(c, 103, 26)
        boat(c, -halfW + 13, 35)
    } else if (angle && s.driver.plan === 0) {
        boat(c, halfW - 12, halfH - 27)
        boat(c, halfW - 22, halfH - 10)
    }
    c.restore()
}
