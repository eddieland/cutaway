import { Matrix4, Vector4 } from 'three'
import { Fn, If, atomicAdd, atomicStore, bool, dot, instanceIndex, select, storage, uint, uniform } from 'three/tsl'
import { IndirectStorageBufferAttribute, StorageBufferAttribute } from 'three/webgpu'
import type { ComputeNode, Node } from 'three/webgpu'

import { occludedBy } from '@cutaway/gfx'
import type { PyramidShape } from '@cutaway/gfx'

/** Draws per phase: one per kind (buildings, and two kinds of prop). */
export const KINDS = 3
/** Indexed indirect arguments: indexCount, instanceCount, firstIndex, baseVertex, firstInstance. */
const ARGS = 5
/** Most ghosts drawn at once. The rest are still counted. */
export const GHOST_CAP = 30_000
/** Vertices in a box's twelve edges. */
export const GHOST_VERTICES = 24
/** The read-back counters, in order. */
export const STAT_IN_VIEW = 0
export const STAT_OCCLUDED = 1
export const STAT_LATE = 2

function plane() {
    return uniform(new Vector4())
}

/**
 * E2.5's buffers, which outlive a resize: per object a sphere and a transform, last frame's answer, this frame's
 * "drawn"; a list per kind and phase; the indirect arguments; the ghosts; and three counters read back for the HUD.
 */
export function createHideBuffers(capacity: number, buildings: number, indexCounts: readonly number[]) {
    const spheres = new StorageBufferAttribute(new Float32Array(capacity * 4), 4)
    const transforms = new StorageBufferAttribute(new Float32Array(capacity * 4), 4)
    const visibleLast = new StorageBufferAttribute(new Uint32Array(capacity), 1)
    const drawn = new StorageBufferAttribute(new Uint32Array(capacity), 1)
    // Two phases of three kinds: six stretches of the list, each as long as everything.
    const lists = new StorageBufferAttribute(new Uint32Array(capacity * KINDS * 2), 1)
    const args = new IndirectStorageBufferAttribute(new Uint32Array(KINDS * 2 * ARGS), ARGS)
    const ghostArgs = new IndirectStorageBufferAttribute(new Uint32Array(4), 4)
    const ghosts = new StorageBufferAttribute(new Uint32Array(GHOST_CAP), 1)
    const stats = new StorageBufferAttribute(new Uint32Array(4), 1)
    const planes = [plane(), plane(), plane(), plane(), plane(), plane()] as const
    const vpNow = uniform(new Matrix4())
    /** The camera the pyramid was last built with: one-phase tests against it. */
    const vpLast = uniform(new Matrix4())
    return {
        capacity,
        buildings,
        indexCounts,
        spheres,
        transforms,
        visibleLast,
        drawn,
        lists,
        args,
        ghostArgs,
        ghosts,
        stats,
        planes,
        vpNow,
        vpLast,
    }
}

export type HideBuffers = ReturnType<typeof createHideBuffers>

/**
 * The kernels, built for one size of depth target (a resize builds them again):
 *
 *   reset          zero every count
 *   firstTwoPhase  draw what was visible last frame and is in the frustum
 *   firstOnePhase  test against last frame's pyramid with last frame's camera; draw what passes
 *   firstNoTest    draw everything in the frustum
 *   second         two-phase only: test against this frame's pyramid; draw what passes and was not drawn
 *   settle         every mode: count what is visible now but was not drawn ("a frame late"), and remember what
 *                  is visible for the next frame
 */
export function createHideKernels(buffers: HideBuffers, shape: PyramidShape) {
    const { capacity, buildings, indexCounts, planes, vpNow, vpLast } = buffers
    const sphereRead = storage(buffers.spheres, 'vec4', capacity).toReadOnly()
    const visibleLast = storage(buffers.visibleLast, 'uint', capacity)
    const drawn = storage(buffers.drawn, 'uint', capacity)
    const lists = storage(buffers.lists, 'uint', capacity * KINDS * 2)
    const args = storage(buffers.args, 'uint', KINDS * 2 * ARGS).toAtomic()
    const ghostArgs = storage(buffers.ghostArgs, 'uint', 4).toAtomic()
    const ghosts = storage(buffers.ghosts, 'uint', GHOST_CAP)
    const stats = storage(buffers.stats, 'uint', 4).toAtomic()
    const pyramid = storage(shape.buffer, 'float', shape.buffer.count).toReadOnly()

    const kindOf = (i: Node<'uint'>): Node<'uint'> =>
        select(i.lessThan(uint(buildings)), uint(0), uint(1).add(i.sub(uint(buildings)).mod(uint(KINDS - 1))))
    const inFrustum = (s: Node<'vec4'>): Node<'bool'> => {
        let inside: Node<'bool'> = bool(true)
        for (const p of planes) {
            inside = inside.and(dot(p.xyz, s.xyz).add(p.w).greaterThanEqual(s.w.negate()))
        }
        return inside
    }
    const append = (phase: number, i: Node<'uint'>): void => {
        const region = kindOf(i).add(uint(phase * KINDS))
        const place = atomicAdd(args.element(region.mul(uint(ARGS)).add(uint(1))), uint(1))
        lists.element(region.mul(uint(capacity)).add(place)).assign(i)
    }
    const ghost = (i: Node<'uint'>): void => {
        const place = atomicAdd(ghostArgs.element(1), uint(1))
        If(place.lessThan(uint(GHOST_CAP)), () => {
            ghosts.element(place).assign(i)
        })
    }

    const reset: ComputeNode = Fn(() => {
        for (let region = 0; region < KINDS * 2; region++) {
            const at = region * ARGS
            atomicStore(args.element(at), uint(indexCounts[region % KINDS] ?? 0))
            for (let j = 1; j < ARGS; j++) {
                atomicStore(args.element(at + j), uint(0))
            }
        }
        atomicStore(ghostArgs.element(0), uint(GHOST_VERTICES))
        for (let j = 1; j < 4; j++) {
            atomicStore(ghostArgs.element(j), uint(0))
            atomicStore(stats.element(j - 1), uint(0))
        }
    })().compute(1)

    const firstTwoPhase: ComputeNode = Fn(() => {
        const s = sphereRead.element(instanceIndex).toVar()
        const draw = inFrustum(s)
            .and(visibleLast.element(instanceIndex).equal(uint(1)))
            .toVar()
        drawn.element(instanceIndex).assign(select(draw, uint(1), uint(0)))
        If(draw, () => append(0, instanceIndex))
    })().compute(capacity)

    const firstOnePhase: ComputeNode = Fn(() => {
        const s = sphereRead.element(instanceIndex).toVar()
        const inside = inFrustum(s).toVar()
        const hidden = bool(false).toVar()
        If(inside, () => {
            atomicAdd(stats.element(STAT_IN_VIEW), uint(1))
            hidden.assign(occludedBy(s, vpLast, pyramid, shape))
        })
        const draw = inside.and(hidden.not()).toVar()
        drawn.element(instanceIndex).assign(select(draw, uint(1), uint(0)))
        If(draw, () => append(0, instanceIndex))
        If(hidden, () => {
            atomicAdd(stats.element(STAT_OCCLUDED), uint(1))
            ghost(instanceIndex)
        })
    })().compute(capacity)

    const firstNoTest: ComputeNode = Fn(() => {
        const s = sphereRead.element(instanceIndex).toVar()
        const draw = inFrustum(s).toVar()
        drawn.element(instanceIndex).assign(select(draw, uint(1), uint(0)))
        If(draw, () => {
            atomicAdd(stats.element(STAT_IN_VIEW), uint(1))
            append(0, instanceIndex)
        })
    })().compute(capacity)

    const second: ComputeNode = Fn(() => {
        const s = sphereRead.element(instanceIndex).toVar()
        If(inFrustum(s), () => {
            atomicAdd(stats.element(STAT_IN_VIEW), uint(1))
            const hidden = occludedBy(s, vpNow, pyramid, shape)
            If(hidden, () => {
                atomicAdd(stats.element(STAT_OCCLUDED), uint(1))
                ghost(instanceIndex)
            })
            If(hidden.not().and(drawn.element(instanceIndex).equal(uint(0))), () => {
                drawn.element(instanceIndex).assign(uint(1))
                append(1, instanceIndex)
            })
        })
    })().compute(capacity)

    const settle: ComputeNode = Fn(() => {
        const s = sphereRead.element(instanceIndex).toVar()
        const visible = bool(false).toVar()
        If(inFrustum(s), () => {
            visible.assign(occludedBy(s, vpNow, pyramid, shape).not())
        })
        If(visible.and(drawn.element(instanceIndex).equal(uint(0))), () => {
            atomicAdd(stats.element(STAT_LATE), uint(1))
        })
        visibleLast.element(instanceIndex).assign(select(visible, uint(1), uint(0)))
    })().compute(capacity)

    return { reset, firstTwoPhase, firstOnePhase, firstNoTest, second, settle }
}

export type HideKernels = ReturnType<typeof createHideKernels>
