import assert from 'node:assert/strict'
import { test } from 'node:test'

import { Lesson, lessonProblems } from './lesson.ts'

test('steps forward and back, and reports changes', () => {
    const lesson = new Lesson()
    const seen: number[] = []
    lesson.changed.on((i) => {
        seen.push(i)
    })
    lesson.setSteps([{ caption: 'one' }, { caption: 'two' }, { caption: 'three' }])
    assert.equal(lesson.next(), true)
    assert.equal(lesson.next(), true)
    assert.equal(lesson.next(), false)
    assert.equal(lesson.prev(), true)
    assert.deepEqual(seen, [0, 1, 2, 1])
})

test('a gate blocks until done, then the lesson advances by itself', () => {
    let frozen = false
    let entered = 0
    const lesson = new Lesson()
    lesson.setSteps([
        { caption: 'tap freeze', gate: { hint: 'Tap Freeze', done: () => frozen } },
        {
            caption: 'now look',
            enter: () => {
                entered += 1
            },
        },
    ])
    assert.equal(lesson.next(), false)
    lesson.update()
    assert.equal(lesson.index, 0)
    frozen = true
    lesson.update()
    assert.equal(lesson.index, 1)
    assert.equal(entered, 1)
})

test('start index is clamped', () => {
    const lesson = new Lesson()
    lesson.setSteps([{ caption: 'a' }, { caption: 'b' }], 9)
    assert.equal(lesson.index, 1)
})

test('the caption rules are checked', () => {
    assert.deepEqual(lessonProblems([{ caption: 'Short and sweet.' }]), [])
    const long = 'one two three four five six seven eight nine ten eleven twelve thirteen'
    assert.equal(lessonProblems([{ caption: long }]).length, 1)
    const six = Array.from({ length: 6 }, () => ({ caption: 'x' }))
    assert.equal(lessonProblems(six).length, 1)
})
