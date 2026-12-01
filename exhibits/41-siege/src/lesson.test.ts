import assert from 'node:assert/strict'
import { test } from 'node:test'

import { Lesson, lessonProblems } from '@cutaway/core'

import { createLesson } from './lesson.ts'

test('the script follows the caption rules: at most five, twelve words each', () => {
    const steps = createLesson({ towers: () => 0, lensOn: () => false, blocking: () => true })
    assert.deepEqual(lessonProblems(steps), [])
})

test('the gates open in the order a player would meet them', () => {
    const state = { towers: 0, lens: false, blocking: true }
    const lesson = new Lesson()
    lesson.setSteps(
        createLesson({ towers: () => state.towers, lensOn: () => state.lens, blocking: () => state.blocking }),
    )
    lesson.next()
    lesson.update()
    assert.equal(lesson.index, 1, 'waits for towers')
    state.towers = 3
    lesson.update()
    assert.equal(lesson.index, 2)
    lesson.next()
    lesson.update()
    assert.equal(lesson.index, 3, 'waits for the Lens')
    state.lens = true
    lesson.update()
    assert.equal(lesson.index, 4)
    state.blocking = false
    lesson.update()
    assert.equal(lesson.index, 4, 'the last step stays put')
})
