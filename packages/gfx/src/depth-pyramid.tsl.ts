import type { Matrix4 } from 'three'
import {
    Fn,
    If,
    bool,
    ceil,
    clamp,
    exp2,
    float,
    floor,
    instanceIndex,
    int,
    ivec2,
    log2,
    max,
    min,
    select,
    storage,
    textureLoad,
    uint,
    vec4,
} from 'three/tsl'
import { StorageBufferAttribute } from 'three/webgpu'
import type { ComputeNode, DepthTexture, Node, StorageBufferNode, UniformNode } from 'three/webgpu'

import { pyramidLevels, pyramidTexels } from '@cutaway/core'
import type { PyramidLevel } from '@cutaway/core'

/** `a`, or `last` if `a` is past it. (three's types have no integer `min`.) */
function upTo(a: Node<'int'>, last: number): Node<'int'> {
    return select(a.lessThan(int(last)), a, int(last))
}

/**
 * A depth pyramid (hierarchical Z) in one storage buffer, level after level. Each texel of a level holds the
 * farthest depth of the texels it covers in the level below; level 0 covers the depth texture itself. So one read
 * at the right level says how far back the scene reaches anywhere in a screen rectangle: anything whose nearest
 * point is further than that is hidden.
 *
 * The rule, and a CPU reference that tests and the probe compare against, are in `core/hiz.ts`.
 */
export function createDepthPyramid(depth: DepthTexture, widthPx: number, heightPx: number) {
    const levels = pyramidLevels(widthPx, heightPx)
    const texels = pyramidTexels(levels)
    const buffer = new StorageBufferAttribute(new Float32Array(texels), 1)
    const pyramid = storage(buffer, 'float', texels)

    const passes: ComputeNode[] = levels.map((level, k) => {
        const below = levels[k - 1]
        return Fn(() => {
            const x = instanceIndex.mod(uint(level.width)).toInt()
            const y = instanceIndex.div(uint(level.width)).toInt()
            const farthest = float(0).toVar()
            for (let dy = 0; dy < 3; dy++) {
                for (let dx = 0; dx < 3; dx++) {
                    if (below === undefined) {
                        // Level 0: straight from the depth texture.
                        const sx = upTo(x.mul(2).add(dx), widthPx - 1)
                        const sy = upTo(y.mul(2).add(dy), heightPx - 1)
                        const d: Node<'float'> = textureLoad(depth, ivec2(sx, sy)).x
                        farthest.assign(max(farthest, d))
                    } else {
                        const sx = upTo(x.mul(2).add(dx), below.width - 1)
                        const sy = upTo(y.mul(2).add(dy), below.height - 1)
                        const at = sy.mul(below.width).add(sx).add(below.offset).toUint()
                        farthest.assign(max(farthest, pyramid.element(at)))
                    }
                }
            }
            pyramid.element(instanceIndex.add(uint(level.offset))).assign(farthest)
        })().compute(level.width * level.height)
    })

    return { buffer, levels, passes, texels }
}

export type DepthPyramidBuffers = ReturnType<typeof createDepthPyramid>

/** `a` if it is below `last`, else `last`, for a `last` known only on the GPU. */
function upToNode(a: Node<'int'>, last: Node<'int'>): Node<'int'> {
    return select(a.lessThan(last), a, last)
}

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
 * The occlusion test of E2.5's `technique.ts`, emitted inline into a kernel (E2.5's and the capstone's culler): true
 * when the sphere is behind what the pyramid holds, seen with `vp`. The three steps are the same, line for line.
 */
export function occludedBy(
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
        const tx0 = upToNode(floor(x0.div(size)).toInt(), width.sub(1))
        const tx1 = upToNode(floor(x1.div(size)).toInt(), width.sub(1))
        const ty0 = upToNode(floor(y0.div(size)).toInt(), height.sub(1))
        const ty1 = upToNode(floor(y1.div(size)).toInt(), height.sub(1))
        const read = (tx: Node<'int'>, ty: Node<'int'>): Node<'float'> =>
            pyramid.element(ty.mul(width).add(tx).add(offset).toUint())
        // 3. The farthest depth in the rectangle; hidden if the sphere's nearest point is beyond it.
        const farthest = max(max(read(tx0, ty0), read(tx1, ty0)), max(read(tx0, ty1), read(tx1, ty1)))
        hidden.assign(nearest.greaterThan(farthest))
    })
    return hidden
}
