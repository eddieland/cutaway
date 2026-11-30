import assert from 'node:assert/strict'
import { test } from 'node:test'

import { Lesson, lessonProblems } from '@cutaway/core'

import { createLesson } from './lesson.ts'

test('the script follows the caption rules: at most five, twelve words each', () => {
    const steps = createLesson({ observing: () => false, workerGeneration: () => true })
    assert.deepEqual(lessonProblems(steps), [])
})

test('the gates open in the order a viewer would meet them', () => {
    const state = { observing: false, workers: true }
    const lesson = new Lesson()
    lesson.setSteps(createLesson({ observing: () => state.observing, workerGeneration: () => state.workers }))
    lesson.next()
    lesson.update()
    assert.equal(lesson.index, 1, 'waits for the observer')
    state.observing = true
    lesson.update()
    assert.equal(lesson.index, 2)
    lesson.next()
    lesson.update()
    assert.equal(lesson.index, 3, 'waits for the workers to be switched off')
    state.workers = false
    lesson.update()
    assert.equal(lesson.index, 4)
})
