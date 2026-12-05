import assert from 'node:assert/strict'
import { test } from 'node:test'

import { RAYS_PER_FRAME, traceSize } from './ray-budget.ts'
import type { TraceSize } from './ray-budget.ts'

const size: TraceSize = { widthPx: 0, heightPx: 0 }

test('the budget is the phone’s warm rate times its share of the frame', () => {
    assert.equal(RAYS_PER_FRAME, 740_000)
})

test('a trace never spends more rays than the budget, and keeps the canvas’s shape', () => {
    for (const [width, height] of [
        [880, 1532],
        [1532, 880],
        [960, 540],
        [3840, 2160],
    ] as const) {
        for (const raysPerPixel of [1, 2, 4, 5]) {
            traceSize(width, height, raysPerPixel, RAYS_PER_FRAME, size)
            const rays = size.widthPx * size.heightPx * raysPerPixel
            assert.ok(rays <= RAYS_PER_FRAME, `${width}x${height} at ${raysPerPixel}: ${rays}`)
            assert.ok(size.widthPx <= width && size.heightPx <= height)
            // Within a pixel of the canvas's own proportions.
            assert.ok(Math.abs(size.widthPx / size.heightPx - width / height) < 2 / size.heightPx + 0.01)
            // And not wasteful: a pixel more each way would pass the budget or the canvas.
            const more = (size.widthPx + 1) * (size.heightPx + 1) * raysPerPixel
            assert.ok(more > RAYS_PER_FRAME || size.widthPx === width)
        }
    }
})

test('the sizes D80 gives for the reference phone', () => {
    const at = (raysPerPixel: number): string => {
        traceSize(880, 1532, raysPerPixel, RAYS_PER_FRAME, size)
        return `${size.widthPx}x${size.heightPx}`
    }
    assert.equal(at(1), '651x1135')
    assert.equal(at(2), '461x802')
    assert.equal(at(4), '325x567')
    assert.equal(at(5), '291x507')
    // A desktop canvas is under the budget at one ray a pixel: every pixel is traced.
    traceSize(960, 540, 1, RAYS_PER_FRAME, size)
    assert.deepEqual(size, { widthPx: 960, heightPx: 540 })
    traceSize(960, 540, 5, RAYS_PER_FRAME, size)
    assert.deepEqual(size, { widthPx: 512, heightPx: 288 })
})
