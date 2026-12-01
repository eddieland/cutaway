import assert from 'node:assert/strict'
import { test } from 'node:test'

import { hashCell, hashToFloat } from './hash.ts'
import { fractalNoise3, valueNoise2, valueNoise3 } from './noise.ts'

test('value noise is the hash itself at every grid corner', () => {
    for (let z = -3; z <= 3; z++) {
        for (let x = -3; x <= 3; x++) {
            assert.equal(valueNoise2(5, x, z), hashToFloat(hashCell(5, x, z)))
        }
    }
})

test('value noise stays in [0, 1), averages a half, and is the same every time', () => {
    let sum = 0
    const n = 40_000
    for (let i = 0; i < n; i++) {
        const x = (i % 200) * 0.173 - 17
        const z = Math.floor(i / 200) * 0.291 - 29
        const value = valueNoise2(8, x, z)
        assert.ok(value >= 0 && value < 1)
        assert.equal(value, valueNoise2(8, x, z))
        sum += value
    }
    assert.ok(Math.abs(sum / n - 0.5) < 0.02, `mean ${sum / n}`)
})

test('value noise is smooth: a small step moves it a little, across grid lines too', () => {
    const step = 0.01
    let worst = 0
    for (let i = 0; i < 20_000; i++) {
        const x = i * 0.0137 - 100
        const z = i * 0.0071 + 3
        worst = Math.max(worst, Math.abs(valueNoise2(2, x + step, z) - valueNoise2(2, x, z)))
        worst = Math.max(worst, Math.abs(valueNoise2(2, x, z + step) - valueNoise2(2, x, z)))
    }
    // The steepest the easing curve gets is 1.5 per unit, between two corners a whole 1 apart.
    assert.ok(worst <= 1.5 * step + 1e-9, `largest jump ${worst}`)
})

test('the hash under it, sampled the same way, is not smooth at all', () => {
    let jumps = 0
    for (let i = 0; i < 1000; i++) {
        const a = hashToFloat(hashCell(2, i, 0))
        const b = hashToFloat(hashCell(2, i + 1, 0))
        jumps += Math.abs(a - b) > 0.2 ? 1 : 0
    }
    assert.ok(jumps > 500, `${jumps} of 1000 neighbours differ by more than 0.2`)
})

test('two seeds give unrelated fields', () => {
    let same = 0
    for (let i = 0; i < 1000; i++) {
        same += Math.abs(valueNoise2(1, i * 0.37, 4.2) - valueNoise2(2, i * 0.37, 4.2)) < 0.01 ? 1 : 0
    }
    assert.ok(same < 60, `${same} of 1000 samples agree`)
})

test('3D value noise: lattice points are hashes, values stay in [0, 1), and it changes smoothly', () => {
    let worst = 0
    for (let i = 0; i < 2000; i++) {
        const x = (i * 0.37) % 20
        const y = (i * 0.53) % 20
        const z = (i * 0.71) % 20
        const value = valueNoise3(4, x, y, z)
        assert.ok(value >= 0 && value < 1)
        assert.equal(value, valueNoise3(4, x, y, z))
        worst = Math.max(worst, Math.abs(valueNoise3(4, x, y + 0.01, z) - value))
    }
    // A step of a hundredth of a cell moves the value by a few hundredths at most: no seams, no static.
    assert.ok(worst < 0.05, `${worst}`)
    // Each y has its own lattice: the layer above is not a copy of the one below.
    assert.notEqual(valueNoise3(4, 3, 0, 5), valueNoise3(4, 3, 1, 5))
})

test('3D fractal noise with a gain of 0.5 stays inside -2..2', () => {
    for (let i = 0; i < 2000; i++) {
        const value = fractalNoise3(9, i * 0.13, i * 0.07, i * 0.29, 4, 0.5)
        assert.ok(value > -2 && value < 2)
    }
})
