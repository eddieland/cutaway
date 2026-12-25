/** The pictures: strips of frames side by side, and where each stands. `data/art.json` lists them. */
import list from '../data/art.json' with { type: 'json' }

export interface Strip {
    readonly w: number
    readonly h: number
    readonly n: number
    readonly fps: number
    readonly loop: boolean
    /** The pixel of a frame that stands on the ground. */
    readonly pivot: readonly number[]
    /** The tries in `data/ledger.json` that it came from. */
    readonly ids: readonly string[]
}

export type Paint = CanvasRenderingContext2D

const STRIPS: Readonly<Record<string, Strip>> = list
const loaded = new Map<string, HTMLImageElement>()

export function has(name: string): boolean {
    return name in STRIPS
}

export function named(start: string): string[] {
    return Object.keys(STRIPS).filter((name) => name.startsWith(start))
}

export function stripOf(name: string): Strip {
    const strip = STRIPS[name]
    if (strip === undefined) {
        throw new Error(`No picture called ${name}.`)
    }
    return strip
}

export function urlOf(name: string): string {
    return `${import.meta.env.BASE_URL}art/${name}.png`
}

/** The picture, or null while it is on its way. */
export function imageOf(name: string): HTMLImageElement | null {
    let image = loaded.get(name)
    if (image === undefined) {
        image = new Image()
        image.src = urlOf(name)
        loaded.set(name, image)
    }
    return image.complete && image.naturalWidth > 0 ? image : null
}

/** Which frame shows after `seconds`. A clip that does not go round stays on its last frame. */
export function frameAt(name: string, seconds: number, rate = 1): number {
    const { n, fps, loop } = stripOf(name)
    const at = Math.max(0, Math.floor(seconds * fps * rate))
    return loop ? at % n : Math.min(n - 1, at)
}

export interface Put {
    readonly flip?: boolean
    readonly alpha?: number
    readonly scale?: number
}

/** One frame with its pivot at x, y. */
export function put(paint: Paint, name: string, frame: number, x: number, y: number, how: Put = {}): void {
    const image = imageOf(name)
    if (image === null) {
        return
    }
    const { w, h, pivot } = stripOf(name)
    const [px = 0, py = 0] = pivot
    const { flip = false, alpha = 1, scale = 1 } = how
    paint.save()
    paint.globalAlpha *= alpha
    paint.translate(Math.round(x), Math.round(y))
    paint.scale(flip ? -scale : scale, scale)
    paint.drawImage(image, frame * w, 0, w, h, -px, -py, w, h)
    paint.restore()
}
