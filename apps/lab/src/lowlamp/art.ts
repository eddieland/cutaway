/** Makes the pictures of ./sprites.ts: from a PNG where there is one, and drawn in code where there is not. */
import { DRAWINGS } from './drawings.ts'
import { SPRITES } from './sprites.ts'
import type { SpriteName } from './sprites.ts'

// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the keys of a constant are what they are
const names = Object.keys(SPRITES) as SpriteName[]

export type Art = Readonly<Record<SpriteName, HTMLCanvasElement>>

export function canvasOf(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    const ctx = canvas.getContext('2d')
    if (ctx === null) {
        throw new Error('this browser gives no 2D canvas')
    }
    ctx.imageSmoothingEnabled = false
    return [canvas, ctx]
}

const FILES = import.meta.glob<string>('./sprites/*.png', { query: '?url', import: 'default', eager: true })

async function fromFile(ctx: CanvasRenderingContext2D, url: string): Promise<void> {
    const image = new Image()
    image.src = url
    await image.decode()
    ctx.drawImage(image, 0, 0)
}

export async function loadArt(): Promise<Art> {
    const strips = await Promise.all(
        names.map(async (name) => {
            const { w, h, frames } = SPRITES[name]
            const [canvas, ctx] = canvasOf(w * frames, h)
            const url = FILES[`./sprites/${name}.png`]
            if (url === undefined) {
                for (let frame = 0; frame < frames; frame++) {
                    ctx.save()
                    ctx.translate(w * frame, 0)
                    DRAWINGS[name](ctx, frame)
                    ctx.restore()
                }
            } else {
                await fromFile(ctx, url)
            }
            return [name, canvas] as const
        }),
    )
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- made from every name there is
    return Object.fromEntries(strips) as Art
}

export function drawSprite(
    ctx: CanvasRenderingContext2D,
    art: Art,
    name: SpriteName,
    frame: number,
    x: number,
    y: number,
    flip = false,
): void {
    const { w, h, frames } = SPRITES[name]
    const from = (Math.floor(frame) % frames) * w
    if (flip) {
        ctx.save()
        ctx.translate(x + w, y)
        ctx.scale(-1, 1)
        ctx.drawImage(art[name], from, 0, w, h, 0, 0, w, h)
        ctx.restore()
    } else {
        ctx.drawImage(art[name], from, 0, w, h, x, y, w, h)
    }
}
