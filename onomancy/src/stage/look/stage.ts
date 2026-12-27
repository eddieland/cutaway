import { Color, NeutralToneMapping, PCFShadowMap, PerspectiveCamera, SRGBColorSpace, Scene, WebGLRenderer } from 'three'

import { look } from './look.ts'

/** For tools/shot.ts. With `?still` in the address nothing moves until the tool says so. */
interface Lab {
    ready: boolean
    advance: (seconds: number, stepS?: number) => void
    /** One step and no picture. */
    step: (dtS: number) => void
    info: () => unknown
}

declare global {
    var lab: Lab | undefined
}

export interface Stage {
    renderer: WebGLRenderer
    scene: Scene
    camera: PerspectiveCamera
    /** Called with the frame's length in seconds, at most 1/20. */
    onFrame: (tick: (dtS: number) => void) => void
    /** Draw another scene or camera in place of the stage's own. */
    draw: { scene: Scene; camera: PerspectiveCamera }
    /** Tell the capture tool that the first real picture can be taken. */
    ready: () => void
    size: { width: number; height: number }
    onResize: (handler: () => void) => void
}

/** Pixels for each CSS pixel, best first. A device that cannot keep up goes down this list and does not come back. */
const SHARPNESS = [2, 1.6, 1.3, 1] as const
/** A frame this long, on average over a second and a half, is too long. */
const SLOW_MS = 24
const WATCH_MS = 1500

/** The renderer, a camera, and a loop that a tool can step by hand. */
export function createStage(canvas: HTMLCanvasElement): Stage {
    const still = new URLSearchParams(location.search).has('still')
    const renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
    renderer.outputColorSpace = SRGBColorSpace
    renderer.toneMapping = NeutralToneMapping
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = PCFShadowMap
    const scene = new Scene()
    scene.background = new Color('#cfe6ea')
    const camera = new PerspectiveCamera(32, 1, 0.05, 220)
    const draw = { scene, camera }
    const ticks: ((dtS: number) => void)[] = []
    const resizers: (() => void)[] = []
    const size = { width: 1, height: 1 }

    let level = 0

    const resize = (): void => {
        size.width = Math.max(1, canvas.clientWidth)
        size.height = Math.max(1, canvas.clientHeight)
        renderer.setPixelRatio(Math.min(devicePixelRatio, SHARPNESS[level] ?? 1))
        renderer.setSize(size.width, size.height, false)
        for (const handler of resizers) {
            handler()
        }
    }
    const render = (): void => {
        draw.camera.aspect = size.width / size.height
        draw.camera.updateProjectionMatrix()
        renderer.render(draw.scene, draw.camera)
    }
    const step = (dtS: number): void => {
        look.uTimeS.value += dtS
        for (const tick of ticks) {
            tick(dtS)
        }
    }
    resize()
    new ResizeObserver(() => {
        resize()
        render()
    }).observe(canvas)

    globalThis.lab = {
        ready: false,
        step,
        advance(seconds, stepS = 1 / 30) {
            for (let left = seconds; left > 1e-6; left -= stepS) {
                step(Math.min(left, stepS))
            }
            render()
        },
        info: () => ({ calls: renderer.info.render.calls, triangles: renderer.info.render.triangles }),
    }
    if (!still) {
        let last = performance.now()
        let frames = 0
        let watchedMs = 0
        renderer.setAnimationLoop((now: number) => {
            const tookMs = Math.max(0, now - last)
            const dtS = Math.min(0.05, tookMs / 1000)
            last = now
            // One very long frame is a tab that slept or a body being made. It says nothing about the device.
            if (tookMs < 200) {
                frames++
                watchedMs += tookMs
            }
            if (watchedMs > WATCH_MS) {
                if (watchedMs / frames > SLOW_MS && level < SHARPNESS.length - 1) {
                    level++
                    resize()
                }
                frames = 0
                watchedMs = 0
            }
            step(dtS)
            render()
        })
    }
    return {
        renderer,
        scene,
        camera,
        draw,
        size,
        onFrame: (tick) => void ticks.push(tick),
        onResize: (handler) => void resizers.push(handler),
        ready: () => {
            if (globalThis.lab) {
                globalThis.lab.ready = true
            }
        },
    }
}
