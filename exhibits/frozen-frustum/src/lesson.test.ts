import assert from 'node:assert/strict'
import { test } from 'node:test'

import { Lesson, lessonProblems } from '@cutaway/core'

import { createLesson } from './lesson.ts'

test('the script follows the caption rules: at most five, twelve words each', () => {
    const steps = createLesson({ frozen: () => false, turnedRad: () => 0, culling: () => true })
    assert.deepEqual(lessonProblems(steps), [])
})

test('the gates open in the order a viewer would meet them', () => {
    const state = { frozen: false, turned: 0, culling: true }
    const lesson = new Lesson()
    lesson.setSteps(
        createLesson({
            frozen: () => state.frozen,
            turnedRad: () => state.turned,
            culling: () => state.culling,
        }),
    )
    lesson.next()
    lesson.update()
    assert.equal(lesson.index, 1, 'waits for Freeze')
    state.frozen = true
    lesson.update()
    assert.equal(lesson.index, 2)
    lesson.update()
    assert.equal(lesson.index, 2, 'waits for the turn')
    state.turned = 1
    lesson.update()
    assert.equal(lesson.index, 3)
    lesson.next()
    state.culling = false
    lesson.update()
    assert.equal(lesson.index, 4, 'the last step stays put')
})
