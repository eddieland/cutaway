import { WebGPURenderer } from 'three/webgpu'

export interface Gfx {
    readonly renderer: WebGPURenderer
    readonly canvas: HTMLCanvasElement
    readonly backend: 'webgpu' | 'webgl2'
    /** On device loss the game reloads with WebGL 2. This never resolves on WebGL 2. */
    readonly lost: Promise<string>
    resize: (widthCss: number, heightCss: number, pixelRatio: number) => void
}

function hasLostPromise(value: unknown): value is { lost: Promise<{ message: string }> } {
    return typeof value === 'object' && value !== null && 'lost' in value
}

export async function createGfx(options: { canvas: HTMLCanvasElement; forceWebGL: boolean }): Promise<Gfx> {
    const renderer = new WebGPURenderer({
        canvas: options.canvas,
        antialias: true,
        alpha: false,
        powerPreference: 'high-performance',
        forceWebGL: options.forceWebGL,
        trackTimestamp: true,
    })
    await renderer.init()

    // We render several views per frame and want one set of counters for all of them.
    renderer.info.autoReset = false
    const device: unknown = 'device' in renderer.backend ? renderer.backend.device : null
    const lost = hasLostPromise(device) ? device.lost.then((info) => info.message) : new Promise<string>(() => {})

    return {
        renderer,
        canvas: options.canvas,
        backend: 'isWebGPUBackend' in renderer.backend ? 'webgpu' : 'webgl2',
        lost,
        resize(widthCss, heightCss, pixelRatio) {
            renderer.setPixelRatio(pixelRatio)
            renderer.setSize(Math.max(1, widthCss), Math.max(1, heightCss), false)
        },
    }
}
