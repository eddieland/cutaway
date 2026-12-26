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
export const black = '#000000'
export const bone = '#fff2bc'
// Two warm and two cool papers. Within each pair the lightness also changes.
export const colors = ['#ff6435', '#ffe664', '#73e6ff', '#a080ff'] as const
export const tau = Math.PI * 2
const cache = new Map<string, Path2D>()

export function path(d: string, fill: string): void {
    let p = cache.get(d)
    if (!p) {
        p = new Path2D(d)
        cache.set(d, p)
    }
    c.fillStyle = fill
    c.fill(p, 'evenodd')
}

export function disk(x: number, y: number, r: number, fill: string): void {
    c.beginPath()
    c.arc(x, y, r, 0, tau)
    c.fillStyle = fill
    c.fill()
}

export function push(x: number, y: number, size = 1, angle = 0): void {
    c.save()
    c.translate(x, y)
    if (angle) {
        c.rotate(angle)
    }
    c.scale(size, size)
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
