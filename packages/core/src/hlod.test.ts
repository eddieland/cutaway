import assert from 'node:assert/strict'
import { test } from 'node:test'

import { HLOD_LEVELS, isHlodManifest, standInKeeps, standInLevel } from './hlod.ts'
import { WORLD } from './world.ts'

test('the tree is a quadtree from one chunk to the whole world, and its error doubles with the tile', () => {
    assert.equal(HLOD_LEVELS[0]?.spanChunks, 1)
    assert.equal(HLOD_LEVELS.at(-1)?.spanChunks, WORLD.sizeChunks)
    for (const [level, coarse] of HLOD_LEVELS.entries()) {
        const fine = HLOD_LEVELS[level - 1]
        if (fine === undefined) {
            continue
        }
        assert.equal(coarse.spanChunks, fine.spanChunks * 2)
        if (level > 1) {
            assert.equal(coarse.targetErrorM, fine.targetErrorM * 2)
        }
    }
    assert.equal(HLOD_LEVELS.find((spec) => spec.kind === 'chunk')?.targetErrorM, 0, 'a chunk is the real thing')
})

test('a stand-in uses the simplest level of a chain that fits, at the scale of the object', () => {
    const errors = [0, 0.05, 0.12, 0.3]
    assert.equal(standInLevel(errors, 1, 0.2), 2)
    assert.equal(standInLevel(errors, 1, 0.04), 0)
    assert.equal(standInLevel(errors, 1, 5), 3, 'never past the end of the chain')
    assert.equal(standInLevel(errors, 2, 0.2), 1, 'twice the size, twice the error')
    assert.equal(standInLevel([0], 1, 1), 0)
})

test('an object stays in a stand-in while it is bigger than the error allowed', () => {
    assert.equal(standInKeeps(0.5, 1, 0.4), true)
    assert.equal(standInKeeps(0.5, 1, 0.8), false)
    assert.equal(standInKeeps(0.5, 2, 0.8), true)
})

test('a manifest is recognised by its levels, each with a list per tile', () => {
    const level = {
        spanChunks: 2,
        kind: 'recipe',
        targetErrorM: 0.2,
        tilesPerSide: 2,
        dir: 'level-1/',
        wireBytes: [1, 2, 3, 4],
        liveBytes: [1, 2, 3, 4],
        triangles: [1, 2, 3, 4],
        errorM: [0.1, 0.2, 0.2, 0.1],
    }
    const manifest = { version: 1, chunkSizeM: 24, sizeChunks: 4, levels: [level] }
    assert.equal(isHlodManifest(manifest), true)
    assert.equal(isHlodManifest({ ...manifest, levels: [] }), false)
    assert.equal(isHlodManifest({ ...manifest, levels: [{ ...level, errorM: [0.1] }] }), false, 'a short list')
    assert.equal(isHlodManifest({ ...manifest, levels: [{ ...level, kind: 'impostor' }] }), false)
    assert.equal(isHlodManifest(null), false)
})
