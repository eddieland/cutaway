import assert from 'node:assert/strict'
import { test } from 'node:test'

import { lessonProblems } from '@cutaway/core'

import { createLesson } from './lesson.ts'

test('the script follows the caption rules: at most five, twelve words each', () => {
    const steps = createLesson({ unfolded: () => false, lensOn: () => false, even: () => true, cube: () => true })
    assert.deepEqual(lessonProblems(steps), [])
})
