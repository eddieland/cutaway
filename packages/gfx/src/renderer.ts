import { RenderTarget, WebGPUCoordinateSystem } from 'three'
import { WebGPURenderer } from 'three/webgpu'

import type { CapabilityTier } from '@cutaway/core'

export interface GfxOptions {
    readonly canvas: HTMLCanvasElement
    /** Use the WebGL 2 backend even where WebGPU exists. For testing the `basic` tier. */
    readonly forceWebGL?: boolean
    /**
     * Never present to the canvas: everything the renderer would put on screen goes into an off-screen target
     * instead, which `readPixels` returns. For capturing `full` exhibits on a machine with no GPU, whose software
     * WebGPU adapter loses its device the moment a canvas presents but renders off screen correctly (D13, D51).
     */
    readonly offscreen?: boolean
}

/** A picture read back from the off-screen target: RGBA, 8 bits a channel, top row first. */
export interface Readback {
    readonly widthPx: number
    readonly heightPx: number
    readonly rgba: Uint8Array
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
    /** True when nothing is presented and the picture is only in the off-screen target (`GfxOptions.offscreen`). */
    readonly offscreen: boolean
    /** Match the drawing buffer to the canvas's CSS size at the given pixel ratio. */
    resize: (widthCss: number, heightCss: number, pixelRatio: number) => void
    /**
     * Where the next render lands, in CSS pixels from the top left, and whether to clip to it. Use these and not
     * the renderer's own `setViewport` and `setScissor`, which an off-screen target does not read.
     */
    setViewport: (xCss: number, yCss: number, widthCss: number, heightCss: number, scissor: boolean) => void
    /** The last finished picture, off-screen mode only; null otherwise. */
    readPixels: () => Promise<Readback | null>
    /**
     * Off screen only: true while the GPU is still working through the last frame's commands. A presented canvas
     * holds the page back when the GPU falls behind; a target that is never presented does not, so without this a
     * slow (software) GPU collects a queue of frames that only grows, and a read-back waits behind all of them.
     */
    readonly gpuBusy: () => boolean
    /** Off screen only: note that a frame was submitted; `gpuBusy` is true until the GPU has done it. */
    frameSubmitted: () => void
    /** Ask the device for the last frame's GPU time. Cheap; safe to call every frame. */
    pollGpuTime: () => void
    dispose: () => void
}

function hasLostPromise(value: unknown): value is { lost: Promise<{ message: string }> } {
    return typeof value === 'object' && value !== null && 'lost' in value
}

function hasQueue(value: unknown): value is { queue: { onSubmittedWorkDone: () => Promise<void> } } {
    return typeof value === 'object' && value !== null && 'queue' in value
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
    // three treats an output render target as the screen: tone mapping and colour space conversion still apply,
    // so the bytes read back are the bytes a canvas would have shown.
    const output = options.offscreen === true ? new RenderTarget(1, 1) : null
    if (output !== null) {
        output.texture.name = 'offscreen-output'
        renderer.setOutputRenderTarget(output)
    }
    let ratio = 1
    let busy = false
    const queue: unknown = 'device' in renderer.backend ? renderer.backend.device : null

    const gfx: Gfx = {
        renderer,
        canvas: options.canvas,
        tier: webgpu && !compatibility ? 'full' : 'basic',
        backend: webgpu ? 'webgpu' : 'webgl2',
        clipZeroToOne: renderer.coordinateSystem === WebGPUCoordinateSystem,
        gpuTiming,
        lost,
        gpuMs: -1,
        offscreen: output !== null,
        resize(widthCss, heightCss, pixelRatio) {
            ratio = pixelRatio
            renderer.setPixelRatio(pixelRatio)
            renderer.setSize(Math.max(1, widthCss), Math.max(1, heightCss), false)
            output?.setSize(
                Math.max(1, Math.floor(widthCss * pixelRatio)),
                Math.max(1, Math.floor(heightCss * pixelRatio)),
            )
        },
        setViewport(xCss, yCss, widthCss, heightCss, scissor) {
            if (output === null) {
                renderer.setViewport(xCss, yCss, widthCss, heightCss)
                renderer.setScissor(xCss, yCss, widthCss, heightCss)
                renderer.setScissorTest(scissor)
                return
            }
            // A render target's viewport is in its own pixels; the canvas's is in CSS pixels times the ratio.
            output.viewport.set(xCss * ratio, yCss * ratio, widthCss * ratio, heightCss * ratio)
            output.scissor.set(xCss * ratio, yCss * ratio, widthCss * ratio, heightCss * ratio)
            output.scissorTest = scissor
        },
        gpuBusy: () => busy,
        frameSubmitted() {
            if (output === null || busy || !hasQueue(queue)) {
                return
            }
            busy = true
            const done = async (): Promise<void> => {
                await queue.queue.onSubmittedWorkDone()
                busy = false
            }
            void done()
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
        pollGpuTime() {
            if (!gpuTiming || pending) {
                return
            }
            pending = true
            void readGpuTime()
        },
        dispose() {
            output?.dispose()
            void renderer.dispose()
        },
    }
    return gfx
}
