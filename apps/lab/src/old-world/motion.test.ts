import assert from 'node:assert/strict'
import { test } from 'node:test'

import { Rig, impact, period, parries, swingTime } from './motion.ts'

function joint(rig: Rig, bone: number, x: number, y: number, z: number) {
    return [0, 4, 8].map((row) => {
        const a = rig.offset + 12 * bone + row
        const d = rig.data
        return x * (d[a] ?? 0) + y * (d[a + 1] ?? 0) + z * (d[a + 2] ?? 0) + (d[a + 3] ?? 0)
    })
}
test('At impact both blades meet over the midpoint, with the defender changing each beat', () => {
    const rig = new Rig()
    for (const tool of [4, 6]) {
        rig.pose(0, 0, 0, tool, impact)
        const [x = 0, y = 0, z = 0] = joint(rig, 13, 0.28, 0.79 - 0.523, 0.092)
        assert.ok(Math.hypot(x, y - 1.35, z - 1) < 0.025)
    }
    assert.equal(swingTime(0.32, 16), swingTime(0.32, 22))
    assert.equal(parries(0.32, 22), true)
    assert.equal(parries(0.32 + period, 16), true)
    assert.notEqual(swingTime(0.32, 4), swingTime(0.32, 10))
})
test('The hands stay on each shaft through contact, hit stop and recoil', () => {
    const rig = new Rig()
    for (const tool of [1, 2, 5]) {
        for (let f = 0; f <= 40; f++) {
            rig.pose(0, 0, 0, tool, f / 40)
            for (const s of [-1, 1]) {
                const hand = joint(rig, s === 1 ? 11 : 12, s * 0.278, 0.798, 0.095)
                const shaft = joint(rig, 13, 0.28, 0.79 - s * 0.091, 0.092)
                assert.ok(Math.hypot(...hand.map((n, i) => n - (shaft[i] ?? 0))) < 0.034)
            }
        }
    }
    for (const tool of [1, 2, 4, 5, 6]) {
        rig.pose(0, 0, 0, tool, impact)
        const hit = joint(rig, 13, 0.28, 0.14, 0.092)
        rig.pose(0, 0, 0, tool, 0.53)
        assert.deepEqual(hit, joint(rig, 13, 0.28, 0.14, 0.092))
        rig.pose(0, 0, 0, tool, 0.64)
        assert.notDeepEqual(hit, joint(rig, 13, 0.28, 0.14, 0.092))
    }
})
