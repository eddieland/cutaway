import {
    DataTexture,
    DataUtils,
    FloatType,
    HalfFloatType,
    LinearFilter,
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

import { DEPTH_SIDE, DEPTH_TEXELS, SH_FLOATS, buildRayTree, octWrap, packRayTree } from '@cutaway/core'
import type { GatherRays, ProbeGrid, SunAndSky } from '@cutaway/core'

import { createLiveProbeMaterials } from './live-probes.tsl.ts'
import type { LiveProbeMaterials } from './live-probes.tsl.ts'
import { PROBE_DEPTH_PER_ROW, PROBE_SH_PER_ROW, PROBE_TILE } from './probe-field.ts'
import type { ProbeField } from './probe-field.ts'
import type { TownBoxes } from './ray-town.ts'

/** The tree's and the colors' textures are this wide. */
const WIDTH_PX = 1024

function floatTexture(name: string, data: Float32Array, widthPx: number, heightPx: number): DataTexture {
    const texture = new DataTexture(data, widthPx, heightPx, RGBAFormat, FloatType)
    texture.name = name
    texture.minFilter = NearestFilter
    texture.magFilter = NearestFilter
    texture.needsUpdate = true
    return texture
}

function halfTarget(name: string, widthPx: number, heightPx: number, smooth: boolean): RenderTarget {
    const target = new RenderTarget(widthPx, heightPx, { type: HalfFloatType, depthBuffer: false })
    target.texture.name = name
    target.texture.minFilter = smooth ? LinearFilter : NearestFilter
    target.texture.magFilter = smooth ? LinearFilter : NearestFilter
    target.texture.generateMipmaps = false
    return target
}

/**
 * Every probe of a grid gathered on the GPU, all of them at once (docs/ROADMAP.md, Track R, "every probe live").
 * `gather` walks every ray of every probe in the fragment stage and adds them up into two targets laid out exactly
 * as a `ProbeField`'s textures are; `ProbeField.show` then points every material at them. It is the bake's two
 * passes: light from the sun alone, then once more with that light arriving on every surface. Five draws in all.
 *
 * `town` is everything that stands still. The one box that moves is handed over each time, and tested beside the
 * tree.
 */
export class LiveProbes {
    readonly #field: ProbeField
    readonly #materials: LiveProbeMaterials
    readonly #textures: DataTexture[]
    readonly #rays: RenderTarget
    readonly #direct: RenderTarget
    readonly #depth: RenderTarget
    readonly #arriving: RenderTarget
    readonly #light: RenderTarget
    readonly #scene = new Scene()
    readonly #camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1)
    readonly #geometry = new PlaneGeometry(2, 2)
    readonly #quad: Mesh
    readonly #rayCount: number
    #count = 0

    constructor(field: ProbeField, town: TownBoxes, rays: GatherRays, light: SunAndSky) {
        this.#field = field
        this.#rayCount = rays.count
        const tree = buildRayTree(town.min, town.max, town.count)
        const packed = packRayTree(tree, WIDTH_PX)
        const colorRows = Math.max(1, Math.ceil(town.count / WIDTH_PX))
        const colors = new Float32Array(WIDTH_PX * colorRows * 4)
        const directions = new Float32Array(rays.count * 4)
        const weights = new Float32Array(rays.count * DEPTH_TEXELS * 4)
        const tileTexel = new Float32Array(PROBE_TILE * PROBE_TILE * 4)
        for (let box = 0; box < town.count; box++) {
            colors.set(town.albedo.subarray(box * 3, box * 3 + 3), box * 4)
        }
        for (let ray = 0; ray < rays.count; ray++) {
            directions.set(rays.directions.subarray(ray * 3, ray * 3 + 3), ray * 4)
        }
        for (let at = 0; at < rays.count * DEPTH_TEXELS; at++) {
            weights[at * 4] = rays.depthWeights[at] ?? 0
        }
        for (let at = 0; at < PROBE_TILE * PROBE_TILE; at++) {
            // The border texels repeat the texel across the octahedron's fold, as `ProbeField.writeProbe` has it.
            tileTexel[at * 4] = octWrap((at % PROBE_TILE) - 1, Math.floor(at / PROBE_TILE) - 1)
        }
        this.#textures = [
            floatTexture('live-probes-tree', packed.data, WIDTH_PX, packed.heightPx),
            floatTexture('live-probes-colors', colors, WIDTH_PX, colorRows),
            floatTexture('live-probes-directions', directions, rays.count, 1),
            floatTexture('live-probes-weights', weights, rays.count, DEPTH_TEXELS),
            floatTexture('live-probes-tile', tileTexel, PROBE_TILE, PROBE_TILE),
        ]
        const [treeTexture, colorTexture, directionTexture, weightTexture, tileTexture] = this.#textures
        if (
            treeTexture === undefined ||
            colorTexture === undefined ||
            directionTexture === undefined ||
            weightTexture === undefined ||
            tileTexture === undefined
        ) {
            throw new Error('LiveProbes: a texture is missing')
        }

        const lightRows = Math.ceil(field.capacity / PROBE_SH_PER_ROW)
        const depthRows = Math.ceil(field.capacity / PROBE_DEPTH_PER_ROW)
        this.#rays = halfTarget('live-probes-rays', rays.count, 1, false)
        this.#direct = halfTarget('live-probes-direct', PROBE_SH_PER_ROW * 3, lightRows, false)
        this.#arriving = halfTarget('live-probes-arriving', rays.count, 1, false)
        this.#light = halfTarget('live-probes-light', PROBE_SH_PER_ROW * 3, lightRows, false)
        this.#depth = halfTarget('live-probes-depth', PROBE_DEPTH_PER_ROW * PROBE_TILE, depthRows * PROBE_TILE, true)
        this.#materials = createLiveProbeMaterials(
            {
                field,
                tree: treeTexture,
                colors: colorTexture,
                widthPx: WIDTH_PX,
                nodeCount: tree.nodeCount,
                directions: directionTexture,
                rayCount: rays.count,
                depthWeights: weightTexture,
                tileTexel: tileTexture,
                light,
            },
            this.#rays.texture,
            this.#direct.texture,
            this.#depth.texture,
            this.#arriving.texture,
        )
        this.#quad = new Mesh(this.#geometry, this.#materials.rays)
        this.#quad.name = 'live-probes-quad'
        this.#quad.frustumCulled = false
        this.#scene.name = 'live-probes-pass'
        this.#camera.name = 'live-probes-camera'
        this.#scene.add(this.#quad)
    }

    /** The wall's box and color: the one thing in the town that moves. */
    setWall(min: Float32Array, max: Float32Array, color: readonly [number, number, number], box: number): void {
        const { wallMin, wallMax, wallColor } = this.#materials.uniforms
        wallMin.value.set(min[box * 3] ?? 0, min[box * 3 + 1] ?? 0, min[box * 3 + 2] ?? 0)
        wallMax.value.set(max[box * 3] ?? 0, max[box * 3 + 1] ?? 0, max[box * 3 + 2] ?? 0)
        wallColor.value.set(...color)
    }

    /**
     * Gather every probe of the grid the field holds, and show the result. Returns the rays walked for: one for
     * each ray of each probe, and one more towards the sun for each.
     */
    gather(renderer: WebGPURenderer, count: number): number {
        if (this.#count !== count) {
            this.#count = count
            this.#rays.setSize(this.#rayCount, count)
            this.#arriving.setSize(this.#rayCount, count)
        }
        this.#materials.uniforms.count.value = count
        const previous = renderer.getRenderTarget()
        this.#draw(renderer, this.#materials.rays, this.#rays)
        this.#draw(renderer, this.#materials.direct, this.#direct)
        this.#draw(renderer, this.#materials.depth, this.#depth)
        this.#draw(renderer, this.#materials.arriving, this.#arriving)
        this.#draw(renderer, this.#materials.bounced, this.#light)
        renderer.setRenderTarget(previous)
        this.#field.show(this.#light.texture, this.#depth.texture)
        return count * this.#rayCount * 2
    }

    #draw(renderer: WebGPURenderer, material: Material, target: RenderTarget): void {
        this.#quad.material = material
        renderer.setRenderTarget(target)
        renderer.render(this.#scene, this.#camera)
    }

    /**
     * Copy what was last gathered into `grid`, so that script reads what the screen shows: twelve floats of light
     * and 64 view distances a probe, read back from the GPU.
     */
    async read(renderer: WebGPURenderer, grid: ProbeGrid): Promise<void> {
        const count = Math.min(grid.count, this.#count)
        const light = await this.#readTarget(renderer, this.#light)
        const depth = await this.#readTarget(renderer, this.#depth)
        for (let index = 0; index < count; index++) {
            const row = Math.floor(index / PROBE_SH_PER_ROW)
            const from = light.at((index % PROBE_SH_PER_ROW) * 3, row)
            for (let k = 0; k < SH_FLOATS; k++) {
                grid.sh[index * SH_FLOATS + k] = light.value(from + k)
            }
            const tileX = (index % PROBE_DEPTH_PER_ROW) * PROBE_TILE + 1
            const tileY = Math.floor(index / PROBE_DEPTH_PER_ROW) * PROBE_TILE + 1
            let seen = 0
            for (let t = 0; t < DEPTH_TEXELS; t++) {
                const texel = depth.at(tileX + (t % DEPTH_SIDE), tileY + Math.floor(t / DEPTH_SIDE))
                const mean = depth.value(texel)
                grid.depth[(index * DEPTH_TEXELS + t) * 2] = mean
                grid.depth[(index * DEPTH_TEXELS + t) * 2 + 1] = depth.value(texel + 1)
                seen += mean
            }
            // A buried probe is written as seeing nothing at all.
            grid.solid[index] = seen === 0 ? 1 : 0
        }
    }

    async #readTarget(
        renderer: WebGPURenderer,
        target: RenderTarget,
    ): Promise<{ at: (x: number, y: number) => number; value: (index: number) => number }> {
        const { width, height } = target
        const read = await renderer.readRenderTargetPixelsAsync(target, 0, 0, width, height)
        // WebGL reads a target from its bottom row up; WebGPU from the top down.
        const upsideDown = 'isWebGLBackend' in renderer.backend
        const floats = read instanceof Float32Array
        return {
            at: (x, y) => ((upsideDown ? height - 1 - y : y) * width + x) * 4,
            value: (index) => (floats ? (read[index] ?? 0) : DataUtils.fromHalfFloat(read[index] ?? 0)),
        }
    }

    dispose(): void {
        this.#field.show(null, null)
        for (const target of [this.#rays, this.#direct, this.#depth, this.#arriving, this.#light]) {
            target.dispose()
        }
        for (const texture of this.#textures) {
            texture.dispose()
        }
        const { rays, direct, depth, arriving, bounced } = this.#materials
        for (const material of [rays, direct, depth, arriving, bounced]) {
            material.dispose()
        }
        this.#geometry.dispose()
    }
}
