import assert from 'node:assert/strict'
import { test } from 'node:test'

import { runJourney } from './journey.ts'
import { defaultPolicy } from './policy.ts'

/**
 * Long simulated journeys. Each one is thousands of ticks; all assertions are on counts.
 * The numbers these produce are tabulated in exhibits/12-the-conveyor/NOTES.md.
 */

test('default settings on 4G: no hole in front of the camera at any travel speed', async () => {
    for (const speedMPerS of [4, 8, 16, 24, 32, 40]) {
        // oxlint-disable-next-line no-await-in-loop -- journeys are run one at a time for clarity
        const result = await runJourney({ path: 'weave', seconds: 120, speedMPerS, network: '4g' })
        assert.equal(result.ticks, 7200)
        assert.equal(result.holeTicks, 0, `${speedMPerS} m/s`)
        assert.equal(result.duplicateRequests, 0)
        assert.equal(result.stats.maxOverBudgetBytes, 0)
        assert.equal(result.stats.peakFetching, 6)
    }
})

test('five minutes of travel on 4G: no holes, no redundant requests, memory inside budget', async () => {
    const weave = await runJourney({ path: 'weave', seconds: 300, speedMPerS: 8, network: '4g' })
    assert.equal(weave.ticks, 18_000)
    assert.equal(weave.holeTicks, 0)
    assert.equal(weave.duplicateRequests, 0)
    assert.equal(weave.stats.reloads, 0)
    assert.equal(weave.stats.maxOverBudgetBytes, 0)
    assert.ok(weave.peakReservedBytes < defaultPolicy().memoryBudgetBytes)
    // Each chunk passed is fetched once: evictions and arrivals balance what is still live.
    assert.equal(weave.stats.arrivals - weave.stats.evictions, weave.liveAtEnd)

    const wander = await runJourney({ path: 'wander', seconds: 300, speedMPerS: 12, network: '4g' })
    assert.equal(wander.holeTicks, 0)
    assert.equal(wander.duplicateRequests, 0)
    assert.equal(wander.stats.maxOverBudgetBytes, 0)
})

test('a straight line never asks for the same chunk twice', async () => {
    const result = await runJourney({
        path: 'straight',
        seconds: 120,
        speedMPerS: 16,
        network: '4g',
    })
    assert.equal(result.stats.reloads, 0)
    assert.equal(result.stats.failures, 0)
    // Every request either arrived or is one of the few still on its way at the end.
    const unfinished = result.stats.requests - result.stats.arrivals - result.stats.cancelled
    assert.ok(unfinished >= 0 && unfinished <= 8, `${unfinished} unfinished`)
})

test('break it, no hysteresis: shuttling across a boundary reloads the same chunks again and again', async () => {
    const base = { path: 'shuttle', seconds: 120, speedMPerS: 6, network: '4g' } as const
    const withBand = await runJourney(base)
    const without = await runJourney({ ...base, policy: { keepRadiusM: 0 } })
    assert.equal(withBand.stats.reloads, 0)
    assert.equal(withBand.stats.evictions, 0)
    assert.ok(without.stats.reloads > 100, `${without.stats.reloads} reloads`)
    assert.ok(without.stats.requests > withBand.stats.requests * 5)
})

test('break it, no heading priority: holes open ahead at speed', async () => {
    for (const [network, speedMPerS] of [
        ['4g', 40],
        ['3g', 16],
        ['3g', 32],
    ] as const) {
        const base = { path: 'weave', seconds: 120, speedMPerS, network } as const
        // oxlint-disable-next-line no-await-in-loop -- journeys are run one at a time for clarity
        const leaning = await runJourney(base)
        // oxlint-disable-next-line no-await-in-loop -- as above
        const round = await runJourney({ ...base, policy: { headingWeight: 0 } })
        assert.ok(round.holeTicks > 500, `${network} ${speedMPerS} m/s: ${round.holeTicks}`)
        assert.ok(leaning.holeTicks * 50 < round.holeTicks, `${leaning.holeTicks} vs ${round.holeTicks}`)
    }
})

test('the concurrency cap helps when bandwidth is the limit, and hurts when latency is', async () => {
    // Bandwidth-bound: a thin link shared by everything at once delivers the nearest chunk late.
    const thin = { path: 'weave', seconds: 120, speedMPerS: 8, network: 'thin' } as const
    const capped = await runJourney(thin)
    const uncapped = await runJourney({ ...thin, policy: { maxConcurrent: Infinity } })
    assert.ok(uncapped.stats.peakFetching > 20)
    assert.ok(
        uncapped.holeTicks > capped.holeTicks * 1.5,
        `thin link: ${capped.holeTicks} capped, ${uncapped.holeTicks} uncapped`,
    )
    // Latency-bound: chunks are small, so on slow 3G the wait is all round trips and a cap of
    // six is the bottleneck. This is the finding recorded in docs/DECISIONS.md, D18.
    const slow = { path: 'weave', seconds: 120, speedMPerS: 8, network: 'slow3g' } as const
    const slowCapped = await runJourney(slow)
    const slowUncapped = await runJourney({ ...slow, policy: { maxConcurrent: Infinity } })
    assert.ok(slowUncapped.holeTicks < slowCapped.holeTicks)
})

test('failures: one request in five fails and the journey still has no holes', async () => {
    const result = await runJourney({
        path: 'weave',
        seconds: 120,
        speedMPerS: 8,
        network: '4g',
        failureRate: 0.2,
    })
    assert.ok(result.stats.failures > 50)
    assert.ok(result.stats.retries >= result.stats.failures - 6)
    assert.equal(result.holeTicks, 0)
    assert.equal(result.duplicateRequests, 0)
})

test('a tight memory budget is respected while travelling', async () => {
    const budget = 8_000_000
    const result = await runJourney({
        path: 'weave',
        seconds: 120,
        speedMPerS: 8,
        network: '4g',
        policy: { memoryBudgetBytes: budget },
    })
    assert.equal(result.stats.maxOverBudgetBytes, 0)
    assert.ok(result.peakReservedBytes <= budget)
    assert.ok(result.stats.memoryEvictions > 0)
    assert.ok(result.starvedTicks > 1000, 'most of the journey is spent short of memory')
    assert.ok(result.holeTicks > 0, 'and that shows as holes: the budget is too small for the view')
})

test('the upload budget bounds the work done in any one tick', async () => {
    const base = { path: 'weave', seconds: 60, speedMPerS: 24, network: '4g' } as const
    const tight = await runJourney({ ...base, policy: { uploadBudgetMs: 0.5 } })
    assert.equal(tight.peakSlicesPerTick, 1)
    assert.equal(tight.holeTicks, 0)
})
