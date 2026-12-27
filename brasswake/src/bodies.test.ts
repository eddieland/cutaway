import assert from 'node:assert/strict'
import { test } from 'node:test'

import { builds, measure, unitsPerMeter } from './bodies.ts'
import { crowd } from './life.ts'
import { fabric, patterns } from './materials.ts'
import { Rig, impact, shoulderLadder } from './motion.ts'
import { build } from './world.ts'

const residents = crowd(build()).slice(0, 1200)
const bodies = residents.map((r) => r.body)
const ordered = bodies.toSorted((a, b) => a.height - b.height)
test('The town is reproducible, with stable heads and different skeletons even in the same trade', () => {
    const ratios = bodies.reduce((n, b) => n + b.height / b.head, 0) / bodies.length
    assert.ok(Math.abs(ratios - 7.5) < 0.1)
    assert.ok(bodies.every((b) => Math.abs(b.head / 0.274 - 1) < 0.02))
    assert.ok(bodies.every((b) => b.height / unitsPerMeter > 1.47 && b.height / unitsPerMeter < 2))
    assert.equal(new Set(bodies.map((b) => b.type)).size, builds.length)
    assert.equal(new Set(bodies.map((b) => b.legs / b.height)).size, bodies.length)
    for (const style of [4, 5, 6]) {
        const workers = residents.filter((r) => r.style === style)
        assert.ok(new Set(workers.map((r) => r.body.type)).size >= Math.min(6, workers.length))
        for (const r of workers) {
            assert.deepEqual(r.body, measure(r.body.seed, r.style))
        }
    }
    for (const b of bodies) {
        assert.ok(Math.abs(1.65 + Math.floor(b.distant / 128) / 160 - b.height) < 0.0032)
        assert.ok(Math.abs((b.distant % 128) / 100 - b.shoulder) < 0.0051)
    }
})
test('Neither yarn nor wear produces bright stitches', () => {
    const swatches = patterns()
    for (const layer of [fabric.cloth, fabric.linen]) {
        const start = 128 * 128 * 2 * layer
        for (let i = start; i < start + 128 * 128 * 2; i += 2) {
            assert.ok(Math.abs((swatches[i] ?? 0) - 128) <= 8)
            assert.equal(swatches[i + 1], 0)
        }
    }
})
function joint(rig: Rig, bone: number, x: number, y: number, z: number) {
    const d = rig.data
    return [0, 4, 8].map((offset) => {
        const i = bone * 12 + offset
        return x * (d[i] ?? 0) + y * (d[i + 1] ?? 0) + z * (d[i + 2] ?? 0) + (d[i + 3] ?? 0)
    })
}
test('The extremes meet on the tick, keep hold through falls and sit on the same bench', () => {
    const rig = new Rig()
    for (const body of [ordered.at(0), ordered.at(-1)]) {
        assert.ok(body)
        for (const tool of [4, 6]) {
            rig.count = 0
            rig.pose(0, 0, 0, tool, impact, 0, 0, 0, 0, body)
            const [x = 0, y = 0, z = 0] = joint(rig, 13, 0.28, 0.79 - 0.523, 0.092)
            assert.ok(Math.hypot(x, y - 1.35, z - 1) < 0.025)
        }
        for (const tool of [1, 2, 5]) {
            for (let i = 0; i <= 40; i++) {
                rig.count = 0
                rig.pose(0, 0, 0, tool, i / 40, 0, 0, 0, 0, body)
                rig.fall(i / 40)
                for (const s of [-1, 1]) {
                    const palm = joint(rig, s === 1 ? 11 : 12, s * 0.278, 0.798, 0.095)
                    const shaft = joint(rig, 13, 0.28, 0.79 - s * 0.091, 0.092)
                    assert.ok(Math.hypot(...palm.map((p, k) => p - (shaft[k] ?? 0))) < 0.034)
                }
            }
        }
        rig.count = 0
        rig.pose(0, 0, 0, 0, 0, 0, 0, 0, 4, body)
        assert.ok(Math.abs((joint(rig, 1, 0.102, 0.85, 0)[1] ?? 0) - 0.474) < 0.001)
    }
})

test('The shoulder takes the rail and both wrists stay on it through a loaded turn', () => {
    const rig = new Rig()
    for (const body of [ordered.at(0), ordered.at(-1)]) {
        assert.ok(body)
        for (const step of [-0.445, 0, 0.445]) {
            let last = Infinity
            for (const turn of [-1, 0, 1]) {
                rig.count = 0
                rig.pose(step, -step, step, 0, 0, 0, turn, 1, shoulderLadder, body)
                const rail = (z: number) => joint(rig, 36, 0, 0, z)
                const [front = 0, high = 0] = rail(2)
                const [back = 0, low = 0] = rail(-2)
                assert.ok(high - low > 0.4)
                assert.ok(front - back < last, 'the tips trail the turn')
                last = front - back

                const plate = joint(rig, 28, -0.278 * 0.79, 1.522, 0)
                const pad = joint(rig, 36, 0, -0.123, 0)
                const gap = (pad[1] ?? 0) - (plate[1] ?? 0)
                assert.ok(gap <= 0 && gap > -0.04, 'the leather meets the shoulder plate')
                assert.ok(Math.abs((pad[0] ?? 0) - (plate[0] ?? 0)) < 0.094)
                for (const side of [-1, 1]) {
                    const hand = joint(rig, side === 1 ? 11 : 12, side * 0.278, 0.798, 0.095)
                    const center = rail(side === 1 ? Math.max(0.432, 0.49 * body.arm) : 0.196)
                    const radial = Math.hypot(...hand.map((x, i) => x - (center[i] ?? 0)))
                    assert.ok(radial > 0.07 && radial < 0.09)
                    assert.ok(side * ((hand[1] ?? 0) - (center[1] ?? 0)) < 0)
                }
            }
        }
    }
})
