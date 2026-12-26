export const ink = '#102c38'
export const black = '#081e2a'
export const sea = '#7dcbc1'
export const steel = '#286274'
export const light = '#fff9ea'
export const gold = '#ffbe56'
export const rust = '#c4442e'

export type Pen = CanvasRenderingContext2D

export function rect(p: Pen, c: string, x: number, y: number, w: number, h: number) {
    p.fillStyle = c
    p.fillRect(x, y, w, h)
}

export function line(p: Pen, c: string, w: number, x: number, y: number, a: number, b: number) {
    p.beginPath()
    p.moveTo(x, y)
    p.lineTo(a, b)
    p.strokeStyle = c
    p.lineWidth = w
    p.stroke()
}

export function dot(p: Pen, c: string, x: number, y: number, r: number) {
    p.fillStyle = c
    p.beginPath()
    p.arc(x, y, r, 0, Math.PI * 2)
    p.fill()
}

export function tri(p: Pen, c: string, x: number, y: number, a: number, b: number, u: number, v: number) {
    p.beginPath()
    p.moveTo(x, y)
    p.lineTo(a, b)
    p.lineTo(u, v)
    p.fillStyle = c
    p.fill()
}

export const clamp = (x: number) => Math.max(0, Math.min(1, x))
export function ease(x: number) {
    const t = clamp(x)
    return t * t * (3 - 2 * t)
}

export function blend(a: number, b: number, t: number) {
    return a + (b - a) * t
}

export function buffer(width: number, height: number) {
    const c = document.createElement('canvas')
    c.width = width
    c.height = height
    const p = c.getContext('2d')
    if (!p) {
        throw new Error('Canvas required')
    }
    return p
}

export class Layout {
    w = 0
    h = 0
    deck = 0
    bay = 0
    size = 0
    gap = 0
    horizon = 0
    sun = 0
    head = 0
    foot = 0
    fade: string | CanvasGradient = black
    set(w: number, h: number) {
        this.w = w
        this.h = h
        this.bay = w / 3
        this.size = Math.min(this.bay * 0.9, h * 0.72)
        this.deck = h - Math.min(h * 0.135, 90)
        this.gap = Math.min(h * 0.44, Math.max(h * 0.357, 145))
        this.horizon = this.deck - this.gap * 0.46
        this.sun = w * 0.709
        this.head = this.deck - this.gap
        this.foot = Math.min(this.bay * 0.3, h * 0.105, 64)
    }
}
