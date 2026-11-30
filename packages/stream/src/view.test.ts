import assert from 'node:assert/strict'
import { test } from 'node:test'

import { chunkInView } from './view.ts'

test('chunk culling keeps what is ahead and near, and drops what is behind and far', () => {
    const cos = Math.cos(0.7)
    const sin = Math.sin(0.7)
    const view = (dx: number, dz: number): boolean => chunkInView(dx, dz, 0, -1, 60, 17, cos, sin)
    assert.ok(view(0, -40), 'straight ahead')
    assert.ok(view(5, 5), 'underfoot, even though it is behind')
    assert.ok(!view(0, 50), 'behind')
    assert.ok(!view(0, -90), 'beyond the view distance')
    assert.ok(view(30, -40), 'inside the cone')
    assert.ok(!view(60, -10), 'well outside the cone')
    // A chunk whose centre is just outside the cone still overlaps it.
    assert.ok(view(40, -40))
})
