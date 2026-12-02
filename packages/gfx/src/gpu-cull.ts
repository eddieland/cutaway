import type { BufferGeometry } from 'three'
import type { WebGPURenderer } from 'three/webgpu'

import { INDIRECT_ARGS, createGpuCullBuffers } from './gpu-cull.tsl.ts'
import type { GpuCullBuffers } from './gpu-cull.tsl.ts'

/**
 * Frustum culling and compaction on the GPU (docs/ARCHITECTURE.md, "The GPU-driven path"), and the one indirect
 * draw per kind of model that follows it. The CPU's part each frame is six planes and two dispatches; it never
 * learns which instances survived unless it asks (`readCounts`), and then a frame or two late.
 *
 * The same buffers can also be filled by the CPU (`writeFromCpu`), so an exhibit can switch who writes the list
 * and keep everything else, which is the comparison E04 is built on.
 */
export class GpuCuller {
    readonly buffers: GpuCullBuffers
    /** One per kind: the model's own vertices and index, drawn indirectly from this kind's arguments. */
    readonly geometries: readonly BufferGeometry[]
    #count = 0

    constructor(capacity: number, models: readonly BufferGeometry[]) {
        const indexCounts = models.map((model) => model.index?.count ?? 0)
        if (indexCounts.includes(0)) {
            throw new Error('GpuCuller draws indexed geometry only')
        }
        this.buffers = createGpuCullBuffers(capacity, indexCounts)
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

    /** The two dispatches: reset the counts, then test, append and count every instance in play. */
    cull(renderer: WebGPURenderer): void {
        const { reset, cull } = this.buffers
        cull.count = this.#count
        void renderer.compute(this.#count > 0 ? [reset, cull] : [reset])
    }

    /**
     * The CPU path: `lists[k]` holds kind k's survivors in its first `counts[k]` entries. They are copied into the
     * same buffers the GPU path writes and uploaded, a few bytes per survivor, and the draws do not change.
     */
    writeFromCpu(lists: readonly Uint32Array[], counts: readonly number[]): void {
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
    }
}
