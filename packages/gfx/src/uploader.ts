import {
    BufferAttribute,
    BufferGeometry,
    InterleavedBuffer,
    InterleavedBufferAttribute,
    Mesh,
    OrthographicCamera,
    RenderTarget,
    Scene,
} from 'three'
import type { Camera, Material } from 'three'
import type { MeshBasicNodeMaterial, WebGPURenderer } from 'three/webgpu'

import { createUploadMaterial } from './chunks.tsl.ts'

/** A geometry in the chunk vertex layout: position, normal and uv interleaved, 8 floats. */
export function createChunkGeometry(
    vertices: Float32Array<ArrayBuffer>,
    indices: Uint16Array<ArrayBuffer> | null,
): BufferGeometry {
    const geometry = new BufferGeometry()
    const buffer = new InterleavedBuffer(vertices, 8)
    geometry.setAttribute('position', new InterleavedBufferAttribute(buffer, 3, 0))
    geometry.setAttribute('normal', new InterleavedBufferAttribute(buffer, 3, 3))
    geometry.setAttribute('uv', new InterleavedBufferAttribute(buffer, 2, 6))
    if (indices !== null) {
        geometry.setIndex(new BufferAttribute(indices, 1))
    }
    return geometry
}

/**
 * Uploads a geometry to the GPU *now*, instead of whenever it is first drawn.
 *
 * three creates GPU buffers lazily, inside the first render that uses them. That is the
 * wrong moment for streaming: the cost lands in the middle of a frame, unmeasured and all
 * at once. So this draws the geometry's first triangle into a 1 x 1 off-screen target with
 * a trivial material. The draw is nothing; the side effect is that the vertex and index
 * buffers exist afterwards. The caller can time it and can decide how many to do per frame,
 * which is the whole of "time-sliced upload".
 *
 * One probe mesh is reused; three notices its geometry changed and rebinds.
 */
export class GeometryUploader {
    readonly #renderer: WebGPURenderer
    readonly #target = new RenderTarget(1, 1, { depthBuffer: false })
    readonly #scene = new Scene()
    readonly #camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1)
    readonly #material: MeshBasicNodeMaterial = createUploadMaterial()
    readonly #placeholder: BufferGeometry
    readonly #probe: Mesh

    constructor(renderer: WebGPURenderer) {
        this.#renderer = renderer
        this.#placeholder = createChunkGeometry(new Float32Array(24), new Uint16Array([0, 1, 2]))
        this.#probe = new Mesh(this.#placeholder, this.#material)
        this.#probe.name = 'upload-probe'
        this.#probe.frustumCulled = false
        this.#scene.name = 'upload-pass'
        this.#camera.name = 'upload-camera'
        this.#scene.add(this.#probe)
        // The first use compiles the probe's own pipeline. Pay for that here, not mid-journey.
        this.upload(this.#placeholder)
    }

    /** A geometry with the chunk layout and nothing in it, for meshes that are waiting. */
    get placeholder(): BufferGeometry {
        return this.#placeholder
    }

    upload(geometry: BufferGeometry): void {
        const renderer = this.#renderer
        const previous = renderer.getRenderTarget()
        this.#probe.geometry = geometry
        // One triangle is enough to make the buffers exist.
        geometry.setDrawRange(0, 3)
        renderer.setRenderTarget(this.#target)
        renderer.render(this.#scene, this.#camera)
        renderer.setRenderTarget(previous)
        geometry.setDrawRange(0, Infinity)
        this.#probe.geometry = this.#placeholder
    }

    /**
     * Compile the pipeline for `material` before anything is drawn with it. `scene` and
     * `camera` are the ones it will really be drawn in: the pipeline depends on both.
     */
    async warm(material: Material, scene: Scene, camera: Camera): Promise<void> {
        const mesh = new Mesh(this.#placeholder, material)
        mesh.name = 'warm-up-probe'
        mesh.frustumCulled = false
        await this.#renderer.compileAsync(mesh, camera, scene)
    }

    dispose(): void {
        this.#placeholder.dispose()
        this.#material.dispose()
        this.#target.dispose()
    }
}
