import { c } from './ink.ts'

// Interpolate the stage colors once. Each palette ends in fourteen strips of sky.
function dye(from: number, to: number, ratio: number) {
    let color = 0
    for (let i = 0; i < 24; i += 8) {
        const a = (from >> i) & 255
        const b = (to >> i) & 255
        color |= Math.round(a + (b - a) * ratio) << i
    }
    return color
}
export function paper(a: number[], b: number[]) {
    return Array.from({ length: 65 }, (_, i) => {
        const tone = a.map((v, j) => dye(v, b[j] ?? v, i / 64))
        const bands = Array.from({ length: 14 }, (_step, k) => dye(tone[0] ?? 0, tone[1] ?? 0, k / 13))
        return [...tone, ...bands].map((v) => `#${v.toString(16).padStart(6, '0')}`)
    })
}

export function sky(horizon: number, t: number, palettes: string[][]) {
    const bass = Math.exp(-3.6 * (t % 2))
    const shade = 0.45 - 0.36 * Math.cos((Math.PI * t) / 8) + 0.19 * bass
    const swatch = palettes[Math.min(64, Math.floor(shade * 64))] ?? []
    for (let i = 0; i < 14; i++) {
        c.fillStyle = swatch[7 + i] ?? '#fff2bc'
        c.fillRect(0, (i * horizon) / 14, 1440, horizon / 14 + 1)
    }
    return swatch
}
