/**
 * Getting a picture on the screen, whatever the device: which backend to ask for, how to notice that nothing is drawn,
 * and what to say when nothing can be. A game that only half starts is worse than one that says it cannot.
 */
import { createGfx } from '@cutaway/gfx'
import type { Gfx } from '@cutaway/gfx'
import { el } from '@cutaway/shell'

/** Frames at which the picture is looked at. All three have to be blank before anything is done about it. */
const LOOKS = [4, 20, 60] as const
const WIDE = 16
const TALL = 24
/** Out of 255. Any real frame of either game is far above this; an empty canvas is one flat color. */
const FLAT = 6

/**
 * WebGPU is asked for except where a game has not yet been seen to draw with it: on iPhones and iPads.
 * `?webgpu=1` asks for it there too, and `?gl=1` never does.
 */
export function openGfx(canvas: HTMLCanvasElement, query: URLSearchParams): Promise<Gfx> {
    const apple = /iPhone|iPad|iPod/u.test(navigator.userAgent)
    const forceWebGL = query.get('gl') === '1' || (apple && query.get('webgpu') !== '1')
    return createGfx({ canvas, forceWebGL, offscreen: query.get('offscreen') === '1' })
}

export function sayItFailed(surface: HTMLElement, error: unknown): void {
    const box = el('div', 'no-picture')
    box.append(
        el('h1', '', 'No picture on this device'),
        el('p', '', 'The game started, but this browser could not draw it. Another browser or device may do better.'),
    )
    const again = el('button', '', 'Try again')
    again.type = 'button'
    again.addEventListener('click', () => {
        location.reload()
    })
    const why = error instanceof Error ? `${error.name}: ${error.message}` : String(error)
    box.append(again, el('small', '', why))
    surface.replaceChildren(box)
}

/** Watches the first second of drawing. A fault on WebGPU starts the page again on WebGL 2; there, it is said. */
export class Watch {
    private frames = 0
    private blanks = 0
    private over = false
    private readonly gfx: Gfx
    private readonly surface: HTMLElement
    private readonly small = document.createElement('canvas')
    private readonly eye: CanvasRenderingContext2D | null

    constructor(gfx: Gfx, surface: HTMLElement) {
        this.gfx = gfx
        this.surface = surface
        this.small.width = WIDE
        this.small.height = TALL
        this.eye = this.small.getContext('2d', { willReadFrequently: true })
        void this.lost()
        gfx.canvas.addEventListener('webglcontextlost', () => {
            this.failed(new Error('the graphics context was lost'))
        })
        // What the GPU refuses, it says later and to nobody: a pipeline that is wrong simply draws nothing.
        const said = gfx.renderer.onError.bind(gfx.renderer)
        gfx.renderer.onError = (info) => {
            said(info)
            if (this.frames < LOOKS[2]) {
                // The types promise a string; r187 hands over an object.
                const told: unknown = info
                const isObject = typeof told === 'object' && told !== null && 'message' in told
                this.failed(new Error(String(isObject ? told.message : told)))
            }
        }
    }

    /** Draw one frame. False when the page is over: the caller asks for no further frame. */
    draw(frame: () => void): boolean {
        if (this.over) {
            return false
        }
        try {
            frame()
            this.look()
        } catch (error) {
            this.failed(error)
        }
        return !this.over
    }

    private async lost(): Promise<void> {
        this.failed(new Error(await this.gfx.lost))
    }

    private look(): void {
        this.frames += 1
        if (this.eye === null || this.gfx.offscreen || !LOOKS.some((at) => at === this.frames)) {
            return
        }
        this.eye.drawImage(this.gfx.canvas, 0, 0, WIDE, TALL)
        const { data } = this.eye.getImageData(0, 0, WIDE, TALL)
        let [low, high] = [255, 0]
        for (const [i, value] of data.entries()) {
            if (i % 4 === 0) {
                low = Math.min(low, value)
                high = Math.max(high, value)
            }
        }
        this.blanks += high - low < FLAT ? 1 : 0
        if (this.blanks === LOOKS.length) {
            this.failed(new Error(`nothing was drawn (${this.gfx.backend})`))
        }
    }

    private failed(error: unknown): void {
        if (this.over) {
            return
        }
        this.over = true
        console.error(error)
        if (this.gfx.backend === 'webgpu') {
            const again = new URLSearchParams(location.search)
            again.delete('webgpu')
            again.set('gl', '1')
            location.replace(`${location.pathname}?${again.toString()}`)
            return
        }
        sayItFailed(this.surface, error)
    }
}
