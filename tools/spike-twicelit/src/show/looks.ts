/**
 * Decides how each thing looks: the picture for its name if there is one in `public/art/`, its plain shape if not.
 * Nothing else in the game knows which of the two it was.
 *
 * `public/art/index.json` lists the pictures there are, so that a name without one costs no failed request, and where
 * the hero's flame stands in each frame. An animation is one strip, its frames side by side: `hero/run.png`. A name
 * alone, `hero.png`, is the one picture its animations were made from, and stands in for any that is missing.
 */
import { PALETTE, rgbOf } from './palette.ts'
import type { Color } from './palette.ts'
import type { Paint, Pose } from './pen.ts'
import { drawShape } from './shapes.ts'
import { SPRITES } from './sprites.ts'
import type { AnimName, SpriteName, SpriteSpec } from './sprites.ts'

const ART = `${import.meta.env.BASE_URL}art/`

type Point = readonly [x: number, y: number]

const pictures = new Map<string, HTMLImageElement>()

const tinted = new Map<string, HTMLCanvasElement>()

let wicks: Readonly<Record<string, readonly Point[]>> = {}

async function loadOne(name: string): Promise<void> {
    const image = new Image()
    image.src = `${ART}${name}.png`
    try {
        await image.decode()
        pictures.set(name, image)
    } catch {
        // Its plain shape is still there.
        console.warn(`No picture for ${name}`)
    }
}

export async function loadPictures(plain: boolean): Promise<void> {
    if (plain) {
        return
    }
    const answer = await fetch(`${ART}index.json`)
    if (answer.ok) {
        // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- written by `src/art/make.ts` and nothing else
        const index = (await answer.json()) as { names: readonly string[]; wicks: typeof wicks }
        ;({ wicks } = index)
        await Promise.all(index.names.map((name) => loadOne(name)))
    }
}

export function pictureOf(name: string): HTMLImageElement | undefined {
    return pictures.get(name)
}

/** The frame an animation is at, `s` seconds into it, or the frame the game picked. */
function frameOf(name: SpriteName, anim: string, s: number, frame: number): number {
    const { anims }: SpriteSpec = SPRITES[name]
    const { frames = 1, fps = 0, once } = anims[anim] ?? {}
    if (fps === 0) {
        return Math.min(frames - 1, frame)
    }
    const now = Math.floor(s * fps)
    return once === true ? Math.min(frames - 1, now) : now % frames
}

/** Where the hero's flame stands, from his place on the ground, with him looking to the right. */
export function wickOf(anim: AnimName<'hero'>, s: number, frame = 0): Point {
    const own = wicks[`hero/${anim}`]
    const at = own === undefined ? wicks['hero']?.[0] : own[frameOf('hero', anim, s, frame)]
    const { anchor, tall } = SPRITES.hero
    return at === undefined || pictures.size === 0 ? [0, -tall] : [at[0] - anchor[0], at[1] - anchor[1]]
}

/** All of the picture in one color, for a flash. */
function flat(paint: Paint, color: Color): void {
    paint.globalCompositeOperation = 'source-in'
    paint.fillStyle = PALETTE[color]
    paint.fillRect(0, 0, paint.canvas.width, paint.canvas.height)
}

/** Cast in one stuff: what was light and dark in the picture is that in the color, so that its shape can be read. */
function castIn(paint: Paint, color: Color): void {
    const { width, height } = paint.canvas
    const image = paint.getImageData(0, 0, width, height)
    const { data } = image
    const rgb = rgbOf(PALETTE[color])
    for (let at = 0; at < data.length; at += 4) {
        const light = Math.max(data[at] ?? 0, data[at + 1] ?? 0, data[at + 2] ?? 0)
        const step = light < 20 ? 0.42 : light < 48 ? 0.6 : light < 120 ? 0.8 : 1
        for (const [i, value] of rgb.entries()) {
            data[at + i] = value * step
        }
    }
    paint.putImageData(image, 0, 0)
}

function inColor(name: string, image: HTMLImageElement, color: Color): HTMLCanvasElement {
    const key = `${name} ${color}`
    let canvas = tinted.get(key)
    if (canvas === undefined) {
        canvas = document.createElement('canvas')
        canvas.width = image.width
        canvas.height = image.height
        const paint = canvas.getContext('2d')
        if (paint !== null) {
            paint.drawImage(image, 0, 0)
            if (color === 'wax' || color === 'stone') {
                castIn(paint, color)
            } else {
                flat(paint, color)
            }
        }
        tinted.set(key, canvas)
    }
    return canvas
}

/**
 * Draw `name` doing `anim`, `s` seconds into it. `frame` is only needed for an animation that has no speed of its own.
 * The pose's tilt is for a thing without frames of its own, as these lean by themselves.
 */
export function drawLook<Name extends SpriteName>(
    paint: Paint,
    name: Name,
    anim: AnimName<Name>,
    s: number,
    pose: Pose,
    frame = 0,
): void {
    const spec: SpriteSpec = SPRITES[name]
    const now = frameOf(name, anim, s, frame)
    const own = pictures.get(`${name}/${anim}`)
    const image = own ?? pictures.get(name)
    if (image === undefined) {
        drawShape(paint, name, { anim, frame: now, s }, pose)
        return
    }
    const [w, h] = spec.size
    const from = pose.all === undefined ? image : inColor(own === undefined ? name : `${name}/${anim}`, image, pose.all)
    paint.save()
    paint.translate(Math.round(pose.x), Math.round(pose.y))
    paint.scale((pose.face ?? 1) * (pose.wide ?? 1), pose.tall ?? 1)
    if (own === undefined) {
        paint.rotate(pose.tilt ?? 0)
    }
    const x = own === undefined ? 0 : now * w
    const [left, top] = [-spec.anchor[0], -spec.anchor[1]]
    if ((name === 'hero' || name === 'douser') && pose.all === undefined) {
        // Both are as dark as the walls. A thin rim keeps them apart from those, wherever they stand.
        const rim = inColor(own === undefined ? name : `${name}/${anim}`, image, name === 'hero' ? 'bone' : 'stone')
        paint.globalAlpha = 0.75
        paint.drawImage(rim, x, 0, w, h, left - 1, top, w, h)
        paint.drawImage(rim, x, 0, w, h, left + 1, top, w, h)
        paint.globalAlpha = 1
    }
    paint.drawImage(from, x, 0, w, h, left, top, w, h)
    paint.restore()
}
