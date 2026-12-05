import {
    DataTexture,
    DataUtils,
    FloatType,
    HalfFloatType,
    Mesh,
    NearestFilter,
    OrthographicCamera,
    PlaneGeometry,
    RGBAFormat,
    RenderTarget,
    Scene,
} from 'three'
import type { Material } from 'three'
import type { WebGPURenderer } from 'three/webgpu'

import { GUESS_SIDE, createGuesses } from '@cutaway/core'
import type { RayCamera, SunSettings } from '@cutaway/core'

import { createPathMaterial, createPathShowMaterials } from './ray-path.tsl.ts'
import type { PathMaterial, PathShowMaterials } from './ray-path.tsl.ts'
import { RAY_TOWN_WIDTH_PX } from './ray-town.ts'
import type { RayTown } from './ray-town.ts'
import type { TraceFrame } from './trace-frame.ts'

/** The noise is measured on a grid of this many pixels across and down. */
const APART_SIDE = 64

function halfTarget(name: string, side: number): RenderTarget {
    const target = new RenderTarget(side, side, { type: HalfFloatType, depthBuffer: false })
    target.texture.name = name
    target.texture.minFilter = NearestFilter
    target.texture.magFilter = NearestFilter
    target.texture.generateMipmaps = false
    return target
}

/**
 * A path tracer's adding-up (docs/ROADMAP.md, Track R, E5.9). Each `trace` draws one more path for every pixel of a
 * `RayTown` and folds it into an average kept in half-float targets, new into old. There are two averages, of the
 * even-numbered paths and of the odd-numbered ones: `show` draws them as one picture, and `noise` says how far
 * apart they still are.
 */
export class PathTracer {
    /** The table of directions the shader reads, for script to read too. */
    readonly guesses = createGuesses()
    readonly #path: PathMaterial
    readonly #shown: PathShowMaterials
    readonly #guessTexture: DataTexture
    /** Per average, the two targets it moves between: one is read while the other is written. */
    readonly #targets: RenderTarget[]
    readonly #apart: RenderTarget
    readonly #newest = [0, 0]
    readonly #counts = [0, 0]
    readonly #scene = new Scene()
    readonly #camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1)
    readonly #geometry = new PlaneGeometry(2, 2)
    readonly #quad: Mesh
    #lastHalf = 0

    constructor(name: string, town: RayTown, settings: SunSettings) {
        this.#guessTexture = new DataTexture(this.guesses, GUESS_SIDE, GUESS_SIDE, RGBAFormat, FloatType)
        this.#guessTexture.name = `${name}-guesses`
        this.#guessTexture.minFilter = NearestFilter
        this.#guessTexture.magFilter = NearestFilter
        this.#guessTexture.needsUpdate = true
        this.#targets = [0, 1, 2, 3].map((n) => halfTarget(`${name}-average-${n}`, 1))
        this.#apart = halfTarget(`${name}-apart`, APART_SIDE)
        const [blank] = this.#targets
        if (blank === undefined) {
            throw new Error('PathTracer: no target')
        }
        this.#path = createPathMaterial(
            town.treeTexture,
            town.colorTexture,
            this.#guessTexture,
            RAY_TOWN_WIDTH_PX,
            town.tree.nodeCount,
            settings,
            blank.texture,
        )
        this.#path.material.name = `${name}-path`
        this.#shown = createPathShowMaterials(blank.texture)
        this.#quad = new Mesh(this.#geometry, this.#path.material)
        this.#quad.name = `${name}-path-quad`
        this.#quad.frustumCulled = false
        this.#scene.name = `${name}-path-pass`
        this.#camera.name = `${name}-path-camera`
        this.#scene.add(this.#quad)
    }

    /** Paths traced for each pixel since the last `reset`. */
    get samples(): number {
        return (this.#counts[0] ?? 0) + (this.#counts[1] ?? 0)
    }

    /** Forget the averages: the next path is the first. */
    reset(): void {
        this.#counts.fill(0)
    }

    #target(half: number, newest: boolean): RenderTarget {
        const which = (this.#newest[half] ?? 0) ^ (newest ? 0 : 1)
        const target = this.#targets[half * 2 + which]
        if (target === undefined) {
            throw new Error('PathTracer: no target')
        }
        return target
    }

    #draw(renderer: WebGPURenderer, material: Material, target: RenderTarget): void {
        this.#quad.material = material
        const previous = renderer.getRenderTarget()
        renderer.setRenderTarget(target)
        renderer.render(this.#scene, this.#camera)
        renderer.setRenderTarget(previous)
    }

    /**
     * One more path for every pixel of `camera`'s picture, folded into its average. With `keepLast` it replaces
     * the average instead: the picture is then one guess, and never settles.
     */
    trace(
        renderer: WebGPURenderer,
        camera: RayCamera,
        settings: SunSettings,
        bounces: number,
        keepLast: boolean,
    ): void {
        const first = this.#target(0, true)
        if (first.width !== camera.widthPx || first.height !== camera.heightPx) {
            for (const target of this.#targets) {
                target.setSize(camera.widthPx, camera.heightPx)
            }
            this.reset()
        }
        const sample = this.samples
        const half = sample % 2
        const held = this.#counts[half] ?? 0
        this.#path.setCamera(camera)
        this.#path.setSun(settings)
        this.#path.sample.value = sample
        this.#path.bounces.value = bounces
        this.#path.weight.value = keepLast ? 1 : 1 / (held + 1)
        this.#path.previous.value = this.#target(half, true).texture
        this.#draw(renderer, this.#path.material, this.#target(half, false))
        this.#newest[half] = (this.#newest[half] ?? 0) ^ 1
        this.#counts[half] = held + 1
        this.#lastHalf = half
    }

    #read(lastOnly: boolean): void {
        const even = this.#counts[0] ?? 0
        const odd = this.#counts[1] ?? 0
        this.#shown.even.value = this.#target(0, true).texture
        // Until there is an odd path, the even average stands in for it.
        this.#shown.odd.value = this.#target(odd === 0 ? 0 : 1, true).texture
        if (lastOnly) {
            this.#shown.shares.value.set(this.#lastHalf === 0 ? 1 : 0, this.#lastHalf === 0 ? 0 : 1)
        } else {
            this.#shown.shares.value.set(even / Math.max(1, even + odd), odd / Math.max(1, even + odd))
        }
    }

    /** Draw the picture so far into `frame`. With `lastOnly`, the last path alone. */
    show(renderer: WebGPURenderer, frame: TraceFrame, lastOnly: boolean): void {
        const { width, height } = this.#target(0, true)
        this.#read(lastOnly)
        this.#shown.size.value.set(width, height)
        frame.draw(renderer, width, height, this.#shown.show)
    }

    /**
     * Draw, into `frame`, which boxes path `sample` of each pixel landed on, as bytes: the second landing's box
     * plus one in red and green, the first's low byte in blue, and in alpha whether each saw the sun and the walks
     * cut off. For a capture's check against script.
     */
    code(
        renderer: WebGPURenderer,
        frame: TraceFrame,
        camera: RayCamera,
        settings: SunSettings,
        bounces: number,
        sample: number,
    ): void {
        this.#path.setCamera(camera)
        this.#path.setSun(settings)
        this.#path.sample.value = sample
        this.#path.bounces.value = bounces
        this.#path.showCode.value = 1
        frame.draw(renderer, camera.widthPx, camera.heightPx, this.#path.material)
        this.#path.showCode.value = 0
    }

    /**
     * How far apart the two averages are, as a share of full brightness, and the share of pixels with a walk cut
     * off: both over a grid of pixels, read back from the GPU.
     */
    async noise(renderer: WebGPURenderer, out: { noise: number; cutOff: number }): Promise<void> {
        this.#read(false)
        this.#draw(renderer, this.#shown.apart, this.#apart)
        const read = await renderer.readRenderTargetPixelsAsync(this.#apart, 0, 0, APART_SIDE, APART_SIDE)
        const floats = read instanceof Float32Array
        let apart = 0
        let cut = 0
        for (let n = 0; n < APART_SIDE * APART_SIDE; n++) {
            apart += floats ? (read[n * 4] ?? 0) : DataUtils.fromHalfFloat(read[n * 4] ?? 0)
            cut += floats ? (read[n * 4 + 1] ?? 0) : DataUtils.fromHalfFloat(read[n * 4 + 1] ?? 0)
        }
        out.noise = apart / APART_SIDE ** 2
        out.cutOff = cut / APART_SIDE ** 2
    }

    dispose(): void {
        for (const target of this.#targets) {
            target.dispose()
        }
        this.#apart.dispose()
        this.#guessTexture.dispose()
        this.#path.material.dispose()
        this.#shown.show.dispose()
        this.#shown.apart.dispose()
        this.#geometry.dispose()
    }
}
