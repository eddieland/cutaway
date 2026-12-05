import assert from 'node:assert/strict'
import { test } from 'node:test'

import { CHUNK, PADDED, QuadList, fillChunk, greedyQuads } from '@cutaway/core'
import { defaultPolicy } from '@cutaway/stream'

import { fingerprint, runInfiniteJourney } from './journey.ts'
import {
    COLUMN_BUDGET_BYTES,
    COLUMN_CHUNKS,
    KEEP_RADIUS_M,
    LOAD_RADIUS_M,
    SLICE_QUADS,
    applySettings,
    columnFaces,
    createColumnScratch,
    generateColumn,
    parseColumn,
} from './technique.ts'

const scratch = createColumnScratch()

// ----- The generator -----

test('a column is the voxel world at that place: the quads E6.4 would make, two chunks tall', () => {
    const blocks = new Uint8Array(PADDED ** 3)
    for (const [cx, cz] of [
        [0, 0],
        [-7, 3],
        [1200, -4000],
    ] as const) {
        const quads = new QuadList()
        let faces = 0
        for (let cy = 0; cy < COLUMN_CHUNKS; cy++) {
            fillChunk(1, cx, cy, cz, blocks)
            faces += greedyQuads(blocks, true, false, quads)
        }
        const bytes = generateColumn(1, cx, cz, scratch)
        const column = parseColumn(bytes, cx, cz)
        assert.equal(column.triangleCount, quads.count * 2)
        assert.equal(column.vertexCount, quads.count * 4)
        assert.equal(columnFaces(bytes), faces)
        assert.ok(quads.count > 0, 'there is always ground')
    }
})

test('slices are whole, small, and inside the column', () => {
    const column = parseColumn(generateColumn(1, 3, -2, scratch), 3, -2)
    let vertices = 0
    for (const part of column.parts) {
        const count = part.vertices.length / 8
        assert.ok(count <= SLICE_QUADS * 4, 'a slice is never more than its share')
        assert.equal(part.indices.length, (count / 4) * 6)
        for (const index of part.indices) {
            assert.ok(index < count, 'an index points inside its own slice')
        }
        for (let v = 0; v < part.vertices.length; v += 8) {
            const x = part.vertices[v]!
            const y = part.vertices[v + 1]!
            const z = part.vertices[v + 2]!
            assert.ok(x >= 0 && x <= CHUNK && z >= 0 && z <= CHUNK && y >= 0 && y <= CHUNK * COLUMN_CHUNKS)
            assert.equal(Math.hypot(part.vertices[v + 3]!, part.vertices[v + 4]!, part.vertices[v + 5]!), 1)
        }
        vertices += count
    }
    assert.equal(vertices, column.vertexCount)
    assert.ok(column.heightM > 0 && column.heightM <= CHUNK * COLUMN_CHUNKS)
})

test('the same seed and position give the same bytes, whenever and in whatever order', () => {
    const first = fingerprint(generateColumn(7, 40, -900, scratch))
    generateColumn(7, 0, 0, scratch)
    generateColumn(8, 40, -900, scratch)
    const other = createColumnScratch()
    assert.equal(fingerprint(generateColumn(7, 40, -900, scratch)), first)
    assert.equal(fingerprint(generateColumn(7, 40, -900, other)), first, 'another worker gives the same answer')
    assert.notEqual(fingerprint(generateColumn(8, 40, -900, scratch)), first, 'another seed is another world')
    assert.notEqual(fingerprint(generateColumn(7, 41, -900, scratch)), first, 'another place is another chunk')
})

test('no chunk on this terrain weighs more than the memory budget charges for it', () => {
    let heaviest = 0
    for (let cz = -8; cz < 8; cz++) {
        for (let cx = -8; cx < 8; cx++) {
            heaviest = Math.max(heaviest, generateColumn(1, cx * 5, cz * 5, scratch).byteLength)
        }
    }
    assert.ok(heaviest <= COLUMN_BUDGET_BYTES * 1.25, `${heaviest} bytes`)
})

test('the settings keep E3.3’s shape: the load region fits inside the keep circle at full lean', () => {
    const policy = defaultPolicy()
    applySettings(policy, { workerGeneration: true, workers: 3, memoryBudgetMb: 12 })
    assert.ok(policy.keepRadiusM >= policy.loadRadiusM / (1 - policy.headingWeight))
    assert.equal(policy.loadRadiusM, LOAD_RADIUS_M)
    assert.equal(policy.keepRadiusM, KEEP_RADIUS_M)
    assert.equal(policy.maxConcurrent, 3, 'one chunk in flight per worker')
})

// ----- Journeys: long walks through the generated world, on simulated time -----

test('five minutes at walking pace: no holes, nothing downloaded, nothing made twice at once', async () => {
    const result = await runInfiniteJourney({ path: 'weave', seconds: 300, speedMPerS: 8, real: true })
    assert.equal(result.ticks, 18_000)
    assert.equal(result.holeTicks, 0, 'no chunk was ever missing in front of the camera')
    assert.equal(result.duplicateRequests, 0)
    assert.equal(result.generatedWhileHeld, 0)
    assert.equal(result.stats.downloadedBytes, 0, 'bytes downloaded stays at 0')
    assert.equal(result.stats.generatedChunks, result.generated)
    assert.ok(result.generated > 400, `${result.generated} chunks generated`)
    assert.ok(result.stats.evictions > 350, 'and nearly as many dropped behind')
    assert.ok(result.peakLive < 70, `memory stayed bounded: at most ${result.peakLive} chunks`)
    assert.equal(result.stats.maxOverBudgetBytes, 0)
})

test('twelve kilometers in a straight line at top speed: no holes and no edge', async () => {
    // Real chunks for the first two minutes, then the cheap stand-in for the full five.
    const real = await runInfiniteJourney({ path: 'straight', seconds: 120, speedMPerS: 40, real: true })
    assert.equal(real.holeTicks, 0)
    assert.equal(real.mismatches, 0)
    const long = await runInfiniteJourney({ path: 'straight', seconds: 300, speedMPerS: 40 })
    assert.equal(long.distanceM, 12_000)
    assert.equal(long.holeTicks, 0)
    assert.equal(long.duplicateRequests + long.generatedWhileHeld, 0)
    assert.equal(long.places, long.generated, 'no wrap: every chunk made was a new place')
    assert.ok(long.furthestChunk > 250, `${long.furthestChunk} chunks from where it began`)
    assert.ok(long.peakLive < 70, 'and still no more in memory than at the start')
})

test('there and back: a chunk dropped and made again is identical to its first self', async () => {
    const result = await runInfiniteJourney({
        path: 'shuttle',
        seconds: 240,
        speedMPerS: 20,
        shuttleM: 400,
        real: true,
    })
    assert.ok(result.regenerated > 500, `${result.regenerated} chunks were made a second time`)
    assert.equal(result.mismatches, 0, 'and every one matched')
    assert.equal(result.generatedWhileHeld, 0, 'none while its first copy was still in memory')
    assert.equal(result.duplicateRequests, 0)
    assert.equal(result.holeTicks, 0)
})

test('wandering, and pacing a boundary: hysteresis holds with a generator behind it', async () => {
    const wander = await runInfiniteJourney({ path: 'wander', seconds: 300, speedMPerS: 20 })
    assert.equal(wander.holeTicks, 0)
    assert.equal(wander.duplicateRequests + wander.generatedWhileHeld, 0)
    // Twelve meters each way across the same line for two minutes: the keep band absorbs it.
    const pacing = await runInfiniteJourney({ path: 'shuttle', seconds: 120, speedMPerS: 8, shuttleM: 12 })
    assert.equal(pacing.regenerated, 0, 'nothing is thrown away and made again')
    assert.equal(pacing.generated, pacing.places)
})

test('the limits are budgets, as in E3.3: starve either one and holes open, but nothing breaks', async () => {
    // Memory for 21 chunks, where the load region alone wants about 28.
    const tight = await runInfiniteJourney({ path: 'weave', seconds: 120, speedMPerS: 8, memoryBudgetMb: 2 })
    assert.ok(tight.holeTicks > 0, 'holes ahead')
    assert.equal(tight.stats.maxOverBudgetBytes, 0, 'but never over the budget')
    assert.ok(tight.peakReservedBytes <= 2 * 1024 * 1024)
    // One worker taking a fifth of a second per chunk cannot feed 40 m/s.
    const slow = await runInfiniteJourney({
        path: 'straight',
        seconds: 60,
        speedMPerS: 40,
        workers: 1,
        generateS: 0.2,
    })
    assert.ok(slow.holeTicks > 1000, `${slow.holeTicks} hole-ticks`)
    assert.equal(slow.duplicateRequests + slow.generatedWhileHeld, 0)
    assert.equal(slow.stats.peakFetching, 1, 'the cap is the worker count')
})
