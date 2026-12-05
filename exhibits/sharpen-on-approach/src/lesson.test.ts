import assert from 'node:assert/strict'
import { test } from 'node:test'

import { lessonProblems } from '@cutaway/core'

import { createLesson } from './lesson.ts'

test('the script follows the caption rules: at most five, twelve words each', () => {
    const steps = createLesson({ sharpest: () => 5, lensOn: () => false, budgetMb: () => 40, streaming: () => true })
    assert.deepEqual(lessonProblems(steps), [])
})
