import assert from 'node:assert/strict'
import { test } from 'node:test'

import { extractPlanes, lookAt, mat4, multiply, perspective, sphereInFrustum } from '@cutaway/core'

import {
    CostPlot,
    LANES,
    PATH_CPU,
    PATH_GPU,
    SPACING_M,
    cullOnCpu,
    fieldSide,
    kindShape,
    scatterField,
} from './technique.ts'

const SHAPES = [
    kindShape([-0.1, 0, -0.1], [0.1, 0.18, 0.1], 4),
    kindShape([-0.075, 0, -0.075], [0.075, 0.17, 0.075], 4),
    kindShape([-0.095, 0, -0.1], [0.095, 0.38, 0.1], 4),
]

function field(seed: number, count: number) {
    const spheres = new Float32Array(count * LANES)
    const transforms = new Float32Array(count * LANES)
    scatterField(seed, count, SHAPES, spheres, transforms)
    return { spheres, transforms }
}

function planesLookingAcross(): Float32Array {
    const projection = perspective(mat4(), Math.PI / 3, 16 / 9, 0.5, 60, true)
    const view = lookAt(mat4(), 0, 2, 0, 40, 0, 30)
    return extractPlanes(multiply(mat4(), projection, view), true, new Float32Array(24))
}

test('the same seed gives the same field, and another seed another', () => {
    const a = field(1, 20_000)
    const b = field(1, 20_000)
    assert.deepEqual(a.spheres, b.spheres)
    assert.notDeepEqual(field(2, 20_000).spheres, a.spheres)
})

test('the field is square, one object per cell, in buffer order', () => {
    const count = 40_000
    const side = fieldSide(count)
    assert.equal(side, 200)
    const { transforms } = field(3, count)
    const half = (side * SPACING_M) / 2
    for (const i of [0, 1, side, count - 1]) {
        const column: number = i % side
        const row = Math.floor(i / side)
        const x = transforms[i * LANES]!
        const z = transforms[i * LANES + 2]!
        assert.ok(Math.abs(x - ((column + 0.5) * SPACING_M - half)) <= SPACING_M * 0.3 + 1e-6, `object ${i} x`)
        assert.ok(Math.abs(z - ((row + 0.5) * SPACING_M - half)) <= SPACING_M * 0.3 + 1e-6, `object ${i} z`)
    }
})

test("every sphere holds its model's box, however the model is turned", () => {
    const count = 3000
    const { spheres, transforms } = field(4, count)
    const boxes = [
        [0.1, 0.18, 0.1],
        [0.075, 0.17, 0.075],
        [0.095, 0.38, 0.1],
    ]
    for (let i = 0; i < count; i++) {
        const [hx, hy, hz] = boxes[i % 3]!
        const s = transforms[i * LANES + 3]!
        const r = spheres[i * LANES + 3]!
        // The corner furthest from the sphere's center, at any yaw: the box's half-diagonal in xz and its half height.
        const reach = Math.hypot(Math.hypot(hx!, hz!) * s, (hy! / 2) * s)
        assert.ok(r + 1e-5 >= reach, `object ${i}: radius ${r} short of ${reach}`)
    }
})

test('the CPU path keeps exactly what the frustum test keeps, each in its own kind', () => {
    const count = 60_000
    const { spheres } = field(5, count)
    const planes = planesLookingAcross()
    const lists = [new Uint32Array(count), new Uint32Array(count), new Uint32Array(count)]
    const counts = new Uint32Array(3)
    const survived = new Uint32Array(count)
    const kept = cullOnCpu(planes, spheres, count, lists, counts, survived)

    let expected = 0
    for (let i = 0; i < count; i++) {
        const at = i * LANES
        const inside = sphereInFrustum(planes, spheres[at]!, spheres[at + 1]!, spheres[at + 2]!, spheres[at + 3]!)
        expected += inside ? 1 : 0
        assert.equal(survived[i], inside ? 1 : 0)
    }
    assert.equal(kept, expected)
    assert.ok(kept > 500 && kept < count / 2, `${kept} kept of ${count}`)
    assert.equal(counts[0]! + counts[1]! + counts[2]!, kept)
    for (let kind = 0; kind < 3; kind++) {
        for (let n = 0; n < counts[kind]!; n++) {
            assert.equal(lists[kind]![n]! % 3, kind)
            assert.equal(survived[lists[kind]![n]!], 1)
        }
    }
})

test('a field ten times bigger keeps about the same number in view', () => {
    const planes = planesLookingAcross()
    const keptAt = (count: number): number => {
        const { spheres } = field(6, count)
        const lists = [new Uint32Array(count), new Uint32Array(count), new Uint32Array(count)]
        return cullOnCpu(planes, spheres, count, lists, new Uint32Array(3), new Uint32Array(count))
    }
    const small = keptAt(100_000)
    const large = keptAt(1_000_000)
    assert.ok(Math.abs(large - small) / small < 0.1, `kept ${small} of 100,000 and ${large} of 1,000,000`)
})

test('the plot keeps one point per count and per path', () => {
    const plot = new CostPlot(10_000, 1_000_000)
    plot.add(PATH_GPU, 10_000, 0.02)
    plot.add(PATH_GPU, 10_000, 0.03)
    plot.add(PATH_GPU, 500_000, 0.02)
    plot.add(PATH_CPU, 500_000, 8)
    assert.equal(plot.points(PATH_GPU), 2)
    assert.equal(plot.points(PATH_CPU), 1)
    // The second frame at a count replaces the first, which was cold.
    assert.equal(plot.ms[0][plot.bucketOf(10_000)], Math.fround(0.03))
    assert.equal(plot.ms[1][plot.bucketOf(500_000)], 8)
    plot.clear()
    assert.equal(plot.points(PATH_GPU) + plot.points(PATH_CPU), 0)
})
