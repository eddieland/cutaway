/** The renderer, and what the game has to know about the device it draws on. From eddieland/cutaway (packages/gfx). */
import { RenderTarget } from 'three'
import { WebGPURenderer } from 'three/webgpu'

export interface GfxOptions {
    readonly canvas: HTMLCanvasElement
    /** Use the WebGL 2 backend even where WebGPU exists. */
    readonly forceWebGL: boolean
    /**
     * Never present to the canvas: the picture goes into an off-screen target instead, which `readPixels` returns.
     * On a machine with no GPU, Chromium's software WebGPU loses its device the moment a canvas presents, and renders
     * off screen correctly.
     */
    readonly offscreen: boolean
}

/** A picture read back from the off-screen target: RGBA, 8 bits a channel, top row first. */
export interface Readback {
    readonly widthPx: number
    readonly heightPx: number
    readonly rgba: Uint8Array
}

export interface Gfx {
    readonly renderer: WebGPURenderer
    readonly canvas: HTMLCanvasElement
    readonly backend: 'webgpu' | 'webgl2'
    /** Resolves with a reason if the WebGPU device is lost. Never resolves on WebGL 2. */
    readonly lost: Promise<string>
    /** True when nothing is presented and the picture is only in the off-screen target. */
    readonly offscreen: boolean
    /** Match the drawing buffer to the canvas's CSS size at the given pixel ratio. */
    resize: (widthCss: number, heightCss: number, pixelRatio: number) => void
    /** The last finished picture, off-screen mode only; null otherwise. */
    readPixels: () => Promise<Readback | null>
}

function hasLostPromise(value: unknown): value is { lost: Promise<{ message: string }> } {
    return typeof value === 'object' && value !== null && 'lost' in value
}

/** Create and initialize the renderer. Rejects when the device offers neither WebGPU nor WebGL 2. */
export async function createGfx(options: GfxOptions): Promise<Gfx> {
    const renderer = new WebGPURenderer({
        canvas: options.canvas,
        antialias: true,
        alpha: false,
        powerPreference: 'high-performance',
        forceWebGL: options.forceWebGL,
    })
    await renderer.init()

    const device: unknown = 'device' in renderer.backend ? renderer.backend.device : null
    const lost = hasLostPromise(device) ? device.lost.then((info) => info.message) : new Promise<string>(() => {})

    // three treats an output render target as the screen: tone mapping and color space conversion still apply,
    // so the bytes read back are the bytes a canvas would have shown.
    const output = options.offscreen ? new RenderTarget(1, 1) : null
    if (output !== null) {
        output.texture.name = 'offscreen-output'
        renderer.setOutputRenderTarget(output)
    }

    return {
        renderer,
        canvas: options.canvas,
        backend: 'isWebGPUBackend' in renderer.backend ? 'webgpu' : 'webgl2',
        lost,
        offscreen: output !== null,
        resize(widthCss, heightCss, pixelRatio) {
            renderer.setPixelRatio(pixelRatio)
            renderer.setSize(Math.max(1, widthCss), Math.max(1, heightCss), false)
            output?.setSize(
                Math.max(1, Math.floor(widthCss * pixelRatio)),
                Math.max(1, Math.floor(heightCss * pixelRatio)),
            )
        },
        async readPixels() {
            if (output === null) {
                return null
            }
            const { width, height } = output
            const pixels = await renderer.readRenderTargetPixelsAsync(output, 0, 0, width, height)
            const rgba = pixels instanceof Uint8Array ? pixels : new Uint8Array(pixels.buffer)
            return { widthPx: width, heightPx: height, rgba }
        },
    }
}
