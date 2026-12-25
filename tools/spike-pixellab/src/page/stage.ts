/** A canvas of whole, square art pixels that only runs while it can be seen. */
import type { Paint } from './art.ts'
import { make } from './dom.ts'

export interface View {
    readonly paint: Paint
    /** In art pixels. */
    readonly w: number
    readonly h: number
    /** Seconds that it has been running, and since the last picture. */
    readonly t: number
    readonly dt: number
}

export interface StageSpec {
    /** Art pixels high. */
    readonly height: number
    /**
     * CSS pixels to one art pixel, on a phone and on a wide page. It is rounded so that every art pixel has the same
     * size on the screen.
     */
    readonly zoom: readonly [number, number]
    readonly label: string
    /** Art pixels wide. Left out: as wide as there is room for. */
    readonly width?: number
    readonly draw: (view: View) => void
}

export interface Stage {
    readonly canvas: HTMLCanvasElement
    /** Where in the art a pointer is. */
    readonly at: (event: PointerEvent) => readonly [number, number]
}

const LONGEST_STEP = 0.1
const WIDE = 760

export function stage(host: HTMLElement, spec: StageSpec): Stage {
    const canvas = make('canvas', 'stage')
    canvas.setAttribute('role', 'img')
    canvas.setAttribute('aria-label', spec.label)
    host.append(canvas)
    const paint = canvas.getContext('2d')
    if (paint === null) {
        throw new Error('This browser has no 2D canvas.')
    }
    let t = 0
    let before = 0
    let running = 0

    const fit = (): void => {
        const dpr = window.devicePixelRatio || 1
        const room = host.clientWidth * dpr
        const wanted = Math.max(1, Math.round(spec.zoom[window.innerWidth < WIDE ? 0 : 1] * dpr))
        const by = spec.width === undefined ? wanted : Math.max(1, Math.min(wanted, Math.floor(room / spec.width)))
        const w = spec.width ?? Math.ceil(room / by)
        if (canvas.width !== w || canvas.height !== spec.height) {
            canvas.width = w
            canvas.height = spec.height
        }
        canvas.style.width = `${(w * by) / dpr}px`
        canvas.style.height = `${(spec.height * by) / dpr}px`
    }
    const tick = (now: number): void => {
        const dt = Math.min(LONGEST_STEP, (now - before) / 1000)
        before = now
        t += dt
        paint.imageSmoothingEnabled = false
        paint.clearRect(0, 0, canvas.width, canvas.height)
        spec.draw({ paint, w: canvas.width, h: canvas.height, t, dt })
        running = requestAnimationFrame(tick)
    }
    new ResizeObserver(fit).observe(host)
    new IntersectionObserver(([seen]) => {
        cancelAnimationFrame(running)
        if (seen?.isIntersecting === true) {
            before = performance.now()
            running = requestAnimationFrame(tick)
        }
    }).observe(canvas)

    return {
        canvas,
        at: (event) => {
            const box = canvas.getBoundingClientRect()
            return [
                ((event.clientX - box.left) / box.width) * canvas.width,
                ((event.clientY - box.top) / box.height) * canvas.height,
            ]
        },
    }
}
