import assert from 'node:assert/strict'
import { test } from 'node:test'

import { Lesson, lessonProblems } from '@cutaway/core'

import { createLesson } from './lesson.ts'

test('the script follows the caption rules: at most five, twelve words each', () => {
    const steps = createLesson({ taps: () => 0, lensOn: () => false, usingField: () => true })
    assert.deepEqual(lessonProblems(steps), [])
})

test('the gates open in the order a viewer would meet them', () => {
    const state = { taps: 0, lens: false, field: true }
    const lesson = new Lesson()
    lesson.setSteps(createLesson({ taps: () => state.taps, lensOn: () => state.lens, usingField: () => state.field }))
    lesson.next()
    lesson.update()
    assert.equal(lesson.index, 1, 'waits for a wall')
    state.taps = 1
    lesson.update()
    assert.equal(lesson.index, 2)
    lesson.update()
    assert.equal(lesson.index, 2, 'waits for the Lens')
    state.lens = true
    lesson.update()
    assert.equal(lesson.index, 3)
    lesson.next()
    state.field = false
    lesson.update()
    assert.equal(lesson.index, 4, 'the last step stays put')
})
