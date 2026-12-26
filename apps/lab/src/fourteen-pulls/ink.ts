export type Brush = CanvasRenderingContext2D

export function brush(canvas: HTMLCanvasElement): Brush {
    const g = canvas.getContext('2d')
    if (!g) {
        throw new Error('Canvas not available')
    }
    g.imageSmoothingEnabled = false
    return g
}

export function paper(w: number, h: number): Brush {
    const sheet = document.createElement('canvas')
    sheet.width = w
    sheet.height = h
    return brush(sheet)
}

export function box(g: Brush, color: string, x: number, y: number, w = 1, h = 1): void {
    g.fillStyle = color
    g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h))
}

export function oval(g: Brush, color: string, x: number, y: number, w: number, h: number): void {
    g.fillStyle = color
    for (let j = -Math.floor(h); j <= h; j++) {
        const span = Math.round(w * Math.sqrt(1 - (j / h) ** 2))
        g.fillRect(Math.round(x) - span, Math.round(y) + j, span * 2 + 1, 1)
    }
}

export function glow(g: Brush, color: string, x: number, y: number, r: number): void {
    const light = g.createRadialGradient(x, y, 0, x, y, r)
    light.addColorStop(0, color)
    light.addColorStop(1, 'transparent')
    g.fillStyle = light
    g.fillRect(x - r, y - r, 2 * r, 2 * r)
}

export function stamp(g: Brush, pic: HTMLCanvasElement, x: number, y: number): void {
    g.drawImage(pic, Math.round(x - pic.width / 2), Math.round(y - pic.height / 2))
}

export function lightSprite(color: string, radius: number): HTMLCanvasElement {
    const g = paper(radius * 2, radius * 2)
    glow(g, color, radius, radius, radius)
    return g.canvas
}
