import assert from 'node:assert/strict'
import { test } from 'node:test'

import { DISTRICTS, WORLD, WORLD_KINDS, districtAt, generateChunk } from './world.ts'

test('a chunk is the same every time, and differs from its neighbours', () => {
    const a = generateChunk(WORLD, 3, 7)
    const b = generateChunk(WORLD, 3, 7)
    const c = generateChunk(WORLD, 4, 7)
    assert.deepEqual(a, b)
    assert.notDeepEqual(a.x, c.x)
})

test('the world wraps: a chunk one world-width away is the same chunk', () => {
    const n = WORLD.sizeChunks
    assert.deepEqual(generateChunk(WORLD, 5, 9), generateChunk(WORLD, 5 + n, 9 - n))
    assert.deepEqual(generateChunk(WORLD, -1, -1), generateChunk(WORLD, n - 1, n - 1))
    assert.equal(districtAt(WORLD, -3, 40), districtAt(WORLD, n - 3, 40 - n))
})

test('everything stands inside its chunk, clear of the middle of the street', () => {
    for (let cz = 0; cz < WORLD.sizeChunks; cz += 5) {
        for (let cx = 0; cx < WORLD.sizeChunks; cx += 3) {
            const chunk = generateChunk(WORLD, cx, cz)
            assert.ok(chunk.count > 10 && chunk.count < 256, `${chunk.count} objects`)
            for (let i = 0; i < chunk.count; i++) {
                const x = chunk.x[i] ?? -1
                const z = chunk.z[i] ?? -1
                assert.ok(x > 0.3 && x < WORLD.chunkSizeM - 0.3, `x ${x}`)
                assert.ok(z > 0.3 && z < WORLD.chunkSizeM - 0.3, `z ${z}`)
                assert.ok((chunk.kind[i] ?? -1) >= 0 && (chunk.kind[i] ?? 99) < WORLD_KINDS.length)
            }
        }
    }
})

test('every district appears, in patches rather than as noise', () => {
    const n = WORLD.sizeChunks
    const counts = DISTRICTS.map(() => 0)
    let sameAsNeighbour = 0
    for (let cz = 0; cz < n; cz++) {
        for (let cx = 0; cx < n; cx++) {
            const d = districtAt(WORLD, cx, cz)
            counts[d] = (counts[d] ?? 0) + 1
            if (d === districtAt(WORLD, cx + 1, cz)) {
                sameAsNeighbour += 1
            }
        }
    }
    for (const [d, count] of counts.entries()) {
        assert.ok(count > n * n * 0.08, `${DISTRICTS[d]}: ${count} chunks`)
    }
    assert.ok(sameAsNeighbour > n * n * 0.6, `${sameAsNeighbour} of ${n * n} match their neighbour`)
})
