import { Matrix4, Vector3, Vector4 } from 'three'
import {
    Fn,
    If,
    atomicAdd,
    atomicStore,
    bool,
    dot,
    float,
    instanceIndex,
    length,
    max,
    select,
    storage,
    uint,
    uniform,
} from 'three/tsl'
import { IndirectStorageBufferAttribute, StorageBufferAttribute } from 'three/webgpu'
import type { ComputeNode, Node } from 'three/webgpu'

import { occludedBy } from './depth-pyramid.tsl.ts'
import type { PyramidShape } from './depth-pyramid.tsl.ts'

/** u32s in one indexed indirect draw's arguments: indexCount, instanceCount, firstIndex, baseVertex, firstInstance. */
export const INDIRECT_ARGS = 5

/**
 * The GPU-driven path from docs/ARCHITECTURE.md, as buffers and two compute passes:
 *
 *   spheres      vec4 per instance: bounding sphere center and radius, in world space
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

export function createGpuCullBuffers(
    capacity: number,
    indexCounts: readonly number[],
    perKind = Math.ceil(capacity / indexCounts.length),
) {
    const kinds = indexCounts.length
    const spheres = new StorageBufferAttribute(new Float32Array(capacity * 4), 4)
    const transforms = new StorageBufferAttribute(new Float32Array(capacity * 4), 4)
    const visible = new StorageBufferAttribute(new Uint32Array(perKind * kinds), 1)
    const survived = new StorageBufferAttribute(new Uint32Array(capacity), 1)
    const args = new IndirectStorageBufferAttribute(new Uint32Array(kinds * INDIRECT_ARGS), INDIRECT_ARGS)

    /** The culling camera's six planes, inward facing, normalized: p is inside a plane when n·p + d >= 0. */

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
        // A sphere is outside when its center is more than a radius behind any one plane.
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

/** Counters the routed cull keeps, in this order, for the HUD: why each instance was or was not drawn. */
export const ROUTE_OUTSIDE = 0
export const ROUTE_OCCLUDED = 1
export const ROUTE_TOO_SMALL = 2
export const ROUTE_DRAWN = 3

/**
 * Routing, for the capstone: every instance is one object, and the cull decides which draw it joins.
 *
 *   levelErrorsM   the error in meters of each level of the model, finest first. A survivor joins the coarsest
 *                  level whose error, projected to pixels, is within `allowedPx` (E2.6's rule, `core/lod.ts`); one
 *                  smaller than `allowedPx` altogether is dropped, as E2.6 drops what is tiny.
 *   ghosts         occlusion's rejects go to one more draw after the levels, so they can be shown.
 */
export interface GpuCullRouting {
    readonly levelErrorsM: readonly number[]
    readonly ghosts: boolean
}

/** What a routed cull reads besides the planes. Switches are 1 for on, so the capstone can break each test. */
export function createRouteUniforms() {
    return {
        cameraPosition: uniform(new Vector3()),
        /** The culling camera's view-projection, for the occlusion test. */
        viewProjection: uniform(new Matrix4()),
        pxPerRadian: uniform(1000),
        allowedPx: uniform(1),
        /** x: frustum test, y: occlusion test, z: level of detail. */
        tests: uniform(new Vector4(1, 1, 1, 0)),
    }
}
export type RouteUniforms = ReturnType<typeof createRouteUniforms>

/**
 * The routed cull kernel, one thread per instance: the frustum (E2.4), then size and level (E2.6), then the depth
 * pyramid (E2.5), each counted. Built for one pyramid shape; null builds it without the occlusion test.
 */
export function createRoutedCull(
    buffers: GpuCullBuffers,
    routing: GpuCullRouting,
    route: RouteUniforms,
    stats: StorageBufferAttribute,
    shape: PyramidShape | null,
): ComputeNode {
    const { capacity, kinds, perKind } = buffers
    const levels = routing.levelErrorsM.length
    const argsAtomic = storage(buffers.args, 'uint', kinds * INDIRECT_ARGS).toAtomic()
    const sphereRead = storage(buffers.spheres, 'vec4', capacity).toReadOnly()
    const visibleWrite = storage(buffers.visible, 'uint', perKind * kinds)
    const survivedWrite = storage(buffers.survived, 'uint', capacity)
    const statsAtomic = storage(stats, 'uint', 4).toAtomic()
    const pyramid = shape === null ? null : storage(shape.buffer, 'float', shape.buffer.count).toReadOnly()
    const append = (kind: Node<'uint'>, id: Node<'uint'>): void => {
        const place = atomicAdd(argsAtomic.element(kind.mul(uint(INDIRECT_ARGS)).add(uint(1))), uint(1))
        visibleWrite.element(kind.mul(uint(perKind)).add(place)).assign(id)
    }
    const count = (which: number): void => {
        atomicAdd(statsAtomic.element(which), uint(1))
    }
    return Fn(() => {
        const sphere = sphereRead.element(instanceIndex).toVar()
        let inside: Node<'bool'> = bool(true)
        for (const p of buffers.planes) {
            inside = inside.and(dot(p.xyz, sphere.xyz).add(p.w).greaterThanEqual(sphere.w.negate()))
        }
        const seen = inside.or(route.tests.x.lessThan(0.5)).toVar()
        const drawn = bool(false).toVar()
        If(seen.not(), () => count(ROUTE_OUTSIDE))
        If(seen, () => {
            const lod = route.tests.z.greaterThan(0.5)
            // Pixels per meter at this distance: what an error in meters looks like on screen.
            const pxPerM = route.pxPerRadian.div(max(length(sphere.xyz.sub(route.cameraPosition)), 0.001)).toVar()
            const tiny = lod.and(sphere.w.mul(2).mul(pxPerM).lessThanEqual(route.allowedPx)).toVar()
            If(tiny, () => count(ROUTE_TOO_SMALL))
            If(tiny.not(), () => {
                const hidden =
                    pyramid === null || shape === null
                        ? bool(false)
                        : route.tests.y.greaterThan(0.5).and(occludedBy(sphere, route.viewProjection, pyramid, shape))
                const behind = hidden.toVar()
                If(behind, () => {
                    count(ROUTE_OCCLUDED)
                    if (routing.ghosts) {
                        append(uint(levels), instanceIndex)
                    }
                })
                If(behind.not(), () => {
                    // The coarsest level whose error still fits, as core/lod.ts picks it (errors only grow).
                    let level: Node<'uint'> = uint(0)
                    for (let l = 1; l < levels; l++) {
                        const fits = lod.and(
                            float(routing.levelErrorsM[l] ?? 0)
                                .mul(pxPerM)
                                .lessThanEqual(route.allowedPx),
                        )
                        level = select(fits, uint(l), level)
                    }
                    append(level, instanceIndex)
                    count(ROUTE_DRAWN)
                    drawn.assign(true)
                })
            })
        })
        survivedWrite.element(instanceIndex).assign(select(drawn, uint(1), uint(0)))
    })().compute(capacity)
}
