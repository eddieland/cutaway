import assert from 'node:assert/strict'
import { test } from 'node:test'

import { Lesson, lessonProblems } from '@cutaway/core'

import { createLesson } from './lesson.ts'

test('the script follows the caption rules: at most five, twelve words each', () => {
    const steps = createLesson({
        workerDecode: () => true,
        slicedUpload: () => true,
        warmUp: () => true,
        inspected: () => false,
    })
    assert.deepEqual(lessonProblems(steps), [])
})

test('the gates open in the order a viewer would meet them', () => {
    const state = { worker: true, sliced: true, warm: true, inspected: false }
    const lesson = new Lesson()
    lesson.setSteps(
        createLesson({
            workerDecode: () => state.worker,
            slicedUpload: () => state.sliced,
            warmUp: () => state.warm,
            inspected: () => state.inspected,
        }),
    )
    lesson.next()
    lesson.update()
    assert.equal(lesson.index, 1, 'waits for the worker switch')
    state.worker = false
    lesson.update()
    assert.equal(lesson.index, 2)
    lesson.update()
    assert.equal(lesson.index, 2, 'waits for a flag to be opened')
    state.inspected = true
    lesson.update()
    assert.equal(lesson.index, 3)
    state.warm = false
    lesson.update()
    assert.equal(lesson.index, 4, 'the last step stays put')
})
