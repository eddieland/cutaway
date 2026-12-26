function surface() {
    const canvas = document.querySelector('canvas')
    const pen = canvas?.getContext('2d', { alpha: false })
    if (!pen) {
        throw new Error('Canvas unavailable')
    }
    return pen
}
export const c = surface()
// These match the drum layouts in style.css. Read .matches on each draw to follow rotation.
export const portrait = matchMedia('(orientation: portrait)')
export const widePhone = matchMedia('(orientation: landscape) and (max-height: 500px)')
// Cache the navigation's safe-area offsets in canvas units. Only read layout on resize.
const nav = document.querySelector('nav')
export const controls = { centerY: 0, width: 0 }
export const ink = '#211330'
export const cream = '#fffadd'
export const red = '#ff4946'
export const gold = '#ffd535'
export const green = '#b4ef46'
export const blue = '#48d8ef'
export const pink = '#ff84b6'
export const colors = [red, gold, blue, pink] as const
export const tau = Math.PI * 2
const cache = new Map<string, Path2D>()

export function path(d: string, fill: string, width = 0, line = ink): void {
    let p = cache.get(d)
    if (!p) {
        p = new Path2D(d)
        cache.set(d, p)
    }
    if (fill) {
        c.fillStyle = fill
        c.fill(p, 'evenodd')
    }
    if (width) {
        c.strokeStyle = line
        c.lineWidth = width
        c.stroke(p)
    }
}

export function oval(x: number, y: number, w: number, h: number, fill: string, width = 0, angle = 0, line = ink): void {
    c.beginPath()
    c.ellipse(x, y, w, h, angle, 0, tau)
    c.fillStyle = fill
    c.fill()
    if (width) {
        c.lineWidth = width
        c.strokeStyle = line
        c.stroke()
    }
}
export function disk(x: number, y: number, r: number, fill: string, width = 0): void {
    oval(x, y, r, r, fill, width)
}
export function push(x: number, y: number, size = 1, angle = 0): void {
    c.save()
    c.translate(x, y)
    if (angle) {
        c.rotate(angle)
    }
    c.scale(size, size)
}
export function spark(x: number, y: number, size: number, color = cream): void {
    push(x, y, size)
    path('M0 -17 Q2 -2 12 0Q2 2 0 17 Q-2 2 -12 0 Q-2 -2 0 -17', color)
    c.restore()
}
export function resize(): number {
    const ratio = Math.min(devicePixelRatio, 2)
    const w = Math.round(innerWidth * ratio)
    const h = Math.round(innerHeight * ratio)
    if (c.canvas.width !== w || c.canvas.height !== h) {
        c.canvas.width = w
        c.canvas.height = h
        if (nav) {
            const unit = 1440 / innerWidth
            controls.centerY = (nav.offsetTop + nav.offsetHeight / 2) * unit
            controls.width = (innerWidth - nav.offsetLeft - nav.offsetWidth + 96) * unit
        }
    }
    c.setTransform(w / 1440, 0, 0, w / 1440, 0, 0)
    c.lineCap = 'round'
    c.lineJoin = 'round'
    return (h * 1440) / w
}
