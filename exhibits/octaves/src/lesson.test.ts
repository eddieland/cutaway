import assert from 'node:assert/strict'
import { test } from 'node:test'

import { lessonProblems } from '@cutaway/core'

import { createLesson } from './lesson.ts'

test('the script follows the caption rules: at most five, twelve words each', () => {
    const steps = createLesson({ exploded: () => false, layering: () => true, smoothing: () => true })
    assert.deepEqual(lessonProblems(steps), [])
})
