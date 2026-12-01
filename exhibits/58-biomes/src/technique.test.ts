import assert from 'node:assert/strict'
import { test } from 'node:test'

import { BIOMES, DEFAULT_BLEND, biomeWeights, createTerrain, fillTerrain, worstSeamM } from './technique.ts'

test('weights sum to one, and with no blend the nearest biome takes all of it', () => {
    const weights = new Float32Array(BIOMES.length)
    const nearest = biomeWeights(0.84, 0.16, 0, weights)
    assert.equal(BIOMES[nearest]?.name, 'desert')
    assert.deepEqual(
        [...weights],
        BIOMES.map((_, b) => (b === nearest ? 1 : 0)),
    )
    // Halfway between grassland (0.55, 0.45) and forest (0.5, 0.85).
    biomeWeights(0.525, 0.65, 0.15, weights)
    const sum = weights.reduce((a, b) => a + b, 0)
    assert.ok(Math.abs(sum - 1) < 1e-5)
    assert.ok(weights.filter((w) => w > 0.3).length >= 2)
})

test('the default seed has at least three biomes', () => {
    const terrain = createTerrain()
    fillTerrain(1, DEFAULT_BLEND, terrain)
    assert.ok([...terrain.share].filter((share) => share > 0.03).length >= 3, [...terrain.share].join(', '))
})

test('blending turns border cliffs into slopes', () => {
    const hard = createTerrain()
    const soft = createTerrain()
    fillTerrain(1, 0, hard)
    fillTerrain(1, DEFAULT_BLEND, soft)
    const counts = { borders: 0 }
    const cliff = worstSeamM(1, hard, counts)
    assert.ok(counts.borders > 0)
    const slope = worstSeamM(1, soft, counts)
    assert.ok(cliff > 3, `hard seam ${cliff} m`)
    // Measured for seed 1: 8.7 m hard, 1.0 m blended.
    assert.ok(slope < cliff / 5, `blended seam ${slope} m against ${cliff} m`)
})

test('the same seed gives the same land', () => {
    const a = createTerrain()
    const b = createTerrain()
    fillTerrain(4, 0.12, a)
    fillTerrain(4, 0.12, b)
    assert.deepEqual(a.heightM, b.heightM)
})
