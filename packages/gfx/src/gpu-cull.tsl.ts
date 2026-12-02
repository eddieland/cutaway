import { Vector4 } from 'three'
import { Fn, If, atomicAdd, atomicStore, bool, dot, instanceIndex, select, storage, uint, uniform } from 'three/tsl'
import { IndirectStorageBufferAttribute, StorageBufferAttribute } from 'three/webgpu'
import type { ComputeNode, Node } from 'three/webgpu'

/** u32s in one indexed indirect draw's arguments: indexCount, instanceCount, firstIndex, baseVertex, firstInstance. */
export const INDIRECT_ARGS = 5

/**
 * The GPU-driven path from docs/ARCHITECTURE.md, as buffers and two compute passes:
 *
 *   spheres      vec4 per instance: bounding sphere centre and radius, in world space
 *   transforms   vec4 per instance: where to draw it (x, y, z) and its scale
 *   visible      u32 per instance: the survivors' instance numbers, kind by kind
 *   survived     u32 per instance: 1 if it passed this frame, for anything that wants to show the result
 *   args         five u32 per kind: one indexed indirect draw's arguments
 *
 * Instance i is of kind i mod K, so the count can change without anything being re-sorted. Kind k's survivors
 * are appended to `visible` from `k * perKind`, and its draw's instance count is the atomic counter that hands
 * out those places: the cull pass writes the indirect arguments as a side effect of compacting the list.
 */
function plane() {
    return uniform(new Vector4())
}

export function createGpuCullBuffers(capacity: number, indexCounts: readonly number[]) {
    const kinds = indexCounts.length
    const perKind = Math.ceil(capacity / kinds)
    const spheres = new StorageBufferAttribute(new Float32Array(capacity * 4), 4)
    const transforms = new StorageBufferAttribute(new Float32Array(capacity * 4), 4)
    const visible = new StorageBufferAttribute(new Uint32Array(perKind * kinds), 1)
    const survived = new StorageBufferAttribute(new Uint32Array(capacity), 1)
    const args = new IndirectStorageBufferAttribute(new Uint32Array(kinds * INDIRECT_ARGS), INDIRECT_ARGS)

    /** The culling camera's six planes, inward facing, normalised: p is inside a plane when n·p + d >= 0. */

    const planes = [plane(), plane(), plane(), plane(), plane(), plane()] as const

    const argsAtomic = storage(args, 'uint', kinds * INDIRECT_ARGS).toAtomic()
    const sphereRead = storage(spheres, 'vec4', capacity).toReadOnly()
    const visibleWrite = storage(visible, 'uint', perKind * kinds)
    const survivedWrite = storage(survived, 'uint', capacity)

    // Pass 1, one thread: zero every kind's instance count and set the parts of the arguments that never change.
    const reset: ComputeNode = Fn(() => {
        for (let k = 0; k < kinds; k++) {
            const at = k * INDIRECT_ARGS
            atomicStore(argsAtomic.element(at), uint(indexCounts[k] ?? 0))
            atomicStore(argsAtomic.element(at + 1), uint(0))
            atomicStore(argsAtomic.element(at + 2), uint(0))
            atomicStore(argsAtomic.element(at + 3), uint(0))
            atomicStore(argsAtomic.element(at + 4), uint(0))
        }
    })().compute(1)

    // Pass 2, one thread per instance: the frustum test, then an atomic append into this kind's stretch of the list.
    const cull: ComputeNode = Fn(() => {
        const sphere = sphereRead.element(instanceIndex).toVar()
        // A sphere is outside when its centre is more than a radius behind any one plane.
        let inside: Node<'bool'> = bool(true)
        for (const p of planes) {
            inside = inside.and(dot(p.xyz, sphere.xyz).add(p.w).greaterThanEqual(sphere.w.negate()))
        }
        const passed = inside.toVar()
        survivedWrite.element(instanceIndex).assign(select(passed, uint(1), uint(0)))
        If(passed, () => {
            const kind = instanceIndex.mod(uint(kinds))
            // atomicAdd returns the count before this survivor: its place in the list, and the draw's new count.
            const place = atomicAdd(argsAtomic.element(kind.mul(uint(INDIRECT_ARGS)).add(uint(1))), uint(1))
            visibleWrite.element(kind.mul(uint(perKind)).add(place)).assign(instanceIndex)
        })
    })().compute(capacity)

    return { capacity, kinds, perKind, spheres, transforms, visible, survived, args, planes, reset, cull }
}

export type GpuCullBuffers = ReturnType<typeof createGpuCullBuffers>

/**
 * For a draw of kind `kind`: instance N of the draw is the Nth survivor of that kind. Returns the instance's
 * number and its transform. Read-only storage in the vertex stage, not an instanced vertex attribute.
 */
export function gpuCullLookup(buffers: GpuCullBuffers, kind: number) {
    const visibleRead = storage(buffers.visible, 'uint', buffers.perKind * buffers.kinds).toReadOnly()
    const transformRead = storage(buffers.transforms, 'vec4', buffers.capacity).toReadOnly()
    const id = visibleRead.element(instanceIndex.add(uint(kind * buffers.perKind))).toVar()
    const transform = transformRead.element(id).toVar()
    return { id, position: transform.xyz, scale: transform.w }
}
