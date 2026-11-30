import assert from 'node:assert/strict'
import { test } from 'node:test'

import { createRng, streetCenterX, streetCenterZ, townLayout } from '@cutaway/core'

import { StreetWalker } from './autopilot.ts'

const layout = townLayout(50_000)

function onAStreet(x: number, z: number): boolean {
    for (let c = 0; c < layout.blocksX - 1; c++) {
        if (Math.abs(x - streetCenterX(layout, c)) < 1e-3) {
            return true
        }
    }
    for (let r = 0; r < layout.blocksZ - 1; r++) {
        if (Math.abs(z - streetCenterZ(layout, r)) < 1e-3) {
            return true
        }
    }
    return false
}

test('the walker stays on street centre lines, inside the town, for ten minutes', () => {
    const walker = new StreetWalker(layout, createRng(1))
    const halfW = (layout.blocksX * layout.pitchX) / 2
    const halfD = (layout.blocksZ * layout.pitchZ) / 2
    let travelled = 0
    for (let i = 0; i < 36_000; i++) {
        const beforeX = walker.x
        const beforeZ = walker.z
        walker.step(1 / 60)
        travelled += Math.abs(walker.x - beforeX) + Math.abs(walker.z - beforeZ)
        assert.ok(onAStreet(walker.x, walker.z), `step ${i}: ${walker.x}, ${walker.z}`)
        assert.ok(Math.abs(walker.x) < halfW && Math.abs(walker.z) < halfD)
    }
    assert.ok(travelled > 500, 'and it keeps moving')
})

test('the same seed walks the same route', () => {
    const a = new StreetWalker(layout, createRng(4))
    const b = new StreetWalker(layout, createRng(4))
    for (let i = 0; i < 5000; i++) {
        a.step(1 / 60)
        b.step(1 / 60)
    }
    assert.deepEqual([a.x, a.z, a.yawRad], [b.x, b.z, b.yawRad])
})
