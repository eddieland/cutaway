import assert from 'node:assert/strict'
import { test } from 'node:test'

import { lessonProblems } from '@cutaway/core'

import { createLesson } from './lesson.ts'

test('the script follows the caption rules: at most five, twelve words each', () => {
    const steps = createLesson({
        lensOn: () => false,
        contradictions: () => 0,
        backtracking: () => true,
        holes: () => 0,
        random: () => false,
    })
    assert.deepEqual(lessonProblems(steps), [])
})
