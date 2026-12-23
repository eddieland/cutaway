import assert from 'node:assert/strict'
import { test } from 'node:test'

import { layTrack } from '@cutaway/sim'

import { Replay } from './replay.ts'
import { CAR_STEPS, EXAM_ROADS, MOST_STEPS, OVAL_CORNERS, School, roadsFrom } from './school.ts'

test('the replay shows the wreck the exam saw, slowly enough to watch, and then again', () => {
    const exam = roadsFrom(EXAM_ROADS)
    const school = new School(1, [layTrack(OVAL_CORNERS)], exam)
    while (school.generation < 6) {
        school.advance(CAR_STEPS, MOST_STEPS)
    }
    const before = Float32Array.from(school.weights)
    school.advance(CAR_STEPS, MOST_STEPS)
    for (const [i, track] of exam.entries()) {
        const replay = new Replay()
        let steps = 0
        for (; !replay.over; steps++) {
            replay.step(i, track, school.weights)
        }
        assert.ok(replay.car.crashed, `road ${i}`)
        // Sixty steps are a second.
        assert.ok(steps > 60, `road ${i}: ${steps}`)
        const wreckedAt = replay.car.gainedM
        for (let n = 0; n < 92; n++) {
            replay.step(i, track, school.weights)
        }
        assert.ok(replay.car.gainedM < wreckedAt, `road ${i} began again`)
    }
    assert.deepEqual(school.weights, before, 'watching teaches nothing')
})
