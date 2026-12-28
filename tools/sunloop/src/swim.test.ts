import assert from 'node:assert/strict'
import { test } from 'node:test'

import { badge, entries, visit } from '../../../apps/lab/src/sunloop/attempts.ts'
import { wave } from '../../../apps/lab/src/sunloop/bay.ts'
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
    until(s, 7.5)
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

function diver() {
    const s = new Swim()
    s.forward = 1
    s.yaw = -1.16
    until(s, 7.5)
    s.diving = true
    until(s, 7.6)
    s.release()
    until(s, 10.6)
    assert.ok(s.hand.facing(s))
    return s
}
function haul(s: Swim) {
    assert.ok(s.hand.take(s))
    assert.ok(!s.hand.take(s))
    const t = s.clock.timeS
    const air = s.air
    until(s, t + 2.5)
    const travel = s.hand.angle
    assert.ok(travel < 0)
    until(s, t + 4)
    assert.ok(s.air < air - 0.23)
    assert.equal(Math.abs(s.hand.angle), 0)
    assert.ok(s.hand.scar)
    return travel
}
function surface(s: Swim) {
    s.kickUp()
    const t = s.clock.timeS
    until(s, t + 6)
    assert.equal(s.depth, 0)
    assert.equal(s.air, 1)
    s.diving = true
    until(s, t + 9)
}

test('there is time to find the wheel in one breath. Its travel never accumulates', () => {
    const s = diver()
    const first = haul(s)
    const second = haul(s)
    assert.ok(second < first)
    assert.equal(s.hand.hurt, false)
    surface(s)
    const third = haul(s)
    const fourth = haul(s)
    assert.ok(fourth < third)
    assert.equal(s.hand.hurt, true)
    const age = s.hand.cut
    surface(s)
    haul(s)
    assert.ok(s.hand.cut > age + 12)
    assert.equal(s.rings, 0)
    assert.equal(s.visited.size, 0)
    assert.equal(s.delayed, 0)
    until(s, tide.lip)
    assert.equal(s.hand.take(s), false)
    until(s, 500)
    assert.equal(s.clock.timeS, tide.end)
    assert.equal(s.hand.hurt, true)
    assert.equal(s.hand.scar, true)
    assert.equal(badge(s), 'Back floater')
})
test('an unmarked swimmer leaves no prints. Only the next grips take the stain', () => {
    const s = diver()
    visit(s, 'pier')
    until(s, 26)
    assert.equal(s.hand.prints.size, 0)
    assert.ok(s.visited.has('pier'))
    const a = diver()
    haul(a)
    haul(a)
    surface(a)
    haul(a)
    haul(a)
    assert.equal(a.hand.prints.size, 0)
    for (const [stop] of entries) {
        visit(a, stop)
        until(a, a.clock.timeS + 34)
        assert.equal(a.hand.prints.has(stop), stop !== 'float' && stop !== 'dive', stop)
    }
    assert.equal(a.hand.prints.size, 5)
    until(a, 501)
    assert.equal(a.clock.timeS, 481)
})

test('straight ahead turns back through the course before the shelf ends', () => {
    const s = new Swim()
    s.forward = 1
    let deepest = 0
    let outside = 0
    until(s, 20)
    assert.ok(s.z > -10 && Math.cos(s.yaw) < 0)
    until(s, 44)
    assert.ok(s.rings >= 3)
    for (const action of ['straight', 'guide', 'dive', 'kite']) {
        const a = new Swim()
        a.forward = Number(action === 'straight')
        a.guide = action === 'guide'
        if (action === 'dive' || action === 'kite') {
            visit(a, action)
        }
        while (a.time < tide.lip) {
            a.tick()
            deepest = Math.max(deepest, a.sounding)
            outside = Math.min(outside, a.z)
        }
        assert.ok(deepest <= 10 && outside > -21, action)
        until(a, 324 + a.delayed / pace.hz)
        assert.ok(a.z < -80 && a.sounding > 60, action)
    }
})

test('the guide and the ebb keep the eye outside the shore, piles, steps, bell and hull', () => {
    for (const guide of [true, false]) {
        const s = new Swim()
        s.guide = guide
        let index = 0
        while (s.time < tide.gather) {
            if (!guide && s.clock.tick % (7 * pace.hz) === 0) {
                visit(s, entries[index % entries.length]?.[0] ?? null)
                index++
            }
            s.tick()
            assert.ok(s.z < -28 || Math.abs(s.x) <= 24)
            assert.ok(s.z < 11.86 || Math.abs(s.x + 14) > 1.86)
            assert.ok(s.z > -32 || s.z < -48 || s.x < 12.6)
            assert.ok(s.y >= s.floor(s.x, s.z) + 0.51)
            if (s.y >= s.pierY - 0.1 && Math.abs(s.x - s.pierX) < 1.43) {
                assert.ok(s.z - s.pierZ < -0.57 || s.z - s.pierZ > 1.31)
            }
            const bell = s.y - s.bellY - s.swell * wave(s.bellX, s.bellZ, s.clock.timeS)
            if (bell > -0.49 && bell < 1.15) {
                assert.ok(Math.hypot(s.x - s.bellX, s.z - s.bellZ) >= 0.85)
            }
            const hull = s.y - s.shipY - s.swell * wave(s.shipX, s.shipZ, s.clock.timeS)
            if (hull > -0.82 && hull < 1.02) {
                const dx = s.x - s.shipX
                const dz = s.z - s.shipZ
                const u = dx * Math.cos(-0.16) - dz * Math.sin(-0.16)
                const v = dx * Math.sin(-0.16) + dz * Math.cos(-0.16)
                assert.ok(Math.abs(u) >= 3.52 || Math.abs(v) >= 1.15)
            }
        }
    }
})
