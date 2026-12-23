import { Color, NeutralToneMapping, PCFShadowMap, PerspectiveCamera, SRGBColorSpace, Scene, WebGLRenderer } from 'three'

import { look } from './look.ts'

declare global {
    interface Window {
        /** For tools/shot.ts. With `?still` in the address nothing moves until the tool says so. */
        __lab?: { ready: boolean; advance: (seconds: number, stepS?: number) => void; info: () => unknown }
    }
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

    const resize = (): void => {
        size.width = Math.max(1, canvas.clientWidth)
        size.height = Math.max(1, canvas.clientHeight)
        renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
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

    window.__lab = {
        ready: false,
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
        renderer.setAnimationLoop((now: number) => {
            const dtS = Math.min(0.05, Math.max(0, (now - last) / 1000))
            last = now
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
            if (window.__lab) {
                window.__lab.ready = true
            }
        },
    }
}
