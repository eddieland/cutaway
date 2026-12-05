import assert from 'node:assert/strict'
import { test } from 'node:test'

import { lessonProblems } from '@cutaway/core'

import { createLesson } from './lesson.ts'

test('the script follows the caption rules: at most five, twelve words each', () => {
    const steps = createLesson({
        placed: () => false,
        taken: () => false,
        lensOn: () => false,
        local: () => true,
        undo: () => true,
    })
    assert.deepEqual(lessonProblems(steps), [])
})
