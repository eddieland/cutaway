import { createRng } from '@cutaway/core'

// The far headlands never move relative to the camera. Paint the panorama only at resize.
export function sky(canvas: HTMLCanvasElement, width: number, height: number, dpr: number): void {
    const pen = canvas.getContext('2d')
    if (!pen) {
        return
    }
    const rng = createRng(646)
    const h = height * 0.205
    const w = width
    canvas.width = Math.ceil(w * dpr)
    canvas.height = Math.ceil(h * dpr)
    pen.scale(dpr, dpr)
    const sunX = w * 0.276
    const sunY = h * 0.746
    const radius = Math.min(w * 0.065, h * 0.177)
    const skyColor = pen.createLinearGradient(0, 0, 0, h)
    skyColor.addColorStop(0, '#658ebc')
    skyColor.addColorStop(0.5, '#f6af9a')
    skyColor.addColorStop(0.84, '#ffd482')
    skyColor.addColorStop(1, '#ffe899')
    pen.fillStyle = skyColor
    pen.fillRect(0, 0, w, h + 1)
    const glow = pen.createRadialGradient(sunX, sunY, 0, sunX, sunY, Math.min(h * 1.87, w * 0.54))
    glow.addColorStop(0, '#ffffbe')
    glow.addColorStop(0.22, '#ffdb83d9')
    glow.addColorStop(1, '#ffb77a00')
    pen.fillStyle = glow
    pen.fillRect(0, 0, w, h + 1)
    const oval = (x: number, y: number, rx: number, ry: number, color: string) => {
        pen.fillStyle = color
        pen.beginPath()
        pen.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2)
        pen.fill()
    }
    for (let i = 0; i < (w > 680 ? 13 : 6); i++) {
        const x = rng.next() * w
        const y = rng.range(0.21, 0.89) * h
        const r = rng.range(0.09, 0.31) * h
        if (Math.abs(x - sunX) < r * 2) {
            continue
        }
        const gradient = pen.createLinearGradient(0, y - r, 0, y + 0.15 * r)
        gradient.addColorStop(0, '#fff0b4')
        gradient.addColorStop(0.35, '#ffc298')
        gradient.addColorStop(1, '#dc77948c')
        pen.globalAlpha = 0.64
        pen.fillStyle = gradient
        pen.beginPath()
        pen.moveTo(x - 2.5 * r, y)
        for (let j = 0; j < 9; j++) {
            const offset = (j - 4) / 4
            const cy = y - r * (1 - Math.abs(offset)) * rng.range(0.1, 0.92)
            const cx = x + offset * 1.95 * r
            pen.quadraticCurveTo(cx, cy, cx + 0.27 * r, y + (cy - y) * 0.65)
        }
        pen.lineTo(x + 2.9 * r, y)
        pen.fill()
        oval(x + r * 0.32, y + r * 0.11, r * 2, 0.011 * h, '#ffe4a8')
        pen.globalAlpha = 1
    }
    pen.shadowColor = '#fffee4'
    pen.shadowBlur = radius * 0.6
    oval(sunX, sunY, radius, radius, '#ffffdf')
    pen.shadowBlur = 0
    for (let j = 0; j < 14; j++) {
        oval(rng.range(0, w), rng.range(0.72, 0.98) * h, rng.range(10, 100), rng.range(0.4, 1.7), '#fff7cb8c')
    }

    const cape = (x: number, y: number, size: number, paint: string) => {
        pen.beginPath()
        pen.moveTo(x - size, h + 1)
        for (let j = -38; j <= 38; j++) {
            const u = j / 38
            const slope = 1 - u * u
            const dy = 1 + 0.13 * Math.sin(11 * u) + 0.12 * Math.sin(19 * u) + rng.range(-0.07, 0.07)
            pen.lineTo(x + u * size, h - (h - y) * Math.max(0, slope * dy))
        }
        pen.lineTo(x + size, h + 1)
        pen.fillStyle = paint
        pen.fill()
    }
    cape(0.04 * w, h * 0.86, 0.157 * w, '#cd8891')
    cape(0.69 * w, h * 0.92, 0.14 * w, '#d39293')
    cape(0.98 * w, h * 0.76, 0.256 * w, '#ac7d90')
    cape(0, h * 0.83, 0.114 * w, '#805e7b')
    cape(0.146 * w, h * 0.969, 0.02 * w, '#a47081')
    const point = w * 0.828
    const scale = Math.min(w / 625, h / 185)
    pen.save()
    pen.translate(point, h * 0.887)
    pen.scale(scale, scale)
    const paintShape = (d: string) => {
        // oxlint-disable-next-line unicorn/no-array-fill-with-reference-type -- Canvas fills a Path2D.
        pen.fill(new Path2D(d))
    }
    pen.fillStyle = '#fff2cc'
    paintShape('M-8 0L-4 -41H4L8 0Z')
    pen.fillStyle = '#fc6847'
    paintShape('M-6 -21L-5 -31H5L6 -21ZM-7 -4L-6 -13H6L7 -4Z')
    pen.fillStyle = '#684660'
    paintShape('M1 0L1 -42H4L8 0ZM-7 -51L0 -58L7 -51Z')
    pen.fillRect(-7, -42, 14, 3)
    pen.fillRect(-5, -51, 10, 9)
    pen.fillStyle = '#fff29a'
    pen.fillRect(-4, -49, 7, 6)
    pen.fillStyle = '#7a526b'
    pen.fillRect(-0.55, -63, 1.1, 8)
    for (let i = 0; i < 14; i++) {
        const x = rng.range(12, 76)
        const s = rng.range(0.32, 0.9)
        pen.save()
        pen.translate(x, 10)
        pen.scale(s, s)
        paintShape('M-6 0Q-2 -12 0 -29Q3 -8 7 0Z')
        pen.restore()
    }
    pen.restore()
    cape(w * 0.91, h * 0.82, 0.167 * w, '#745675')
    cape(0.7 * w, h * 0.97, 0.022 * w, '#855970')
    cape(0.742 * w, h * 0.956, 0.015 * w, '#745675')
    pen.fillStyle = '#ffeba9'
    pen.fillRect(0, h - 1, w, 2)
}
