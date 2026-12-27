import assert from 'node:assert/strict'
import { test } from 'node:test'

import { badge, entries, visit } from '../../../apps/lab/src/sunloop/attempts.ts'
import { course, pace, reprieve, tide } from '../../../apps/lab/src/sunloop/pace.ts'
import { legAt } from '../../../apps/lab/src/sunloop/relay.ts'
import { Swim } from '../../../apps/lab/src/sunloop/swim.ts'

function until(s: Swim, seconds: number) {
    for (let i = s.clock.tick; i < seconds * pace.hz && !s.finished; i++) {
        s.tick()
    }
}

test('all sixteen cues change on the specified tick', () => {
    const times = [44, 66, 85, 103, 120, 137, 156, 173, 188, 205, 226, 246, 264, 286, 307, 330]
    for (const [i, t] of times.entries()) {
        assert.equal(legAt(t - 1 / pace.hz), i)
        assert.equal(legAt(t), i + 1)
    }
})

test('floating without input lasts 6m42s, earns no rings and ends below the window', () => {
    const s = new Swim()
    until(s, 500)
    assert.equal(s.rings, 0)
    assert.equal(s.clock.tick, 402 * pace.hz)
    assert.equal(s.finished, true)
    assert.ok(s.depth > 40)
    assert.equal(s.air, 0)
})

test('a stroke has momentum, a dive costs air, resurfacing restores it', () => {
    const s = new Swim()
    s.forward = 1
    until(s, 1)
    const z = s.z
    s.release()
    until(s, 2)
    assert.ok(s.z < z - 0.45)
    s.diving = true
    until(s, 8)
    assert.ok(s.depth > 2)
    assert.ok(s.air < 0.9)
    assert.ok(s.y > s.floor(s.x, s.z))
    s.diving = false
    until(s, 14)
    assert.equal(s.depth, 0)
    assert.equal(s.air, 1)
})

function play() {
    const s = new Swim()
    s.guide = true
    until(s, 47)
    s.diving = true
    until(s, 57)
    s.release()
    visit(s, 'pier')
    until(s, 177)
    visit(s, 'bell')
    until(s, 253)
    visit(s, 'kite')
    until(s, 420)
    return s
}

test('the same inputs produce the same swim, including the delayed tide', () => {
    const a = play()
    assert.equal(a.delayed, pace.hz * (reprieve.pier + reprieve.bell + reprieve.kite))
    assert.deepEqual(a, play())
})

test('the seven attempts give seven different last views and one reprieve apiece', () => {
    const last = new Set<string>()
    for (const [stop] of entries) {
        const s = new Swim()
        visit(s, stop)
        until(s, 65)
        visit(s, stop)
        until(s, tide.below + reprieve[stop])
        assert.ok(s.isLast(stop))
        last.add(badge(s))
        assert.equal(s.visited.size, 1)
        assert.equal(s.time, tide.below)
        until(s, 500)
        assert.equal(s.clock.tick, (402 + reprieve[stop]) * pace.hz)
        assert.ok(s.depth > 40)
    }
    assert.equal(last.size, 7)
})

test('taking every hold postpones the last frame to 8m01s', () => {
    const s = new Swim()
    let start = 0
    for (const [stop] of entries) {
        visit(s, stop)
        start += 53
        until(s, start)
        assert.ok(s.visited.has(stop))
    }
    until(s, 501)
    assert.equal(s.time, tide.end)
    assert.equal(s.clock.timeS, 481)
    assert.equal(s.visited.size, 7)
    assert.equal(course.radiusM * 2, 360)
})

test('a guided relay can score in every stretch of the middle', () => {
    const s = new Swim()
    const scored = new Set<number>()
    while (s.time < tide.open) {
        const l = s.leg
        s.guide = !s.done && !(l === 2 && s.range < 2.45) && !(l === 9 && s.carry) && !(l === 10 && s.range < 1)
        s.diving =
            !s.done &&
            ((l === 1 && s.picked !== 2) ||
                l === 4 ||
                (l === 6 && !s.carry) ||
                l === 7 ||
                l === 14 ||
                (l === 9 && !s.carry)) &&
            !s.catching
        const rings = s.rings
        s.tick()
        if (s.rings !== rings) {
            scored.add(s.leg)
        }
    }
    for (let i = 3; i <= 14; i++) {
        assert.ok(scored.has(i), `missed leg ${i}`)
    }
})
