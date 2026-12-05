import type { BufferGeometry } from 'three'
import { Fn, atomicStore, storage, uint } from 'three/tsl'
import type { ComputeNode, WebGPURenderer } from 'three/webgpu'
import { StorageBufferAttribute } from 'three/webgpu'

import type { PyramidShape } from './depth-pyramid.tsl.ts'
import { INDIRECT_ARGS, createGpuCullBuffers, createRouteUniforms, createRoutedCull } from './gpu-cull.tsl.ts'
import type { GpuCullBuffers, GpuCullRouting, RouteUniforms } from './gpu-cull.tsl.ts'

/**
 * Frustum culling and compaction on the GPU (docs/ARCHITECTURE.md, "The GPU-driven path"), and the one indirect
 * draw per kind of model that follows it. The CPU's part each frame is six planes and two dispatches; it never
 * learns which instances survived unless it asks (`readCounts`), and then a frame or two late.
 *
 * The same buffers can also be filled by the CPU (`writeFromCpu`), so an exhibit can switch who writes the list
 * and keep everything else, which is the comparison E2.4 is built on.
 */
export class GpuCuller {
    readonly buffers: GpuCullBuffers
    /** One per kind: the model's own vertices and index, drawn indirectly from this kind's arguments. */
    readonly geometries: readonly BufferGeometry[]
    /**
     * Routed mode only (the capstone): the camera, pixels per radian, allowed error and the three test switches.
     * Null when instance i is simply of kind i mod K (E2.4).
     */
    readonly route: RouteUniforms | null
    /** Routed mode: four counters, `ROUTE_OUTSIDE` to `ROUTE_DRAWN`, zeroed each cull. */
    readonly stats: StorageBufferAttribute | null
    #count = 0
    readonly #routing: GpuCullRouting | null
    #routed: ComputeNode | null = null
    readonly #zeroStats: ComputeNode | null

    /**
     * `models` are the draws. Without `routing`, instance i is of kind i mod K and the test is the frustum. With it,
     * the models are the levels of one object, finest first, then a ghost draw if `routing.ghosts`, and each
     * survivor joins the level its projected error picks (see `GpuCullRouting`).
     */
    constructor(capacity: number, models: readonly BufferGeometry[], routing?: GpuCullRouting) {
        const indexCounts = models.map((model) => model.index?.count ?? 0)
        if (indexCounts.includes(0)) {
            throw new Error('GpuCuller draws indexed geometry only')
        }
        // Routed, any instance may land in any draw, so every draw's stretch of the list holds them all.
        this.buffers = createGpuCullBuffers(capacity, indexCounts, routing === undefined ? undefined : capacity)
        this.#routing = routing ?? null
        this.route = routing === undefined ? null : createRouteUniforms()
        this.stats = routing === undefined ? null : new StorageBufferAttribute(new Uint32Array(4), 1)
        this.#zeroStats = this.stats === null ? null : zeroKernel(this.stats)
        if (routing !== undefined) {
            this.setPyramid(null)
        }
        // A copy of each model: setIndirect belongs to the geometry, and the kit's geometries are shared. Sharing
        // only the attributes would not do either: disposing a geometry frees its attributes' GPU buffers.
        this.geometries = models.map((model, kind) => {
            const geometry = model.clone()
            geometry.name = `${model.name || 'model'}-indirect-${kind}`
            geometry.setIndirect(this.buffers.args, kind * INDIRECT_ARGS * 4)
            return geometry
        })
    }

    /** Instances in play: the first `count` of the buffers. */
    get count(): number {
        return this.#count
    }

    set count(value: number) {
        this.#count = Math.max(0, Math.min(this.buffers.capacity, Math.floor(value)))
    }

    /** The culling camera's six planes, 24 numbers as `extractPlanes` in core writes them. */
    setPlanes(planes: Float32Array): void {
        this.buffers.planes.forEach((plane, p) => {
            plane.value.set(planes[p * 4] ?? 0, planes[p * 4 + 1] ?? 0, planes[p * 4 + 2] ?? 0, planes[p * 4 + 3] ?? 0)
        })
    }

    /** Upload instance data written into `buffers.spheres` and `buffers.transforms`. */
    commitInstances(): void {
        this.buffers.spheres.needsUpdate = true
        this.buffers.transforms.needsUpdate = true
    }

    /**
     * Routed mode: build the cull for a depth pyramid of this shape, or with no occlusion test for null. A new
     * size of depth target needs a new kernel, as in E2.5.
     */
    setPyramid(shape: PyramidShape | null): void {
        const routing = this.#routing
        if (routing === null || this.route === null || this.stats === null) {
            return
        }
        this.#routed?.dispose()
        this.#routed = createRoutedCull(this.buffers, routing, this.route, this.stats, shape)
    }

    /** The dispatches: reset the counts, then test, append and count every instance in play. */
    cull(renderer: WebGPURenderer): void {
        const { reset } = this.buffers
        const cull = this.#routed ?? this.buffers.cull
        cull.count = this.#count
        const zero = this.#zeroStats
        if (zero === null) {
            void renderer.compute(this.#count > 0 ? [reset, cull] : [reset])
        } else {
            void renderer.compute(this.#count > 0 ? [reset, zero, cull] : [reset, zero])
        }
    }

    /** Routed mode: the four counters (`ROUTE_OUTSIDE` ...), read back a frame or so late. */
    async readStats(renderer: WebGPURenderer): Promise<Uint32Array> {
        if (this.stats === null) {
            return new Uint32Array(4)
        }
        return new Uint32Array(await renderer.getArrayBufferAsync(this.stats))
    }

    /**
     * The CPU path: `lists[k]` holds kind k's survivors in its first `counts[k]` entries. They are copied into the
     * same buffers the GPU path writes and uploaded, a few bytes per survivor, and the draws do not change.
     */
    writeFromCpu(lists: readonly Uint32Array[], counts: ArrayLike<number>): void {
        const { visible, args, perKind } = this.buffers
        const listArray = visible.array
        const argsArray = args.array
        visible.clearUpdateRanges()
        args.clearUpdateRanges()
        lists.forEach((list, kind) => {
            const n = Math.min(counts[kind] ?? 0, perKind)
            if (listArray instanceof Uint32Array) {
                listArray.set(list.subarray(0, n), kind * perKind)
            }
            visible.addUpdateRange(kind * perKind, Math.max(1, n))
            const at = kind * INDIRECT_ARGS
            argsArray[at] = this.geometries[kind]?.index?.count ?? 0
            argsArray[at + 1] = n
            argsArray[at + 2] = 0
            argsArray[at + 3] = 0
            argsArray[at + 4] = 0
        })
        args.addUpdateRange(0, argsArray.length)
        visible.needsUpdate = true
        args.needsUpdate = true
    }

    /** Each kind's drawn count, read back from the indirect arguments. Resolves a frame or so later. */
    async readCounts(renderer: WebGPURenderer): Promise<number[]> {
        const data = new Uint32Array(await renderer.getArrayBufferAsync(this.buffers.args))
        return this.geometries.map((_, kind) => data[kind * INDIRECT_ARGS + 1] ?? 0)
    }

    /** The compacted lists, read back: kind k's survivors are `list[k * perKind ...]`. For checks, not per frame. */
    async readVisible(renderer: WebGPURenderer): Promise<Uint32Array> {
        return new Uint32Array(await renderer.getArrayBufferAsync(this.buffers.visible))
    }

    dispose(): void {
        for (const geometry of this.geometries) {
            geometry.dispose()
        }
        this.buffers.reset.dispose()
        this.buffers.cull.dispose()
        this.#routed?.dispose()
        this.#zeroStats?.dispose()
    }
}

/** One thread: zero four counters. */
function zeroKernel(stats: StorageBufferAttribute): ComputeNode {
    const counters = storage(stats, 'uint', 4).toAtomic()
    return Fn(() => {
        for (let i = 0; i < 4; i++) {
            atomicStore(counters.element(i), uint(0))
        }
    })().compute(1)
}
