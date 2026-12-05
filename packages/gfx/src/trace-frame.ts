import { Mesh, NearestFilter, OrthographicCamera, PlaneGeometry, RenderTarget, Scene } from 'three'
import type { Material, Texture } from 'three'
import type { WebGPURenderer } from 'three/webgpu'

/**
 * A picture traced by the fragment stage: the Rays track's target (docs/ROADMAP.md, Track R, rule 1). A material
 * that asks a ray's question for every pixel is drawn over a full-screen quad into a target of the trace's own
 * size, which the exhibit then stretches over the canvas, as `ScaledFrame` does for E5.3. Nothing is filtered: a
 * traced pixel shown large is a square.
 *
 * The target holds bytes. That is what lets a capture read it back and count, pixel by pixel, where the shader's
 * answer is not the script's (rule 4).
 */
export class TraceFrame {
    readonly #target = new RenderTarget(1, 1, { depthBuffer: false })
    readonly #scene = new Scene()
    readonly #camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1)
    readonly #geometry = new PlaneGeometry(2, 2)
    readonly #quad: Mesh

    constructor(name: string, material: Material) {
        this.#target.texture.name = `${name}-trace`
        this.#target.texture.minFilter = NearestFilter
        this.#target.texture.magFilter = NearestFilter
        this.#target.texture.generateMipmaps = false
        this.#quad = new Mesh(this.#geometry, material)
        this.#quad.name = `${name}-trace-quad`
        this.#quad.frustumCulled = false
        this.#scene.name = `${name}-trace-pass`
        this.#camera.name = `${name}-trace-camera`
        this.#scene.add(this.#quad)
    }

    /** The traced picture, to sample when showing it. */
    get texture(): Texture {
        return this.#target.texture
    }

    get widthPx(): number {
        return this.#target.width
    }

    get heightPx(): number {
        return this.#target.height
    }

    /** Trace: draw `material` (the one given at the start, unless another is named) into a target of this size. */
    draw(renderer: WebGPURenderer, widthPx: number, heightPx: number, material?: Material): void {
        if (this.#target.width !== widthPx || this.#target.height !== heightPx) {
            this.#target.setSize(widthPx, heightPx)
        }
        const own = this.#quad.material
        if (material !== undefined) {
            this.#quad.material = material
        }
        const previous = renderer.getRenderTarget()
        renderer.setRenderTarget(this.#target)
        renderer.render(this.#scene, this.#camera)
        renderer.setRenderTarget(previous)
        this.#quad.material = own
    }

    /** The picture as RGBA bytes, top row first, on either backend. */
    async read(renderer: WebGPURenderer): Promise<Uint8Array> {
        const { width, height } = this.#target
        const read = await renderer.readRenderTargetPixelsAsync(this.#target, 0, 0, width, height)
        const pixels = new Uint8Array(read.buffer, read.byteOffset, width * height * 4).slice()
        if ('isWebGLBackend' in renderer.backend) {
            // WebGL reads a target from its bottom row up; WebGPU from the top down.
            const row = width * 4
            for (let y = 0; y < height >> 1; y++) {
                const top = pixels.slice(y * row, (y + 1) * row)
                pixels.copyWithin(y * row, (height - 1 - y) * row, (height - y) * row)
                pixels.set(top, (height - 1 - y) * row)
            }
        }
        return pixels
    }

    dispose(): void {
        this.#target.dispose()
        this.#geometry.dispose()
    }
}
