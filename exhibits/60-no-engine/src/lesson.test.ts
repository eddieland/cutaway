import assert from 'node:assert/strict'
import { test } from 'node:test'

import { lessonProblems } from '@cutaway/core'

import { createLesson } from './lesson.ts'

const on = (): boolean => true

test('the script follows the caption rules: at most five, twelve words each', () => {
    const steps = createLesson({ lensOn: on, pieces: on, bundled: on, reuse: on })
    assert.deepEqual(lessonProblems(steps), [])
})
