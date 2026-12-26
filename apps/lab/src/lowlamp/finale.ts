/** The camera pulled out: all of the ground, and in it the way you dug. At the end a light climbs it. */
import { canvasOf } from './art.ts'
import { Dark } from './dark.ts'
import { INK } from './palette.ts'
import { Flood } from './paths.ts'
import type { Game } from './sim.ts'
import { TILE, WHOLE_SKY_ROWS } from './view.ts'
import type { View } from './view.ts'
import { GREAT_LAMP, HEIGHT, OPEN, WIDTH, cell, kindAt, layerAt } from './world.ts'

/** The dark over the whole is made this fine: pixels to a tile. */
const DARK_PX = 4
const ROWS = HEIGHT + WHOLE_SKY_ROWS
/** Seconds: the lamp catches, then the light runs, then the camera is all the way out. */
const CATCH_S = 2.2
const PULL_S = 9
const TILES_PER_S = 26
const ROOM_TILES = 20
/** The whole picture stands alone for a moment before any words come. */
const STILL_S = 4

const ease = (t: number): number => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t))

export class Finale {
    /** 'map' is a look from the camp, 'end' is the end. */
    readonly why: 'map' | 'end'
    readonly #game: Game
    readonly #ctx: CanvasRenderingContext2D
    readonly #whole: HTMLCanvasElement
    /** The whole again, made small once so that its last size is as sharp as can be. */
    #small: HTMLCanvasElement | null = null
    readonly #dark = new Dark(WIDTH * DARK_PX, ROWS * DARK_PX)
    readonly #light = new Float32Array(WIDTH * ROWS)
    readonly #flood = new Flood()
    readonly #from: { x: number; y: number; tilePx: number }
    #far = 0
    #age = 0
    #darkAge = 9
    #still = false
    /** Columns where the light comes out of the ground. */
    readonly #mouths: { x: number; time: number }[] = []

    constructor(view: View, game: Game, why: 'map' | 'end') {
        this.#game = game
        this.why = why
        this.#whole = view.whole(game)
        const { corner, scale, canvas } = view
        this.#from = { x: corner.x, y: corner.y, tilePx: TILE * scale }
        // From here on the canvas holds the screen's own pixels.
        canvas.width = view.width * scale
        canvas.height = view.height * scale
        const ctx = canvas.getContext('2d', { alpha: false })
        if (ctx === null) {
            throw new Error('this browser gives no 2D canvas')
        }
        this.#ctx = ctx
        this.#flood.run([cell(GREAT_LAMP.x, GREAT_LAMP.y)], (x, y, dx, dy) =>
            kindAt(game.world, x + dx, y + dy) === OPEN ? (y + dy === 0 && y === 0 ? 40 : 1) : Infinity,
        )
        for (const time of this.#flood.time) {
            if (Number.isFinite(time)) {
                this.#far = Math.max(this.#far, time)
            }
        }
        for (let x = 0; x < WIDTH; x++) {
            const time = this.#flood.timeTo(x, 1)
            if (Number.isFinite(time)) {
                this.#mouths.push({ x, time })
            }
        }
    }

    /** True once the last picture stands still. */
    get rests(): boolean {
        return this.#age > (this.why === 'map' ? 1.2 : CATCH_S + PULL_S + STILL_S)
    }

    /** The light takes about ten seconds to the surface, however long the way was. */
    get #pace(): number {
        const first = Math.min(...this.#mouths.map((mouth) => mouth.time), this.#far)
        return Math.max(TILES_PER_S, first / 9)
    }

    /** How far the light has come. It has filled the room before the camera moves. */
    get #wave(): number {
        return ROOM_TILES + Math.max(0, this.#age - CATCH_S) * this.#pace
    }

    /** Whole screen pixels to a tile in the last picture, and its corner on the screen. */
    #fit(): { tilePx: number; x: number; y: number } {
        const { width, height } = this.#ctx.canvas
        // A little sky is enough, and the last row of rock may fall off the page.
        const tilePx = Math.max(2, Math.min(Math.floor(height / (HEIGHT + 3)), Math.floor(width / WIDTH)))
        return {
            tilePx,
            x: Math.round((width - WIDTH * tilePx) / 2),
            y: Math.max(Math.round((height - ROWS * tilePx) / 2), 0) + Math.min(0, height - (ROWS - 1) * tilePx),
        }
    }

    /** Where a row of the ground is on the page, in CSS pixels, once the camera is out. */
    rowOnPage(row: number): { x: number; y: number } {
        const fit = this.#fit()
        const ratio = this.#ctx.canvas.width / this.#ctx.canvas.clientWidth
        return { x: fit.x / ratio, y: (fit.y + (row + WHOLE_SKY_ROWS) * fit.tilePx) / ratio }
    }

    draw(dt: number): void {
        this.#age += dt
        const ctx = this.#ctx
        const { width, height } = ctx.canvas
        const end = this.why === 'end'
        const fit = this.#fit()
        const out = end ? ease((this.#age - CATCH_S) / PULL_S) : ease(this.#age / 1.1)
        // Even steps of zoom look even to the eye when they multiply.
        const tilePx = this.#from.tilePx * (fit.tilePx / this.#from.tilePx) ** out
        const share =
            fit.tilePx === this.#from.tilePx ? out : (this.#from.tilePx - tilePx) / (this.#from.tilePx - fit.tilePx)
        const startX = -this.#from.x * (this.#from.tilePx / TILE)
        const startY = -(this.#from.y + WHOLE_SKY_ROWS * TILE) * (this.#from.tilePx / TILE)
        const x = Math.round(startX + (fit.x - startX) * share)
        const y = Math.round(startY + (fit.y - startY) * share)
        const w = Math.round(WIDTH * tilePx)
        const h = Math.round(ROWS * tilePx)
        ctx.fillStyle = INK.k
        ctx.fillRect(0, 0, width, height)
        if (out >= 1) {
            this.#small ??= shrink(this.#whole, WIDTH * fit.tilePx, ROWS * fit.tilePx)
            ctx.drawImage(this.#small, x, y)
        } else {
            ctx.imageSmoothingEnabled = false
            ctx.drawImage(this.#whole, x, y, w, h)
        }
        this.#darkAge += 1
        if (this.#darkAge >= 2 && !this.#still) {
            this.#darkAge = 0
            // Side tunnels fill a little after the shaft.
            this.#still = this.rests && (!end || this.#wave > this.#far + 12)
            this.#shine(end ? this.#wave : 0)
            const none = { x: 0, y: 0, reachPx: 1, power: 0 }
            this.#dark.draw(null, this.#light, this.#light, 0, 0, DARK_PX, none)
        }
        ctx.imageSmoothingEnabled = false
        ctx.drawImage(this.#dark.canvas, x, y, w, h)
        if (end) {
            this.#beams(ctx, x, y, tilePx)
        }
    }

    #shine(wave: number): void {
        const light = this.#light
        const { world, layersMet } = this.#game
        const sky = WHOLE_SKY_ROWS * WIDTH
        light.fill(0)
        light.fill(this.why === 'map' ? 0.875 : 0.72, 0, sky + WIDTH)
        for (let y = 1; y < HEIGHT; y++) {
            for (let x = 0; x < WIDTH; x++) {
                const i = cell(x, y)
                const open = (world.kind[i] ?? 1) === OPEN
                const known = (world.seen[i] ?? 0) === 1
                // The map keeps quiet about the layers below the last one reached.
                const met = this.why === 'end' || layerAt(world, x, y) < layersMet
                const dim = open && known ? 0.74 : known ? 0.4 : met ? 0.1 : 0
                light[sky + i] = this.why === 'end' ? Math.max(dim * 0.5, this.#risen(x, y, wave)) : dim
            }
        }
    }

    /** What the climbing light gives a tile: all of itself in the open, most of it to the rock beside. */
    #risen(x: number, y: number, wave: number): number {
        const { time } = this.#flood
        const own = time[cell(x, y)] ?? Infinity
        let first = own
        for (let n = 0; n < 9; n++) {
            const nx = x + (n % 3) - 1
            const ny = y + Math.floor(n / 3) - 1
            if (nx >= 0 && nx < WIDTH && ny < HEIGHT) {
                first = Math.min(first, time[cell(nx, ny)] ?? Infinity)
            }
        }
        return first < wave ? (own < wave ? 1 : 0.8) * Math.min(1, 0.4 + (wave - first) * 0.1) : 0
    }

    /** Where the light finds the open air it goes on up. */
    #beams(ctx: CanvasRenderingContext2D, x: number, y: number, tilePx: number): void {
        const wave = this.#wave
        const top = y + (WHOLE_SKY_ROWS + 1) * tilePx
        for (const mouth of this.#mouths) {
            const since = (wave - mouth.time) / this.#pace
            if (since <= 0) {
                continue
            }
            const tall = Math.min(1, since / 1.4) * (top + 4)
            for (const [wide, alpha] of [
                [2.2, 0.1],
                [1.2, 0.2],
                [0.5, 0.4],
            ] as const) {
                ctx.globalAlpha = alpha * Math.min(1, 3 / this.#mouths.length + 0.25)
                ctx.fillStyle = wide > 1 ? INK.o : INK.w
                const w = Math.max(1, Math.round(wide * tilePx))
                ctx.fillRect(
                    Math.round(x + (mouth.x + 0.5) * tilePx - w / 2),
                    Math.round(top - tall),
                    w,
                    Math.round(tall),
                )
            }
        }
        ctx.globalAlpha = 1
    }
}

/** Halves until it is close, so that every pixel of the picture has its say in the small one. */
function shrink(picture: HTMLCanvasElement, w: number, h: number): HTMLCanvasElement {
    let from = picture
    while (from.width / 2 >= w) {
        const [half, pen] = canvasOf(from.width / 2, from.height / 2)
        pen.imageSmoothingEnabled = true
        pen.drawImage(from, 0, 0, half.width, half.height)
        from = half
    }
    const [last, pen] = canvasOf(w, h)
    pen.imageSmoothingEnabled = from.width > w
    pen.drawImage(from, 0, 0, w, h)
    return last
}
