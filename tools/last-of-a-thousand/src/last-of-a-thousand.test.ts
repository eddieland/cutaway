import assert from 'node:assert/strict'
import test from 'node:test'

import { Race } from '../../../apps/lab/src/last-of-a-thousand/race.ts'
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
