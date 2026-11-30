import { WebGPUCoordinateSystem } from 'three'
import { WebGPURenderer } from 'three/webgpu'

import type { CapabilityTier } from '@cutaway/core'

export interface GfxOptions {
    readonly canvas: HTMLCanvasElement
    /** Use the WebGL 2 backend even where WebGPU exists. For testing the `basic` tier. */
    readonly forceWebGL?: boolean
}

/** The renderer and the facts about the device that everything else plans around. */
export interface Gfx {
    readonly renderer: WebGPURenderer
    readonly canvas: HTMLCanvasElement
    readonly tier: CapabilityTier
    readonly backend: 'webgpu' | 'webgl2'
    /**
     * Clip-space depth runs 0..1 on WebGPU and -1..1 on WebGL. Anything that extracts planes
     * from a projection matrix has to know which.
     */
    readonly clipZeroToOne: boolean
    /** True when the device can time its own passes (timestamp queries). */
    readonly gpuTiming: boolean
    /**
     * Resolves with a reason if the WebGPU device is lost. Never resolves on WebGL 2.
     * The app reloads on the WebGL 2 backend when it does.
     */
    readonly lost: Promise<string>
    /** Latest GPU time for a whole frame in ms, or -1 when unknown. */
    gpuMs: number
    /** Match the drawing buffer to the canvas's CSS size at the given pixel ratio. */
    resize: (widthCss: number, heightCss: number, pixelRatio: number) => void
    /** Ask the device for the last frame's GPU time. Cheap; safe to call every frame. */
    pollGpuTime: () => void
    dispose: () => void
}

function hasLostPromise(value: unknown): value is { lost: Promise<{ message: string }> } {
    return typeof value === 'object' && value !== null && 'lost' in value
}

function isWebGPUBackend(backend: object): backend is { compatibilityMode: boolean | null } {
    return 'isWebGPUBackend' in backend
}

/**
 * Create and initialize the renderer. Rejects when the device offers neither WebGPU nor
 * WebGL 2; the caller shows the capability card.
 */
export async function createGfx(options: GfxOptions): Promise<Gfx> {
    const renderer = new WebGPURenderer({
        canvas: options.canvas,
        antialias: true,
        alpha: false,
        powerPreference: 'high-performance',
        forceWebGL: options.forceWebGL === true,
        trackTimestamp: true,
    })
    await renderer.init()

    const webgpu = isWebGPUBackend(renderer.backend)
    const compatibility = isWebGPUBackend(renderer.backend) && renderer.backend.compatibilityMode === true
    const gpuTiming = webgpu && renderer.hasFeature('timestamp-query')
    // We render several views per frame and want one set of counters for all of them.
    renderer.info.autoReset = false

    const device: unknown = 'device' in renderer.backend ? renderer.backend.device : null
    const lost = hasLostPromise(device) ? device.lost.then((info) => info.message) : new Promise<string>(() => {})

    let pending = false
    const readGpuTime = async (): Promise<void> => {
        try {
            const ms: unknown = await renderer.resolveTimestampsAsync('render')
            if (typeof ms === 'number' && ms > 0) {
                gfx.gpuMs = ms
            }
        } catch {
            // A lost device or an unsupported query simply leaves the last value in place.
        }
        pending = false
    }
    const gfx: Gfx = {
        renderer,
        canvas: options.canvas,
        tier: webgpu && !compatibility ? 'full' : 'basic',
        backend: webgpu ? 'webgpu' : 'webgl2',
        clipZeroToOne: renderer.coordinateSystem === WebGPUCoordinateSystem,
        gpuTiming,
        lost,
        gpuMs: -1,
        resize(widthCss, heightCss, pixelRatio) {
            renderer.setPixelRatio(pixelRatio)
            renderer.setSize(Math.max(1, widthCss), Math.max(1, heightCss), false)
        },
        pollGpuTime() {
            if (!gpuTiming || pending) {
                return
            }
            pending = true
            void readGpuTime()
        },
        dispose() {
            void renderer.dispose()
        },
    }
    return gfx
}
