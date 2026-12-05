import assert from 'node:assert/strict'
import { test } from 'node:test'

import { buildRayTree, createWalkHit, rayCamera, rayTown, walkRay } from '@cutaway/core'
import type { RayTree } from '@cutaway/core'

import { askEveryBox, createAsked, walk } from './technique.ts'
import type { Ray } from './technique.ts'

function treeOf(count: number): RayTree {
    const town = rayTown(1, count)
    return buildRayTree(town.min, town.max, town.count)
}

/** A grid of rays from a rooftop camera, as the exhibit sends them. */
function* rays(across: number, down: number): Generator<Ray> {
    const camera = rayCamera([12, 12, 14], [0, 0, 0], 0.9, across, down)
    const f = Math.fround
    for (let py = 0; py < down; py++) {
        for (let px = 0; px < across; px++) {
            const u = f(f(f(px + 0.5) * f(2 / across)) - 1)
            const v = f(1 - f(f(py + 0.5) * f(2 / down)))
            yield {
                ox: camera.eye[0],
                oy: camera.eye[1],
                oz: camera.eye[2],
                dx: f(f(camera.forward[0] + f(camera.right[0] * u)) + f(camera.up[0] * v)),
                dy: f(f(camera.forward[1] + f(camera.right[1] * u)) + f(camera.up[1] * v)),
                dz: f(f(camera.forward[2] + f(camera.right[2] * u)) + f(camera.up[2] * v)),
            }
        }
    }
}

/** Mean box tests a ray over a grid, by the walk. */
function meanTests(tree: RayTree, maxSteps = 512): { mean: number; cutOff: number } {
    const asked = createAsked()
    let tests = 0
    let count = 0
    let cutOff = 0
    for (const ray of rays(48, 27)) {
        walk(tree, ray, maxSteps, asked)
        tests += asked.tests
        cutOff += asked.cutOff ? 1 : 0
        count += 1
    }
    return { mean: tests / count, cutOff }
}

test('the walk finds the box that asking every box finds', () => {
    const tree = treeOf(2000)
    const byWalk = createAsked()
    const byAll = createAsked()
    let hits = 0
    for (const ray of rays(40, 24)) {
        walk(tree, ray, 512, byWalk)
        askEveryBox(tree, ray, byAll)
        assert.equal(byWalk.box, byAll.box)
        assert.equal(byWalk.t, byAll.t)
        assert.equal(byAll.tests, 2001)
        hits += byWalk.box >= 0 ? 1 : 0
    }
    assert.ok(hits > 500)
})

test("the walk is core's reference walk, step for step", () => {
    const tree = treeOf(5000)
    const asked = createAsked()
    const hit = createWalkHit()
    for (const ray of rays(40, 24)) {
        walk(tree, ray, 512, asked)
        walkRay(tree, ray.ox, ray.oy, ray.oz, ray.dx, ray.dy, ray.dz, 1e9, false, 512, hit)
        assert.equal(asked.tests, hit.tests)
        assert.equal(asked.box, hit.node === -1 ? -1 : tree.box[hit.node])
        assert.equal(asked.cutOff, hit.ranOut)
    }
})

test('a hundred times the boxes costs a ray about twice the tests', () => {
    const small = meanTests(treeOf(1000))
    const large = meanTests(treeOf(100_000))
    // Measured from this rooftop: about 42 tests a ray at 1,000 objects and about 101 at 100,000.
    assert.ok(small.mean > 20 && small.mean < 60, `1,000 objects: ${small.mean}`)
    assert.ok(large.mean > small.mean && large.mean < 130, `100,000 objects: ${large.mean}`)
    assert.ok(large.mean < small.mean * 3, `${small.mean} then ${large.mean}`)
    assert.equal(small.cutOff + large.cutOff, 0)
})

test('a walk given too few steps is cut off and says so', () => {
    const { cutOff } = meanTests(treeOf(5000), 12)
    assert.ok(cutOff > 100, `${cutOff} of 1,296 walks cut off at 12 steps`)
})
