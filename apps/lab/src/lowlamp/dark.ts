/** The dark: one picture laid over the scene, in eight steps with a dither between them, so that it stays pixel art. */
import { canvasOf } from './art.ts'
import { WIDTH } from './world.ts'

/** What the dark puts over a pixel at each step of light: red, green, blue, alpha. */
const STEPS_OF_LIGHT = [
    [7, 6, 14, 255],
    [9, 8, 18, 226],
    [12, 9, 24, 190],
    [17, 11, 30, 146],
    [24, 13, 32, 102],
    [38, 18, 28, 56],
    [70, 30, 20, 20],
    [255, 190, 90, 0],
    [255, 150, 60, 20],
] as const

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((n) => (n + 0.5) / 16 - 0.5)

const COLORS = new Uint32Array(STEPS_OF_LIGHT.map(([r, g, b, a]) => ((a << 24) | (b << 16) | (g << 8) | r) >>> 0))

export interface Lamp {
    /** In pixels of the picture. */
    x: number
    y: number
    reachPx: number
    power: number
}

export class Dark {
    readonly canvas: HTMLCanvasElement
    #ctx: CanvasRenderingContext2D
    #image: ImageData
    #pixels: Uint32Array
    #lampRow = new Float32Array(WIDTH + 2)
    #otherRow = new Float32Array(WIDTH + 2)

    constructor(w: number, h: number) {
        ;[this.canvas, this.#ctx] = canvasOf(w, h)
        this.#image = this.#ctx.createImageData(w, h)
        this.#pixels = new Uint32Array(this.#image.data.buffer)
    }

    /**
     * Lays the dark over `ctx`, or only makes it, in `canvas`. `lit` and `other` hold a light from 0 to 1 for each
     * tile: the first belongs to the lamp and is also cut to a circle around it, the second to all else that shines.
     */
    draw(
        ctx: CanvasRenderingContext2D | null,
        lit: Float32Array,
        other: Float32Array,
        camX: number,
        camY: number,
        tilePx: number,
        lamp: Lamp,
    ): void {
        const { width, height } = this.#image
        const pixels = this.#pixels
        const lampRow = this.#lampRow
        const otherRow = this.#otherRow
        const rows = lit.length / WIDTH
        const last = COLORS.length - 1
        const inverse = 1 / lamp.reachPx
        for (let py = 0; py < height; py++) {
            const ty = (camY + py + 0.5) / tilePx - 0.5
            const row = Math.floor(ty)
            const fy = ty - row
            // Above the ground it is evening, and the sky has its own light.
            const r0 = Math.max(0, Math.min(rows - 1, row)) * WIDTH
            const r1 = Math.max(0, Math.min(rows - 1, row + 1)) * WIDTH
            for (let x = 0; x < WIDTH; x++) {
                lampRow[x] = (lit[r0 + x] ?? 0) * (1 - fy) + (lit[r1 + x] ?? 0) * fy
                otherRow[x] = (other[r0 + x] ?? 0) * (1 - fy) + (other[r1 + x] ?? 0) * fy
            }
            const dy = py - lamp.y
            const bayerRow = (py & 3) * 4
            for (let px = 0; px < width; px++) {
                const tx = (camX + px + 0.5) / tilePx - 0.5
                const column = Math.max(0, Math.min(WIDTH - 2, Math.floor(tx)))
                const fx = Math.max(0, Math.min(1, tx - column))
                const dx = px - lamp.x
                const round = 1.5 - Math.hypot(dx, dy) * inverse * 1.42
                const near = ((lampRow[column] ?? 0) * (1 - fx) + (lampRow[column + 1] ?? 0) * fx) * 1.9
                const lampLight = (near < round ? near : round) * lamp.power
                const rest = (otherRow[column] ?? 0) * (1 - fx) + (otherRow[column + 1] ?? 0) * fx
                const light = lampLight > rest ? lampLight : rest
                const step = Math.round(light * last + (BAYER[bayerRow + (px & 3)] ?? 0))
                pixels[py * width + px] = COLORS[step < 0 ? 0 : step > last ? last : step] ?? 0
            }
        }
        this.#ctx.putImageData(this.#image, 0, 0)
        ctx?.drawImage(this.canvas, 0, 0)
    }
}
