import { PALETTE } from './palette.ts'
/**
 * The one place that decides how a thing looks. It has a picture for a name of the list (`sprites.ts`), or it draws
 * the plain shape; whoever asks cannot tell. `public/art/index.json`, which `src/art/make.ts` writes, says which
 * names have a picture. `?plain=1` leaves them all out.
 */
import type { Paint, Pose } from './pen.ts'
import { drawShape } from './shapes.ts'
import type { AnimName, SpriteName, SpriteSpec } from './sprites.ts'
import { SPRITES } from './sprites.ts'

/** Not relative to the page, whose address may end without a slash. */
const ART = `${import.meta.env.BASE_URL}art/`

/**
 * Names with a picture: `hero` is the one it was made from, `hero/run` a strip of the frames of one animation,
 * `tiles/sill` a block of 4 by 4 tiles. An animation without frames of its own is drawn from `hero`, and moved by the
 * squash and tilt in `scene.ts`.
 */
const pictures = new Map<string, HTMLImageElement>()

const tinted = new Map<string, HTMLCanvasElement>()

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
    const names: unknown = answer.ok ? await answer.json() : []
    if (Array.isArray(names)) {
        await Promise.all(names.filter((name) => typeof name === 'string').map((name) => loadOne(name)))
    }
}

export function pictureOf(name: string): HTMLImageElement | undefined {
    return pictures.get(name)
}

const heights = new Map<string, number>()

/** How high a thing stands as it is drawn: a picture may be a little taller than was asked for. */
export function heightOf(name: SpriteName): number {
    const image = pictures.get(name)
    const known = heights.get(name)
    if (image === undefined || known !== undefined) {
        return known ?? SPRITES[name].tall
    }
    const canvas = flat(name, image, PALETTE.ink)
    const data = canvas.getContext('2d')?.getImageData(0, 0, canvas.width, canvas.height).data ?? []
    const top = Math.floor(data.findIndex((value, i) => i % 4 === 3 && value > 0) / 4 / canvas.width)
    const height = SPRITES[name].anchor[1] - top
    heights.set(name, height)
    return height
}

/** The picture in one flat color, for a flash or a cast. */
function flat(name: string, image: HTMLImageElement, color: string): HTMLCanvasElement {
    const key = `${name} ${color}`
    let canvas = tinted.get(key)
    if (canvas === undefined) {
        canvas = document.createElement('canvas')
        canvas.width = image.width
        canvas.height = image.height
        const paint = canvas.getContext('2d')
        if (paint !== null) {
            paint.drawImage(image, 0, 0)
            paint.globalCompositeOperation = 'source-in'
            paint.fillStyle = color
            paint.fillRect(0, 0, canvas.width, canvas.height)
        }
        tinted.set(key, canvas)
    }
    return canvas
}

/** Draw `name` doing `anim`. `frame` is only needed for an animation that has no speed of its own. */
export function drawLook<Name extends SpriteName>(
    paint: Paint,
    name: Name,
    anim: AnimName<Name>,
    s: number,
    pose: Pose,
    frame = 0,
): void {
    const spec: SpriteSpec = SPRITES[name]
    const { frames = 1, fps = 0 } = spec.anims[anim] ?? {}
    const now = (fps === 0 ? frame : Math.floor(s * fps)) % frames
    const own = pictures.get(`${name}/${anim}`)
    const image = own ?? pictures.get(name)
    if (image === undefined) {
        drawShape(paint, name, { anim, frame: now, s }, pose)
        return
    }
    const [w, h] = spec.size
    const from =
        pose.all === undefined ? image : flat(own === undefined ? name : `${name}/${anim}`, image, PALETTE[pose.all])
    paint.save()
    paint.translate(Math.round(pose.x), Math.round(pose.y))
    paint.scale((pose.face ?? 1) * (pose.wide ?? 1), pose.tall ?? 1)
    paint.rotate(pose.tilt ?? 0)
    paint.drawImage(from, own === undefined ? 0 : now * w, 0, w, h, -spec.anchor[0], -spec.anchor[1], w, h)
    paint.restore()
}
