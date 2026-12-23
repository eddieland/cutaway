import assert from 'node:assert/strict'
import { test } from 'node:test'

import { LAND_W_M, createCar, drive, layTrack, steadyHand, toStart } from '@cutaway/sim'
import type { Track } from '@cutaway/sim'

import { CAR_STEPS, EXAM_ROADS, MOST_STEPS, OVAL_CORNERS, PRACTICE_ROADS, School, roadsFrom } from './school.ts'
import { FULL_MARKS, countBends, finished, marks, stepsIn } from './technique.ts'

const oval = layTrack(OVAL_CORNERS)
const practice = roadsFrom(PRACTICE_ROADS)
const exam = roadsFrom(EXAM_ROADS)

function until(school: School, generation: number): void {
    while (school.generation < generation) {
        school.advance(CAR_STEPS, MOST_STEPS)
    }
}

test('no exam road is a practice road, and every one can be driven by a steady hand', () => {
    assert.equal(new Set([...PRACTICE_ROADS, ...EXAM_ROADS]).size, PRACTICE_ROADS.length + EXAM_ROADS.length)
    const car = createCar()
    const hands = new Float32Array(2)
    for (const [i, track] of [oval, ...practice, ...exam].entries()) {
        toStart(car, track, 0)
        for (let step = 0; step < stepsIn(90) && !car.crashed && !finished(track, car); step++) {
            steadyHand(track, car, hands)
            drive(track, car, hands[0] ?? 0, hands[1] ?? 0)
        }
        assert.ok(finished(track, car), `road ${i}`)
    }
})

test('an oval has bends to one side only; turned round, to the other', () => {
    assert.deepEqual(countBends(oval), { left: 0, right: 2 })
    const mirrored = layTrack(OVAL_CORNERS.map((value, i) => (i % 2 === 0 ? -value : value)))
    assert.deepEqual(countBends(mirrored), { left: 2, right: 0 })
    for (const track of exam) {
        const { left, right } = countBends(track)
        assert.ok(left + right >= 2, `${left} and ${right}`)
    }
    const all = practice.map((track) => countBends(track))
    assert.ok(all.some((bends) => bends.left > bends.right) && all.some((bends) => bends.right > bends.left))
})

function at(gainedM: number, track: Track): number {
    return marks(track, { ...createCar(), gainedM })
}

test('marks are the part of one lap, and no more for a second', () => {
    assert.equal(at(-5, oval), 0)
    assert.equal(at(oval.lengthM / 2, oval), FULL_MARKS / 2)
    assert.equal(at(oval.lengthM * 3, oval), FULL_MARKS)
    assert.ok(oval.lengthM > LAND_W_M)
})

// The claim of the exhibit, on the seed it opens with.
test('raised on an oval the champion gets full marks and passes no new road; on many roads it passes most', () => {
    const school = new School(1, [oval], exam)
    until(school, 6)
    assert.equal(school.practiceScore, 1)
    assert.ok(school.passed <= 1, `${school.passed} passed after the oval`)
    // The same drivers from here on. The first of these exams is still the oval champion's.
    school.practiceOn(practice)
    until(school, 9)
    assert.ok(school.passed >= 8, `${school.passed} passed after many roads`)
})

test('the exam teaches nothing: with other exam roads the crowd is the same, to the bit', () => {
    const one = new School(3, [oval], exam)
    const other = new School(3, [oval], practice)
    until(one, 3)
    until(other, 3)
    assert.deepEqual(one.weights, other.weights)
})

test('a slow page and a fast one breed the same crowd: the work is counted, not timed', () => {
    const slow = new School(2, [oval], exam)
    const fast = new School(2, [oval], exam)
    until(slow, 3)
    while (fast.generation < 3) {
        fast.advance(CAR_STEPS * 4, MOST_STEPS * 4)
    }
    assert.deepEqual(slow.weights, fast.weights)
})
