import assert from 'node:assert/strict'
import { test } from 'node:test'

import { layoutStack, planFrame, rulerStepMs, stackScale } from './technique.ts'

test('the full frame is four passes, and each reads only what an earlier one wrote', () => {
    const plan = planFrame({ shadows: true, post: true })
    assert.deepEqual(
        plan.map((pass) => pass.name),
        ['shadow', 'scene', 'bloom', 'composite'],
    )
    const written = new Set(['world'])
    for (const pass of plan) {
        for (const input of pass.reads) {
            assert.ok(written.has(input), `${pass.name} reads ${input} before anything wrote it`)
        }
        written.add(pass.writes)
    }
    assert.equal(plan.at(-1)?.writes, 'screen')
    assert.equal(
        plan.reduce((sum, pass) => sum + pass.gpuPasses, 0),
        6,
    )
})

test('shadows off removes the shadow pass and the scene stops reading its map', () => {
    const plan = planFrame({ shadows: false, post: true })
    assert.deepEqual(
        plan.map((pass) => pass.name),
        ['scene', 'bloom', 'composite'],
    )
    assert.deepEqual(plan[0]?.reads, ['world'])
})

test('post off: the scene is the last pass and draws to the screen', () => {
    const plan = planFrame({ shadows: true, post: false })
    assert.deepEqual(
        plan.map((pass) => [pass.name, pass.writes]),
        [
            ['shadow', 'shadow map'],
            ['scene', 'screen'],
        ],
    )
    assert.equal(planFrame({ shadows: false, post: false }).length, 1)
})

test('the stack ends at zero and each gap behind a layer is its own milliseconds', () => {
    const out = new Float64Array(4)
    const total = layoutStack([0.5, 2, 1, 0.5], 4, 2, out)
    assert.equal(total, 4)
    assert.deepEqual([...out], [-7, -3, -1, 0])
    // The gap behind layer i is ms[i] in metres: scene (2 ms at 2 m/ms) sits 4 m in front of the shadow map.
    assert.equal((out[1] ?? 0) - (out[0] ?? 0), 4)
})

test('a pass that takes no time stands on the one before it', () => {
    const out = new Float64Array(3)
    layoutStack([1, 0, 1], 3, 1, out)
    assert.equal(out[0], out[1])
})

test('the stack fills the same length on a fast device and a slow one, down to a floor', () => {
    const length = 4
    assert.equal(stackScale(2, length) * 2, length)
    assert.equal(stackScale(2000, length) * 2000, length)
    // A nearly free frame is drawn nearly empty rather than stretched to fill the view.
    assert.ok(stackScale(0.01, length) * 0.01 < 0.1)
})

test('ruler ticks are 1, 2 or 5 times a power of ten, and never too many', () => {
    assert.equal(rulerStepMs(2.4), 0.2)
    assert.equal(rulerStepMs(16.7), 2)
    assert.equal(rulerStepMs(1800), 200)
    for (const total of [0.05, 0.9, 3, 47, 999]) {
        assert.ok(total / rulerStepMs(total) <= 12, String(total))
    }
})
