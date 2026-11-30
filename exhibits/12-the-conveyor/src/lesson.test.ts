import assert from 'node:assert/strict'
import { test } from 'node:test'

import { Lesson, lessonProblems } from '@cutaway/core'

import { createLesson } from './lesson.ts'

test('the script follows the caption rules: at most five, twelve words each', () => {
    const steps = createLesson({ observing: () => false, fog: () => true, broken: () => false })
    assert.deepEqual(lessonProblems(steps), [])
})

test('the gates open in the order a viewer would meet them', () => {
    const state = { observing: false, fog: true, broken: false }
    const lesson = new Lesson()
    lesson.setSteps(
        createLesson({
            observing: () => state.observing,
            fog: () => state.fog,
            broken: () => state.broken,
        }),
    )
    lesson.next()
    lesson.update()
    assert.equal(lesson.index, 1, 'waits for the observer')
    state.observing = true
    lesson.update()
    assert.equal(lesson.index, 2)
    lesson.next()
    lesson.update()
    assert.equal(lesson.index, 3, 'waits for fog off')
    state.fog = false
    lesson.update()
    assert.equal(lesson.index, 4)
    state.broken = true
    lesson.update()
    assert.equal(lesson.index, 4, 'the last step stays put')
})
