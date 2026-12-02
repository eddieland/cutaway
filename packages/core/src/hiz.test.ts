import assert from 'node:assert/strict'
import { test } from 'node:test'

import { buildPyramid, pyramidLevels, pyramidTexels } from './hiz.ts'

test('levels halve, rounding up, down to one texel', () => {
    const levels = pyramidLevels(780, 1688)
    assert.deepEqual(
        levels.slice(0, 3).map((l) => [l.width, l.height]),
        [
            [390, 844],
            [195, 422],
            [98, 211],
        ],
    )
    const last = levels.at(-1)
    assert.deepEqual([last?.width, last?.height], [1, 1])
    assert.equal(levels[1]?.offset, 390 * 844)
    assert.equal(pyramidTexels(levels), (last?.offset ?? 0) + 1)
})

test('every texel is at least as far as every depth beneath it', () => {
    const w = 37
    const h = 23
    const depth = new Float32Array(w * h)
    for (let i = 0; i < depth.length; i++) {
        depth[i] = ((i * 7919) % 1000) / 1000
    }
    const levels = pyramidLevels(w, h)
    const pyramid = buildPyramid(depth, w, h)
    // Walk every image texel up the pyramid: the texel covering it at each level must not be nearer.
    for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
            const d = depth[y * w + x] ?? 0
            levels.forEach((level, k) => {
                const tx = Math.min(level.width - 1, x >> (k + 1))
                const ty = Math.min(level.height - 1, y >> (k + 1))
                const covering = pyramid[level.offset + ty * level.width + tx] ?? -1
                assert.ok(covering >= d, `level ${k} texel ${tx},${ty} is ${covering}, nearer than ${d} at ${x},${y}`)
            })
        }
    }
    assert.equal(pyramid[pyramidTexels(levels) - 1], Math.max(...depth))
})
