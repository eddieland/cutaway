import assert from 'node:assert/strict'
import { test } from 'node:test'

import { builds, measure, unitsPerMeter } from './bodies.ts'
import { crowd } from './life.ts'
import { fabric, patterns } from './materials.ts'
import { Rig, impact } from './motion.ts'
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
test('The extremes meet on the beat, keep hold through falls and sit on the same bench', () => {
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
