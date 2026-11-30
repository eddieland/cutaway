import assert from 'node:assert/strict'
import { test } from 'node:test'

import { defaultPolicy, runJourney } from '@cutaway/stream'

import { HEADING_LEAN, KEEP_RADIUS_M, LOAD_RADIUS_M, applySettings, bandwidthBytesPerS } from './technique.ts'

const healthy = {
    hysteresis: true,
    headingPriority: true,
    concurrencyCap: true,
    memoryBudgetMb: 64,
}

test('each break-it switch removes exactly one rule', () => {
    const policy = defaultPolicy()
    applySettings(policy, healthy)
    assert.equal(policy.loadRadiusM, LOAD_RADIUS_M)
    assert.equal(policy.keepRadiusM, KEEP_RADIUS_M)
    assert.equal(policy.headingWeight, HEADING_LEAN)
    assert.equal(policy.maxConcurrent, 6)
    assert.equal(policy.memoryBudgetBytes, 64 * 1024 * 1024)

    applySettings(policy, { ...healthy, hysteresis: false })
    assert.equal(policy.keepRadiusM, policy.loadRadiusM)
    assert.equal(policy.headingWeight, HEADING_LEAN)

    applySettings(policy, { ...healthy, headingPriority: false })
    assert.equal(policy.headingWeight, 0)
    assert.equal(policy.keepRadiusM, KEEP_RADIUS_M)

    applySettings(policy, { ...healthy, concurrencyCap: false })
    assert.equal(policy.maxConcurrent, Infinity)
})

test('the keep circle holds the whole load region at full lean', () => {
    assert.ok(KEEP_RADIUS_M >= LOAD_RADIUS_M / (1 - HEADING_LEAN))
})

test("the exhibit's own settings pass the journey the package promises", async () => {
    const policy = defaultPolicy()
    applySettings(policy, healthy)
    const result = await runJourney({
        path: 'weave',
        seconds: 120,
        speedMPerS: 8,
        network: '4g',
        policy,
    })
    assert.equal(result.holeTicks, 0)
    assert.equal(result.stats.reloads, 0)
    assert.equal(result.stats.maxOverBudgetBytes, 0)
})

test('the bandwidth slider doubles every two steps', () => {
    assert.equal(bandwidthBytesPerS(0), 4000)
    assert.equal(bandwidthBytesPerS(2), 8000)
    assert.equal(bandwidthBytesPerS(16), 1_024_000)
})
