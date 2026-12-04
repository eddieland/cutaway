import {
    DataTexture,
    FloatType,
    Mesh,
    NearestFilter,
    OrthographicCamera,
    PlaneGeometry,
    RGBAFormat,
    RenderTarget,
    Scene,
} from 'three'
import type { WebGPURenderer } from 'three/webgpu'

import { buildRayTree, packRayTree, rayTownCamera, tracePixel } from '@cutaway/core'
import type { RayBoxes, RayCamera, RayTree, TraceMode, TracedPixel } from '@cutaway/core'

import { createRayWalkMaterial } from './ray-walk.tsl.ts'

/** The tree's texture is this wide: 512 nodes a row. */
const TREE_WIDTH_PX = 1024

/** One trace, read back. */
export interface RayTrace {
    readonly mode: TraceMode
    readonly widthPx: number
    readonly heightPx: number
    /** RGBA bytes, top row first: see `ray-walk.tsl.ts` for what each holds. */
    readonly pixels: Uint8Array
    /** The first draw and its read-back, which carries the pipeline's compile. */
    readonly firstMs: number
    /** The median of the draws after it, each with a read-back of one pixel so that the GPU has finished. */
    readonly steadyMs: number
    /** The same draw by the GPU's own clock, or -1 where there is none. */
    readonly gpuMs: number
}

/** How a trace compares with the script's, over a grid of its pixels. */
export interface RayAgreement {
    readonly compared: number
    /** Pixels whose box or whose flag is not the script's. */
    readonly disagree: number
    /** Box tests a pixel, by the script's count. */
    readonly testsPerPixel: number
    /** Walks the script cut off for running out of steps. */
    readonly ranOut: number
}

const median = (values: number[]): number => values.toSorted((a, b) => a - b)[values.length >> 1] ?? 0

/**
 * The Rays track's spikes on a renderer (ROADMAP, Track R): a town of boxes as a tree in a float texture, traced by
 * the fragment stage into a target that is never presented, read back, and compared with the same walk in script.
 * The page for SR1 and the device pass's probe for SR2 both drive this.
 *
 * performance.now() is used freely: this measures, it does not simulate.
 */
export class RaySpike {
    readonly tree: RayTree
    readonly boxCount: number
    readonly #texture: DataTexture
    readonly #geometry = new PlaneGeometry(2, 2)
    readonly #scene = new Scene()
    readonly #camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1)

    constructor(boxes: RayBoxes) {
        this.boxCount = boxes.count
        this.tree = buildRayTree(boxes.min, boxes.max, boxes.count)
        const packed = packRayTree(this.tree, TREE_WIDTH_PX)
        this.#texture = new DataTexture(packed.data, TREE_WIDTH_PX, packed.heightPx, RGBAFormat, FloatType)
        this.#texture.name = 'ray-tree'
        this.#texture.minFilter = NearestFilter
        this.#texture.magFilter = NearestFilter
        this.#texture.needsUpdate = true
        this.#scene.name = 'ray-spike-scene'
        this.#camera.name = 'ray-spike-camera'
    }

    camera(widthPx: number, heightPx: number): RayCamera {
        return rayTownCamera(widthPx, heightPx)
    }

    /** Trace once for the picture and the compile, then `repeats` more times for a steady time. */
    async trace(
        renderer: WebGPURenderer,
        mode: TraceMode,
        widthPx: number,
        heightPx: number,
        repeats: number,
        gpuTiming: boolean,
    ): Promise<RayTrace> {
        const camera = this.camera(widthPx, heightPx)
        const material = createRayWalkMaterial(this.#texture, TREE_WIDTH_PX, this.tree.nodeCount, camera, mode)
        const quad = new Mesh(this.#geometry, material)
        quad.name = 'ray-spike-quad'
        quad.frustumCulled = false
        this.#scene.add(quad)
        const target = new RenderTarget(widthPx, heightPx, { depthBuffer: false })
        target.texture.name = 'ray-spike-target'
        target.texture.minFilter = NearestFilter
        target.texture.magFilter = NearestFilter
        const draw = (): void => {
            const previous = renderer.getRenderTarget()
            renderer.setRenderTarget(target)
            renderer.render(this.#scene, this.#camera)
            renderer.setRenderTarget(previous)
        }
        try {
            const startMs = performance.now()
            draw()
            const read = await renderer.readRenderTargetPixelsAsync(target, 0, 0, widthPx, heightPx)
            const firstMs = performance.now() - startMs
            const pixels = new Uint8Array(read.buffer, read.byteOffset, widthPx * heightPx * 4).slice()
            if ('isWebGLBackend' in renderer.backend) {
                // WebGL reads a target from its bottom row up; WebGPU from the top down.
                const row = widthPx * 4
                for (let y = 0; y < heightPx >> 1; y++) {
                    const top = pixels.slice(y * row, (y + 1) * row)
                    pixels.copyWithin(y * row, (heightPx - 1 - y) * row, (heightPx - y) * row)
                    pixels.set(top, (heightPx - 1 - y) * row)
                }
            }
            const steady: number[] = []
            let gpuMs = -1
            for (let n = 0; n < repeats; n++) {
                if (gpuTiming) {
                    // Empty the pool, so that what comes back next is this draw alone.
                    // oxlint-disable-next-line no-await-in-loop -- one draw at a time is the measurement
                    await renderer.resolveTimestampsAsync('render')
                }
                const beginMs = performance.now()
                draw()
                // oxlint-disable-next-line no-await-in-loop -- as above
                await renderer.readRenderTargetPixelsAsync(target, 0, 0, 1, 1)
                steady.push(performance.now() - beginMs)
                if (gpuTiming) {
                    // oxlint-disable-next-line no-await-in-loop -- as above
                    const timed = await renderer.resolveTimestampsAsync('render')
                    gpuMs = typeof timed === 'number' && timed > 0 ? timed : gpuMs
                }
            }
            return { mode, widthPx, heightPx, pixels, firstMs, steadyMs: median(steady), gpuMs }
        } finally {
            this.#scene.remove(quad)
            material.dispose()
            target.dispose()
        }
    }

    /** Trace every `stride`th pixel each way in script, and count where the GPU's picture says otherwise. */
    compare(trace: RayTrace, stride: number): RayAgreement {
        const camera = this.camera(trace.widthPx, trace.heightPx)
        const pixel: TracedPixel = { box: -1, flag: 0, tests: 0, ranOut: 0 }
        let compared = 0
        let disagree = 0
        let tests = 0
        let ranOut = 0
        for (let py = 0; py < trace.heightPx; py += stride) {
            for (let px = 0; px < trace.widthPx; px += stride) {
                tracePixel(this.tree, camera, px, py, trace.mode, pixel)
                const at = (py * trace.widthPx + px) * 4
                const [r = 0, g = 0, b = 0, a = 0] = trace.pixels.subarray(at, at + 4)
                const box = r + g * 256 + b * 65536 - 1
                compared += 1
                disagree += box === pixel.box && a === pixel.flag ? 0 : 1
                tests += pixel.tests
                ranOut += pixel.ranOut
            }
        }
        return { compared, disagree, testsPerPixel: tests / Math.max(1, compared), ranOut }
    }

    dispose(): void {
        this.#texture.dispose()
        this.#geometry.dispose()
    }
}
