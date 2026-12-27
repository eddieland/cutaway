import assert from 'node:assert/strict'
import test from 'node:test'

import { stepLeaning } from '../src/core/lean.ts'
import { createRider, dropFirst } from '../src/core/rider.ts'
import { DEAD_DEG, FEELS, Tilt } from '../src/core/tilt.ts'
import { CLUMSY, HOLDS, STEADY, readingOf, rideByTilt, sees } from './phone.ts'
import type { Hold, Move } from './phone.ts'

const DEG = Math.PI / 180
const SITTING: Hold = { pitch: 50, screen: 90 }

/** Hold a phone, let it be its middle, and then move it for a while: what the tilt says at every reading. */
function feel(hold: Hold, move: (t: number) => Move, forS: number, tilt = new Tilt()) {
    const said: { t: number; lean: number; roll: number; tip: number }[] = []
    const say = (by: Move): void => {
        const { alpha, beta, gamma, screen } = readingOf(hold, by)
        tilt.read(alpha, beta, gamma, screen)
    }
    say({})
    tilt.setMiddle(0)
    for (let i = 0; i < forS * 60; i++) {
        say(move(i / 60))
        tilt.step(1 / 60)
        said.push({ t: i / 60, lean: tilt.lean, roll: tilt.roll / DEG, tip: tilt.tip / DEG })
    }
    return said
}
const last = (hold: Hold, move: Move) => feel(hold, () => move, 1.5).at(-1) ?? { lean: 9, roll: 99, tip: 99 }

test('a lean is the same lean however the phone is held: turned either way, flat, on the back, on one side', () => {
    for (const [name, hold] of Object.entries(HOLDS)) {
        // Flat on a table nobody turns a wheel: gravity would not see it, and neither would the player.
        const by = (deg: number): Move => (hold.pitch < 20 ? { edge: deg } : { wheel: deg })
        for (const deg of [-12, 12]) {
            const { roll, lean } = last(hold, by(deg))
            assert.ok(Math.abs(roll - deg) < 0.6, `${name}: ${deg} is felt as ${roll}`)
            assert.equal(Math.sign(lean), Math.sign(deg), name)
        }
        const { tip, lean } = last(hold, { top: 10 })
        assert.ok(Math.abs(tip - 10) < 0.6, `${name}: tipped by 10 is felt as ${tip}`)
        assert.ok(Math.abs(lean) < 1e-9, `${name}: a tip is no lean`)
    }
})

test('held half flat, an edge pushed down counts about as much as a wheel', () => {
    assert.ok(last(SITTING, { edge: 10 }).roll > 8)
})

test('turning around with the chair or the bus is no lean', () => {
    for (const name of [
        'sitting, sideways',
        'sideways the other way',
        'tall, in front of the face',
        'flat on a table',
    ]) {
        const hold = HOLDS[name]
        assert.ok(hold !== undefined)
        const { roll, tip } = last(hold, { chair: 50 })
        assert.ok(Math.abs(roll) < 0.6 && Math.abs(tip) < 0.6, `${name}: ${roll}, ${tip}`)
    }
})

/** Half a degree each way, nine times a second. */
const tremble = (t: number): number => 0.5 * Math.sin(t * 2 * Math.PI * 9)

test('a hand that only trembles does not lean, and a held lean stays put', () => {
    assert.ok(feel(SITTING, (t) => ({ wheel: tremble(t) }), 3).every(({ lean }) => lean === 0))
    const held = feel(SITTING, (t) => ({ wheel: 8 + tremble(t) }), 4)
        .slice(120)
        .map(({ roll }) => roll)
    assert.ok(Math.max(...held) - Math.min(...held) < 0.4, 'the tremble comes through')
})

test('the dead zone has no step at its edge', () => {
    assert.equal(last(SITTING, { wheel: DEAD_DEG - 0.3 }).lean, 0)
    const { lean } = last(SITTING, { wheel: DEAD_DEG + 0.5 })
    assert.ok(lean > 0 && lean < 0.05, String(lean))
})

test('a slow lean is followed closely, and a flick is not late', () => {
    const slow = feel(SITTING, (t) => ({ wheel: t * 10 }), 1.5)
    assert.ok(slow.every(({ t, roll }) => Math.abs(t * 10 - roll) < 1))
    // 16 degrees in 80 ms. Within 50 ms of its end the board has nine tenths of it.
    const flick = feel(SITTING, (t) => ({ wheel: Math.min(16, t * 200) }), 0.5)
    const there = flick.find(({ roll }) => roll > 16 * 0.9)
    assert.ok(there !== undefined && there.t < 0.13, `there after ${there?.t} s`)
    assert.ok(
        flick.every(({ roll }) => roll < 16.5),
        'it overshoots',
    )
})

test('each feel asks for a different lean, and more than all of it is no more', () => {
    for (const name of ['calm', 'normal', 'quick'] as const) {
        const tilt = new Tilt()
        tilt.feel = name
        assert.ok((feel(SITTING, () => ({ wheel: FEELS[name] + 0.5 }), 1.5, tilt).at(-1)?.lean ?? 0) > 0.98, name)
        assert.equal(feel(SITTING, () => ({ wheel: 60 }), 1.5, tilt).at(-1)?.lean, 1)
    }
})

test('the middle can be set again, also when the phone was turned to its other side', () => {
    const tilt = new Tilt()
    const read = (hold: Hold, by: Move): void => {
        const { alpha, beta, gamma, screen } = readingOf(hold, by)
        tilt.read(alpha, beta, gamma, screen)
    }
    const waited = (): number => {
        for (let i = 0; i < 90; i++) {
            tilt.step(1 / 60)
        }
        return tilt.lean
    }
    read(SITTING, {})
    assert.equal(waited(), 0)
    read(SITTING, { wheel: 14 })
    assert.ok(waited() > 0.6)
    tilt.setMiddle(0)
    assert.equal(waited(), 0)

    const turned: Hold = { pitch: 70 }
    read(turned, {})
    tilt.setMiddle(0.9)
    assert.equal(waited(), 0)
    read(turned, { wheel: 14 })
    assert.ok(waited() > 0.6)
})

test('a computer without a sensor says nothing, and that is noticed', () => {
    const tilt = new Tilt()
    tilt.read(null, null, null, 0)
    tilt.read(Number.NaN, 1, 1, 0)
    tilt.step(1 / 60)
    assert.ok(!tilt.isFelt && tilt.lean === 0)
    // A phone with no compass and no gyro still knows where down is.
    tilt.read(null, 40, 0, 0)
    assert.ok(tilt.isFelt)
})

test('tilt alone gets home, sitting, lying and with the phone flat', () => {
    for (const [name, hold] of Object.entries(HOLDS)) {
        const { home, falls, timeS } = rideByTilt(STEADY, hold, 1)
        assert.ok(home && falls.length <= 1, `${name}: ${falls.join(', ')}`)
        assert.ok(timeS > 50 && timeS < 75, `${name}: ${timeS}`)
    }
})

test('late and shaky hands get home by tilt too, with each of the three feels', () => {
    for (const name of ['calm', 'normal', 'quick'] as const) {
        const { home, falls } = rideByTilt(CLUMSY, SITTING, 2, name)
        assert.ok(home && falls.length < 6, `${name}: ${falls.join(', ')}`)
    }
})

test('a phone that lies still does not ride, and neither does one that is leaned all the way', () => {
    assert.ok(!rideByTilt(0, SITTING).home)
    assert.ok(!rideByTilt(25, SITTING).home)
})

test('whoever leans away for too long lands on the sea and not under it, anywhere on the course', () => {
    let fallen = 0
    for (let from = 50; from < 3800; from += 50) {
        const rider = createRider()
        dropFirst(rider)
        let away = 0
        for (let i = 0; i < 120 * 90 && rider.state === 'riding'; i++) {
            const isAway = rider.x > from && away < 120 * 4
            away += isAway ? 1 : 0
            stepLeaning(rider, isAway ? -1 : sees(rider, STEADY))
            const speed = Math.hypot(rider.vx, rider.vy, rider.vz)
            assert.ok(rider.y >= 0 && speed < 100, `leaned away at ${from}: ${rider.y} m high, ${speed} m/s`)
        }
        assert.notEqual(rider.state, 'riding', `leaned away at ${from}: neither home nor fallen`)
        fallen += rider.state === 'home' ? 0 : 1
    }
    assert.ok(fallen > 40, `${fallen} of 75 fell`)
})
