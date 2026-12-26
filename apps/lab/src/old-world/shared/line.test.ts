import assert from 'node:assert/strict'
import test from 'node:test'

import { dice } from '../mesh.ts'
import { beatMs, cueMs, Hunt, policies, transit } from './hunt.ts'
import type { Policy } from './hunt.ts'

function opening(seed: number) {
    const lane = new Hunt(seed)
    assert.equal(lane.submit('hunt', 1, 'receipt'), 'Queued')
    for (let i = 0; i < 3; i++) {
        lane.tick()
    }
    return lane
}

test('one order per beat, no backdating or silent carry, a wrong read still costs a bell', () => {
    const lane = opening(121)
    assert.equal(lane.submit('answer', 5, 'clock'), 'Too early')
    assert.equal(lane.submit('answer', 6, 'reserve'), 'Too early')
    assert.equal(lane.submit('answer', 4, 'clock'), 'Queued')
    assert.equal(lane.submit('eat', 4, 'clock'), 'Already ordered')
    lane.tick()
    assert.equal(lane.last?.a.first, false)
    assert.equal(lane.game.left.bells, 1)
    lane.tick()
    assert.equal(lane.submit('answer', 5, 'receipt'), 'Late')
    lane.tick()
    assert.equal(lane.game.left.bells, 1)
})

function answer(seed: number, policy: Policy, downMs: number, reactionMs: number, upMs: number) {
    const lane = opening(seed)
    if (!lane.tell(policy)) {
        lane.tick()
    }
    const due = lane.tell(policy)
    assert.equal(due, 5)
    const click = cueMs(policy, due, lane.beat * beatMs + downMs) + reactionMs
    // At an exact boundary the authority closes the beat before reading more input.
    while ((lane.beat + 1) * beatMs <= click + upMs) {
        lane.tick()
    }
    lane.submit('answer', due, policy)
    while (lane.beat < due) {
        lane.tick()
    }
    return lane.beat === due && lane.last?.a.first
}

test('paired first stomp, line-only losses per 10,000 correct Answers', () => {
    const n = 10_000
    for (const policy of policies) {
        const random = dice(701)
        const lost = new Map<number, number>()
        const delays = [0, 40, 100, 200, 400]
        const cutoffs = []
        for (let seed = 1; seed <= n; seed++) {
            const reaction = 180 + Math.floor(random() * 171)
            assert.equal(answer(seed, policy, 0, reaction, 0), true)
            // At 30 ms and above, jitter no longer clips. Find each pair's first late ms.
            const down = transit(random, 400, true) - 400
            const up = transit(random, 400, true) - 400
            const roundTrip = ((policy === 'receipt' ? 600 : 1200) - reaction - down - up) / 2
            cutoffs.push(Math.ceil(policy === 'clock' ? Math.min(roundTrip, 600 - reaction - up) : roundTrip))
            for (const delay of delays) {
                const ok = answer(seed, policy, Math.max(0, delay + down), reaction, Math.max(0, delay + up))
                lost.set(delay, (lost.get(delay) ?? 0) + Number(!ok))
            }
        }
        console.log(policy, Object.fromEntries(lost), 'first >5%', cutoffs.toSorted((a, b) => a - b)[n / 20])
        assert.ok((lost.get(0) ?? n) < n * 0.01)
        assert.equal((lost.get(400) ?? 0) > n / 2, policy !== 'reserve')
    }
})
