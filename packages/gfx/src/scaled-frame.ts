import { HalfFloatType, LinearFilter, Mesh, OrthographicCamera, PlaneGeometry, RenderTarget, Scene } from 'three'
import type { Camera } from 'three'
import type { MeshBasicNodeMaterial, WebGPURenderer } from 'three/webgpu'

import { createScaledFrameMaterial } from './scaled-frame.tsl.ts'
import type { StageUniforms } from './stage.tsl.ts'

/**
 * A frame drawn at some other resolution than the canvas's, for comparing the two side by side (E5.3).
 *
 * The resolution governor normally changes the canvas's own drawing buffer, and the browser scales that up to
 * the page. One canvas has one resolution, though, so to show native and scaled pixels in the same picture the
 * scaled frame is drawn off screen here and stretched over the canvas by a quad, with the same smooth filter a
 * browser uses, everywhere the Lens is not.
 */
export class ScaledFrame {
    // Half floats: the scene is stored before it is converted for the display, and eight bits would band.
    readonly #target = new RenderTarget(1, 1, { type: HalfFloatType, samples: 4 })
    readonly #scene = new Scene()
    readonly #camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1)
    readonly #geometry = new PlaneGeometry(2, 2)
    readonly #material: MeshBasicNodeMaterial

    constructor(stage: StageUniforms) {
        this.#target.texture.name = 'scaled-frame'
        this.#target.texture.magFilter = LinearFilter
        this.#target.texture.minFilter = LinearFilter
        this.#target.texture.generateMipmaps = false
        this.#material = createScaledFrameMaterial(stage, this.#target.texture)
        const quad = new Mesh(this.#geometry, this.#material)
        quad.name = 'scaled-frame-quad'
        quad.frustumCulled = false
        this.#scene.name = 'scaled-frame-pass'
        this.#camera.name = 'scaled-frame-camera'
        this.#scene.add(quad)
    }

    /** Draw `scene` into the off-screen frame, `widthPx` by `heightPx` pixels. */
    capture(renderer: WebGPURenderer, scene: Scene, camera: Camera, widthPx: number, heightPx: number): void {
        const width = Math.max(1, Math.floor(widthPx))
        const height = Math.max(1, Math.floor(heightPx))
        if (this.#target.width !== width || this.#target.height !== height) {
            this.#target.setSize(width, height)
        }
        const previous = renderer.getRenderTarget()
        renderer.setRenderTarget(this.#target)
        renderer.render(scene, camera)
        renderer.setRenderTarget(previous)
    }

    /** Stretch the frame over the canvas, leaving what is already there inside the Lens. */
    present(renderer: WebGPURenderer): void {
        const autoClear = renderer.autoClear
        renderer.autoClear = false
        renderer.render(this.#scene, this.#camera)
        renderer.autoClear = autoClear
    }

    dispose(): void {
        this.#target.dispose()
        this.#geometry.dispose()
        this.#material.dispose()
    }
}
