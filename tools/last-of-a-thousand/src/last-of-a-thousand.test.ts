import assert from 'node:assert/strict'
import test from 'node:test'

import { Race, freeTravelS } from '../../../apps/lab/src/last-of-a-thousand/race.ts'
import { cruise, drive, play } from './bot.ts'

test('a seed and the same steering reproduce the entire field', () => {
    const a = new Race(11)
    const b = new Race(11)
    assert.notDeepEqual(a.cars, new Race(12).cars)
    for (let i = 0; i < 300; i++) {
        const turn = Math.sin(i / 16)
        a.step(turn, 0)
        b.step(turn, 0)
    }
    assert.deepEqual(a, b)
    assert.ok(a.cars.some((car) => Math.abs(car.yaw) > 1))
    assert.ok(a.cars.some((car) => car.braking))
})

test('pulling off the first wake gives a slingshot, staying in it gives a shove', () => {
    const pull = new Race(8)
    const stay = new Race(8)
    for (let tick = 0; tick < 60; tick++) {
        pull.step(tick < 33 ? 0 : 1, 0)
        stay.step(0, 0)
    }
    assert.ok(stay.draft > 0.9)
    assert.ok(pull.boost > 0.5)
    assert.ok(pull.player.speed > stay.player.speed + 8)
    for (let tick = 0; tick < 20; tick++) {
        stay.step(0, 0)
    }
    assert.ok(stay.hit > 0)
    assert.equal(stay.draft, 0)
    const then = stay.player.s
    stay.step(0, 0)
    assert.ok(stay.player.s > then)
})

test('the verge is slow even with the throttle open', () => {
    const race = new Race(2)
    for (let i = 0; i < 240; i++) {
        race.step(-1, 0)
    }
    assert.ok(race.player.x < -8)
    assert.ok(race.player.speed < 32)
    const then = race.player.speed
    race.step(0, 1)
    assert.ok(race.player.braking)
    assert.ok(race.player.speed < then)
})

test('every place is a car on the road, from last at the start to the flag at 10,800 ticks', () => {
    const race = new Race(3)
    const field = new Set(race.cars)
    assert.equal(field.size, 999)
    assert.equal(race.place, 1000)
    for (let i = 0; i < 180 * 60; i++) {
        drive(race)
        if (i % 180 === 179) {
            let previous = -Infinity
            let ahead = 0
            for (const car of race.cars) {
                assert.ok(field.has(car))
                assert.ok(car.s >= previous)
                previous = car.s
                if (car.s >= race.player.s) {
                    ahead++
                }
            }
            assert.equal(race.place, 1 + ahead)
        }
    }
    assert.equal(race.timeS, 180)
    assert.deepEqual(new Set(race.cars), field)
    const finish = race.player.s
    drive(race)
    assert.equal(race.player.s, finish)
    assert.ok(race.place + 150 < play(3, cruise))
})

test('the car responds on the first tick and releases the verge without steering back', () => {
    const race = new Race(8)
    const { player } = race
    race.step(-1, 0)
    assert.ok(player.x < -0.01 && player.yaw < 0)
    for (let tick = 1; tick < 6; tick++) {
        race.step(-1, 0)
    }
    const released = player.x
    for (let tick = 0; tick < 17; tick++) {
        race.step(0, 0)
    }
    assert.ok(released - player.x < 0.3)
    for (let tick = 0; tick < 200; tick++) {
        race.step(1, 0)
    }
    const limit = player.x
    assert.ok(limit > 9)
    race.step(0, 0)
    assert.ok(player.x < limit)
})

test('a pack collision resolves without teleporting cars or snapping the wheel', () => {
    const race = new Race(1)
    const last = new Map(race.cars.map((c) => [c.id, { x: c.x, yaw: c.yaw }]))
    // Includes the first spin, the queue behind it and the high-speed impact at the next crest.
    for (let tick = 0; tick < 1500; tick++) {
        const { x, speed } = race.player
        drive(race)
        assert.ok(Math.abs(race.player.x - x) < 0.3)
        assert.ok(Math.abs(race.player.speed - speed) < 5)
        for (const car of race.cars) {
            const old = last.get(car.id)
            assert.ok(old)
            if (Math.abs(car.s - race.player.s) < 80) {
                const turn = car.yaw - old.yaw
                assert.ok(Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn))) < 0.13)
                assert.ok(Math.abs(car.x - old.x) < 0.36)
            }
            old.x = car.x
            old.yaw = car.yaw
        }
    }
})

test('the corners of angled cars clear the player through the opening pack', () => {
    const race = new Race(8)
    const p = race.player
    // Independent of the solver, project the two bodies onto each of their local axes.
    for (let tick = 0; tick < 300; tick++) {
        drive(race)
        for (const car of race.cars) {
            const ds = car.s - p.s
            const dx = car.x - p.x
            if (Math.abs(ds) > 5 || Math.abs(dx) > 5) {
                continue
            }
            const free = freeTravelS(p, car, 1 / 120)
            const axes = [p.yaw, car.yaw, p.yaw + Math.PI / 2, car.yaw + Math.PI / 2]
            for (const elapsed of [0, free]) {
                const along = ds + (car.speed - p.speed) * elapsed
                const across = dx + (car.side - p.side) * elapsed
                const clear = axes.some((axis) => {
                    const half = (yaw: number): number =>
                        2.14 * Math.abs(Math.cos(yaw - axis)) + 0.99 * Math.abs(Math.sin(yaw - axis))
                    return Math.abs(along * Math.cos(axis) + across * Math.sin(axis)) >= half(p.yaw) + half(car.yaw)
                })
                assert.ok(clear, `Car ${car.id} at tick ${tick}`)
            }
        }
    }
})
