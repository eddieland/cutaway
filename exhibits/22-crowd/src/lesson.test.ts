import assert from 'node:assert/strict'
import { test } from 'node:test'

import { Lesson, lessonProblems } from '@cutaway/core'

import { createLesson } from './lesson.ts'

test('the script follows the caption rules: at most five, twelve words each', () => {
    const steps = createLesson({ picks: () => 0, lensOn: () => false, baked: () => true })
    assert.deepEqual(lessonProblems(steps), [])
})

test('the gates open in the order a viewer would meet them', () => {
    const state = { picks: 0, lens: false, baked: true }
    const lesson = new Lesson()
    lesson.setSteps(createLesson({ picks: () => state.picks, lensOn: () => state.lens, baked: () => state.baked }))
    lesson.next()
    lesson.update()
    assert.equal(lesson.index, 1, 'waits for a tap')
    state.picks = 1
    lesson.update()
    assert.equal(lesson.index, 2)
    lesson.next()
    lesson.update()
    assert.equal(lesson.index, 3, 'waits for the Lens')
    state.lens = true
    lesson.update()
    assert.equal(lesson.index, 4)
    state.baked = false
    lesson.update()
    assert.equal(lesson.index, 4, 'the last step stays put')
})
