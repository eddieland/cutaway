import assert from 'node:assert/strict'
import { test } from 'node:test'

import { INPUTS, WEIGHTS, createThought, think } from './brain.ts'
import {
    CRAWL,
    RAYS,
    RAY_RANGE_M,
    STEP_S,
    TOP_SPEED,
    createCar,
    drive,
    look,
    putOnLine,
    sense,
    steadyHand,
    toStart,
} from './car.ts'
import { SCHOOLED_DRIVER } from './schooled-driver.ts'
import { OPENING_CORNERS, layTrack, roomAt } from './track.ts'

const track = layTrack(OPENING_CORNERS)

test('a ray stops at the edge of the road, never beyond it', () => {
    const car = createCar()
    for (let at = 0; at < track.lengthM; at += 13) {
        putOnLine(car, track, at, 0, 0, 0)
        for (let a = 0; a < 6.2; a += 0.7) {
            const far = look(track, car.x, car.z, Math.cos(a), Math.sin(a))
            assert.ok(far <= RAY_RANGE_M)
            assert.ok(roomAt(track, car.x + Math.cos(a) * far, car.z + Math.sin(a) * far) > -0.2)
        }
    }
})

test('senses are about 0 to 1, and there is one for each input', () => {
    const car = createCar()
    toStart(car, track, 0)
    const senses = new Float32Array(INPUTS)
    sense(track, car, senses)
    assert.equal(RAYS + 1, INPUTS)
    assert.ok(senses.every((value) => value >= 0 && value <= 1))
})

test('the pedal asks for a speed between a crawl and the top, and the car gets there', () => {
    for (const [pedal, wanted] of [
        [-1, CRAWL],
        [1, TOP_SPEED],
    ] as const) {
        const car = createCar()
        toStart(car, track, 0)
        car.speed = 10
        for (let step = 0; step < 3 / STEP_S; step++) {
            car.crashed = false
            drive(track, car, 0, pedal)
        }
        assert.ok(Math.abs(car.speed - wanted) < 0.01)
    }
})

test('a steady hand drives a lap, and so does the driver PyTorch trained on other roads', () => {
    const car = createCar()
    const hands = new Float32Array(2)
    toStart(car, track, 0)
    for (let step = 0; step < 60 / STEP_S && car.gainedM < track.lengthM && !car.crashed; step++) {
        steadyHand(track, car, hands)
        drive(track, car, hands[0] ?? 0, hands[1] ?? 0)
    }
    assert.ok(car.gainedM >= track.lengthM)

    assert.equal(SCHOOLED_DRIVER.length, WEIGHTS)
    const thought = createThought()
    toStart(car, track, 0)
    for (let step = 0; step < 60 / STEP_S && car.gainedM < track.lengthM && !car.crashed; step++) {
        sense(track, car, thought.senses)
        think(SCHOOLED_DRIVER, 0, thought)
        drive(track, car, thought.action[0] ?? 0, thought.action[1] ?? 0)
    }
    assert.ok(car.gainedM >= track.lengthM)
})
