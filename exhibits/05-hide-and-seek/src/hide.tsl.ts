import { Matrix4, Vector4 } from 'three'
import {
    Fn,
    If,
    atomicAdd,
    atomicStore,
    bool,
    ceil,
    clamp,
    dot,
    exp2,
    float,
    floor,
    instanceIndex,
    int,
    log2,
    max,
    min,
    select,
    storage,
    uint,
    uniform,
    vec4,
} from 'three/tsl'
import { IndirectStorageBufferAttribute, StorageBufferAttribute } from 'three/webgpu'
import type { ComputeNode, Node, StorageBufferNode, UniformNode } from 'three/webgpu'

import type { PyramidLevel } from '@cutaway/core'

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

/** `a` if it is below `last`, else `last`. (three's types have no integer `min`.) */
function upTo(a: Node<'int'>, last: Node<'int'>): Node<'int'> {
    return select(a.lessThan(last), a, last)
}

/**
 * E05's buffers, which outlive a resize: per object a sphere and a transform, last frame's answer, this frame's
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

/** Where a pyramid lives and how big its source is: what the kernels are built for. */
export interface PyramidShape {
    readonly buffer: StorageBufferAttribute
    readonly levels: readonly PyramidLevel[]
    readonly widthPx: number
    readonly heightPx: number
}

/** One of the levels' numbers, chosen by `k` at run time. */
function pick(levels: readonly PyramidLevel[], k: Node<'int'>, field: (level: PyramidLevel) => number): Node<'int'> {
    let chosen: Node<'int'> = int(field(levels.at(-1) ?? { width: 1, height: 1, offset: 0 }))
    for (let i = levels.length - 2; i >= 0; i--) {
        const level = levels[i]
        if (level !== undefined) {
            chosen = select(k.equal(int(i)), int(field(level)), chosen)
        }
    }
    return chosen
}

/**
 * The occlusion test of `technique.ts`, emitted inline into a kernel: true when the sphere is behind what the
 * pyramid holds, seen with `vp`. The three steps are the same, line for line.
 */
function occludedBy(
    sphere: Node<'vec4'>,
    vp: UniformNode<'mat4', Matrix4>,
    pyramid: StorageBufferNode<'float'>,
    shape: PyramidShape,
): Node<'bool'> {
    const { widthPx, heightPx, levels } = shape
    const minX = float(1e9).toVar()
    const minY = float(1e9).toVar()
    const maxX = float(-1e9).toVar()
    const maxY = float(-1e9).toVar()
    const nearest = float(1e9).toVar()
    const behind = bool(false).toVar()
    // 1. The box round the sphere, corner by corner: a screen rectangle and a nearest depth.
    for (let corner = 0; corner < 8; corner++) {
        const r = sphere.w
        const clip = vp
            .mul(
                vec4(
                    sphere.x.add(corner & 1 ? r : r.negate()),
                    sphere.y.add(corner & 2 ? r : r.negate()),
                    sphere.z.add(corner & 4 ? r : r.negate()),
                    1,
                ),
            )
            .toVar()
        If(clip.w.lessThanEqual(1e-4), () => {
            behind.assign(true)
        })
        const inverseW = float(1).div(max(clip.w, 1e-4))
        const px = clip.x.mul(inverseW).mul(0.5).add(0.5).mul(widthPx)
        const py = float(0.5).sub(clip.y.mul(inverseW).mul(0.5)).mul(heightPx)
        minX.assign(min(minX, px))
        maxX.assign(max(maxX, px))
        minY.assign(min(minY, py))
        maxY.assign(max(maxY, py))
        nearest.assign(min(nearest, clip.z.mul(inverseW)))
    }
    const hidden = bool(false).toVar()
    const x0 = max(minX, 0).toVar()
    const y0 = max(minY, 0).toVar()
    const x1 = min(maxX, widthPx - 1).toVar()
    const y1 = min(maxY, heightPx - 1).toVar()
    If(behind.not().and(x0.lessThanEqual(x1)).and(y0.lessThanEqual(y1)), () => {
        // 2. The level where the rectangle touches at most two texels each way.
        const span = max(max(x1.sub(x0), y1.sub(y0)), 1)
        const k = clamp(ceil(log2(span)).sub(1), 0, levels.length - 1).toVar()
        const size = exp2(k.add(1))
        const ki = k.toInt()
        const width = pick(levels, ki, (l) => l.width).toVar()
        const height = pick(levels, ki, (l) => l.height).toVar()
        const offset = pick(levels, ki, (l) => l.offset).toVar()
        const tx0 = upTo(floor(x0.div(size)).toInt(), width.sub(1))
        const tx1 = upTo(floor(x1.div(size)).toInt(), width.sub(1))
        const ty0 = upTo(floor(y0.div(size)).toInt(), height.sub(1))
        const ty1 = upTo(floor(y1.div(size)).toInt(), height.sub(1))
        const read = (tx: Node<'int'>, ty: Node<'int'>): Node<'float'> =>
            pyramid.element(ty.mul(width).add(tx).add(offset).toUint())
        // 3. The farthest depth in the rectangle; hidden if the sphere's nearest point is beyond it.
        const farthest = max(max(read(tx0, ty0), read(tx1, ty0)), max(read(tx0, ty1), read(tx1, ty1)))
        hidden.assign(nearest.greaterThan(farthest))
    })
    return hidden
}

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
