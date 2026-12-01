import {
    Fn,
    If,
    atomicAdd,
    atomicLoad,
    atomicStore,
    float,
    instanceIndex,
    positionGeometry,
    storage,
    uint,
    vec3,
    vec4,
} from 'three/tsl'
import { IndirectStorageBufferAttribute, MeshBasicNodeMaterial, StorageBufferAttribute } from 'three/webgpu'
import type { ComputeNode } from 'three/webgpu'

/** An object passes the probes' stand-in for a culling test when its number is not a multiple of this. */
export const PROBE_REJECT_EVERY = 3

/**
 * The compute half of the GPU-driven path (docs/ARCHITECTURE.md), at its smallest: every object is "tested",
 * survivors are appended to a list through an atomic counter, and nothing here ever touches the CPU.
 */
export function createCompactionProbe(count: number) {
    const counter = new StorageBufferAttribute(new Uint32Array(1), 1)
    const visible = new StorageBufferAttribute(new Uint32Array(count), 1)
    const counterAtomic = storage(counter, 'uint', 1).toAtomic()
    const visibleWrite = storage(visible, 'uint', count)

    const reset: ComputeNode = Fn(() => {
        atomicStore(counterAtomic.element(0), uint(0))
    })().compute(1)

    const compact: ComputeNode = Fn(() => {
        If(instanceIndex.mod(uint(PROBE_REJECT_EVERY)).notEqual(uint(0)), () => {
            // atomicAdd returns the value before the add: this survivor's place in the list.
            const at = atomicAdd(counterAtomic.element(0), uint(1))
            visibleWrite.element(at).assign(instanceIndex)
        })
    })().compute(count)

    return { counter, visible, counterAtomic, reset, compact }
}

/**
 * The draw half: a compute pass copies the survivor count into indirect draw arguments, and one indirect draw
 * puts a quad in column `visible[n]` of a strip `count` columns wide. A column whose object was rejected stays
 * the clear colour, so the picture read back says whether the GPU drew exactly the survivors.
 */
export function createIndirectProbe(count: number, verticesPerInstance: number) {
    const compaction = createCompactionProbe(count)
    const args = new IndirectStorageBufferAttribute(new Uint32Array(4), 4)
    const argsWrite = storage(args, 'uint', 4)

    const writeArgs: ComputeNode = Fn(() => {
        // vertexCount, instanceCount, firstVertex, firstInstance
        argsWrite.element(0).assign(uint(verticesPerInstance))
        argsWrite.element(1).assign(atomicLoad(compaction.counterAtomic.element(0)))
        argsWrite.element(2).assign(uint(0))
        argsWrite.element(3).assign(uint(0))
    })().compute(1)

    const material = new MeshBasicNodeMaterial()
    const column = storage(compaction.visible, 'uint', count).toReadOnly().element(instanceIndex).toFloat()
    // The quad spans -0.5..0.5; the camera sees x from 0 to `count` and y from -0.5 to 0.5.
    material.positionNode = vec3(positionGeometry.x.add(column).add(0.5), positionGeometry.y, 0)
    material.colorNode = vec4(float(1), float(1), float(1), 1)
    material.fog = false

    return { ...compaction, args, writeArgs, material }
}
