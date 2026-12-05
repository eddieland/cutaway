import assert from 'node:assert/strict'
import { test } from 'node:test'

import { Lesson, lessonProblems } from '@cutaway/core'

import { createLesson } from './lesson.ts'

test('the script follows the caption rules: at most five, twelve words each', () => {
    const steps = createLesson({ lensOn: () => false, slumped: () => false, sleeping: () => true })
    assert.deepEqual(lessonProblems(steps), [])
})

test('the gates open in the order a viewer would meet them', () => {
    const state = { lens: false, slumped: false, sleeping: true }
    const lesson = new Lesson()
    lesson.setSteps(
        createLesson({ lensOn: () => state.lens, slumped: () => state.slumped, sleeping: () => state.sleeping }),
    )
    lesson.next()
    lesson.update()
    assert.equal(lesson.index, 1, 'waits for the Lens')
    state.lens = true
    lesson.update()
    assert.equal(lesson.index, 2)
    lesson.next()
    lesson.update()
    assert.equal(lesson.index, 3, 'waits for a slump')
    state.slumped = true
    lesson.update()
    assert.equal(lesson.index, 4)
    state.sleeping = false
    lesson.update()
    assert.equal(lesson.index, 4, 'the last step stays put')
})
