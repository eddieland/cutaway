import assert from 'node:assert/strict'
import { test } from 'node:test'

import { defaultPolicy, effectiveDistanceM, leanFor, reachM, retryDelayS } from './policy.ts'

test('with no lean, effective distance is plain distance', () => {
    assert.equal(effectiveDistanceM(3, 4, 1, 0, 0), 5)
    assert.equal(effectiveDistanceM(-3, 4, 0, 1, 0), 5)
})

test('the lean shortens what is ahead and lengthens what is behind', () => {
    const e = 0.3
    assert.ok(Math.abs(effectiveDistanceM(100, 0, 1, 0, e) - 70) < 1e-9, 'straight ahead')
    assert.ok(Math.abs(effectiveDistanceM(-100, 0, 1, 0, e) - 130) < 1e-9, 'straight behind')
    assert.ok(Math.abs(effectiveDistanceM(0, 100, 1, 0, e) - 100) < 1e-9, 'sideways is unchanged')
})

test('the region boundary is where effective distance equals the radius', () => {
    const e = 0.3
    for (const angle of [0, 0.5, 1.5, 3.1]) {
        const r = reachM(84, e, angle)
        const score = effectiveDistanceM(Math.cos(angle) * r, Math.sin(angle) * r, 1, 0, e)
        assert.ok(Math.abs(score - 84) < 1e-9, `angle ${angle}`)
    }
    assert.ok(Math.abs(reachM(84, e, 0) - 120) < 1e-9)
})

test('the lean grows with speed and is zero at rest', () => {
    const policy = defaultPolicy()
    assert.equal(leanFor(policy, 0), 0)
    assert.ok(Math.abs(leanFor(policy, policy.fullLeanSpeedMPerS / 2) - policy.headingWeight / 2) < 1e-9)
    assert.equal(leanFor(policy, 1000), policy.headingWeight)
})

test('the default keep circle contains the load region at full lean', () => {
    const policy = defaultPolicy()
    assert.ok(policy.keepRadiusM >= policy.loadRadiusM / (1 - policy.headingWeight))
})

test('retries back off by doubling, up to a ceiling', () => {
    const policy = defaultPolicy()
    assert.equal(retryDelayS(policy, 1), 0.5)
    assert.equal(retryDelayS(policy, 2), 1)
    assert.equal(retryDelayS(policy, 3), 2)
    assert.equal(retryDelayS(policy, 20), policy.retryMaxS)
})
