/** Darkness with holes in it, drawn in art pixels, so the light falls off in rings as the art would. */
import type { Paint } from './art.ts'
import { make } from './dom.ts'

export interface Light {
    readonly x: number
    readonly y: number
    readonly radius: number
}

const RINGS = [1, 0.82, 0.64, 0.46, 0.3] as const
const veils = new WeakMap<HTMLCanvasElement, HTMLCanvasElement>()

/** `dark` is how black it is out of the light, from 0 to 1. */
export function darken(paint: Paint, dark: number, lights: readonly Light[]): void {
    const { width, height } = paint.canvas
    const veil = veils.get(paint.canvas) ?? make('canvas')
    veils.set(paint.canvas, veil)
    if (veil.width !== width || veil.height !== height) {
        veil.width = width
        veil.height = height
    }
    const on = veil.getContext('2d')
    if (on === null) {
        return
    }
    on.globalCompositeOperation = 'copy'
    on.fillStyle = `rgb(4 3 12 / ${dark})`
    on.fillRect(0, 0, width, height)
    on.globalCompositeOperation = 'destination-out'
    on.fillStyle = 'rgb(0 0 0 / 0.34)'
    for (const { x, y, radius } of lights) {
        for (const ring of RINGS) {
            on.beginPath()
            on.arc(x, y, radius * ring, 0, Math.PI * 2)
            on.fill()
        }
    }
    paint.drawImage(veil, 0, 0)
}
