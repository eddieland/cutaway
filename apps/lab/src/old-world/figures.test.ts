import assert from 'node:assert/strict'
import { test } from 'node:test'

import { figure, pose } from './actors.ts'
import { outfits } from './clothes.ts'
import { outline } from './distance.ts'
import { crowd } from './life.ts'
import { fabric } from './materials.ts'
import { Rig } from './motion.ts'
import { detailAt } from './wardrobe.ts'
import { build } from './world.ts'

test('The starting crowd has no duplicate combinations of head, garment and dyes', () => {
    const people = crowd(build()).slice(0, 1200)
    const keys = new Set(people.map((p, i) => [(i + 1) % 4, p.style, p.coat, p.pants, p.hair, p.skin].join('/')))
    assert.equal(keys.size, 1200)
    for (const trade of [4, 5, 6]) {
        assert.ok(people.some((p) => p.style === trade))
    }
})

test('The three cuts keep their triangle budgets and their hinge rows', () => {
    for (const style of outfits.keys()) {
        const close = figure(style, true)
        const street = figure(style)
        const far = outline(style, true)
        assert.ok(far.indices.length <= 60 * 3)
        assert.ok(street.indices.length <= 330 * 3)
        assert.ok(close.indices.length <= 1800 * 3)
        for (const mesh of [street, close, far]) {
            assert.ok(mesh.vertices.every(Number.isFinite))
            assert.ok(mesh.indices.every((i) => i >= 0 && i * 9 < mesh.vertices.length))
            const joints = new Set<number>()
            for (let i = 0; i < mesh.vertices.length; i += 9) {
                const code = mesh.vertices[i + 8] ?? 0
                const joint = Math.floor(code / 32)
                joints.add(joint)
                if (mesh === close && style === 1 && (joint === 3 || joint === 4)) {
                    assert.equal(code % 32, fabric.cloth)
                }
            }
            if (mesh === far) {
                continue
            }
            for (let j = 23; j <= 30; ++j) {
                if ((style === 1 || style === 4) && j < 27) {
                    continue
                }
                assert.ok(joints.has(j), `${outfits[style]} missing joint ${j}`)
            }
        }
    }
})

function checkJoints(rig: Rig) {
    for (const side of [0, 1]) {
        for (const [target, a, b, t] of [
            [23 + side, 0, 1 + side, 0.54],
            [25 + side, 1 + side, 7 + side, 0.5],
            [27 + side, 0, 3 + side, 0.62],
            [29 + side, 3 + side, 9 + side, 0.5],
        ] as const) {
            for (let k = 0; k < 12; k++) {
                const value = (j: number) => rig.data[j * 12 + k] ?? Number.NaN
                assert.ok(Math.abs(value(target) - (value(a) * (1 - t) + value(b) * t)) < 1e-6)
            }
        }
    }
}

test('Blended rows follow both sides of every hinge through a strike, loaded walk, sit and fall', () => {
    const rig = new Rig()
    for (let load = 0; load <= 4; load++) {
        for (let frame = 0; frame <= 32; frame++) {
            const phase = frame / 32
            const step = load === 4 ? 0 : Math.sin(phase * Math.PI * 2) * 0.67
            rig.count = 0
            rig.pose(step, -step, step, load === 0 ? 1 : 0, phase, phase, 0, Math.abs(step), load)
            if (!load) {
                rig.fall(phase)
            }
            checkJoints(rig)
        }
    }
})

test('The two transitions run through all eight coverage steps without losing the face or tool bits', () => {
    assert.deepEqual(
        [0, 51, 64, 175, 217, 400].map((h) => detailAt(h)),
        [0, 0, 1, 1, 2, 2],
    )
    const steps = new Set<number>()
    for (let h = 0; h <= 220; h++) {
        steps.add(Math.round(detailAt(h) * 8))
    }
    assert.equal(steps.size, 17)
    const batch = { vao: null, buffer: null, count: 0, size: 0, data: new Float32Array(12) }
    for (let fade = 0; fade < 16; fade++) {
        batch.size = 0
        pose(batch, 0, 0, 0, 0, 0, 0, 0, 0, -2, 0, 0, 23, 5000, 2, fade)
        const bits = batch.data[11] ?? 0
        assert.equal(bits % 32, 23)
        assert.equal(Math.floor(bits / 32) % 8192, 5000)
        assert.equal(Math.floor(bits / 262144) % 4, 2)
        assert.equal(Math.floor(bits / 1048576), fade)
    }
})

test('Both woven sleeves and the brim are closed, including their end faces', () => {
    const { vertices, indices } = figure(1, true)
    // Hard facets duplicate their corner vertices. Match by position and joint
    // so a seam that would pull apart in motion also counts as a boundary.
    const corner = (index: number) => {
        const i = 9 * index
        return [vertices[i], vertices[i + 1], vertices[i + 2], Math.floor((vertices[i + 8] ?? 0) / 32)].join('/')
    }
    for (const part of [3, 4, 22]) {
        const edges = new Map<string, number>()
        for (let j = 0; j < indices.length; j += 3) {
            const i = 9 * (indices[j] ?? 0)
            if (vertices[i + 6] !== part || vertices[i + 7] !== 1) {
                continue
            }
            assert.equal((vertices[i + 8] ?? 0) % 32, fabric.cloth)
            for (let k = 0; k < 3; k++) {
                const a = corner(indices[j + k] ?? 0),
                    b = corner(indices[j + ((k + 1) % 3)] ?? 0)
                const key = a < b ? `${a} ${b}` : `${b} ${a}`
                edges.set(key, (edges.get(key) ?? 0) + 1)
            }
        }
        assert.ok(edges.size > 0)
        for (const [edge, count] of edges) {
            assert.equal(count, 2, edge)
        }
    }
})
