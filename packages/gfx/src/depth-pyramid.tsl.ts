import { Fn, float, instanceIndex, int, ivec2, max, select, storage, textureLoad, uint } from 'three/tsl'
import { StorageBufferAttribute } from 'three/webgpu'
import type { ComputeNode, DepthTexture, Node } from 'three/webgpu'

import { pyramidLevels, pyramidTexels } from '@cutaway/core'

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
