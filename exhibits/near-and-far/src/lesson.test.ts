import assert from 'node:assert/strict'
import { test } from 'node:test'

import { Lesson, lessonProblems } from '@cutaway/core'

import { createLesson } from './lesson.ts'
import type { LessonStage } from './lesson.ts'

/** The exhibit's controls as the lesson sees them, with the defaults of a fresh visit. */
function createStage() {
    const state = {
        frozen: false,
        perPart: true,
        together: true,
        allowedPx: 1,
        lens: 'wipe',
        chain: 524_288,
        drawn: 0,
        // How many times the lesson has put the camera back on the hill.
        toHill: 0,
    }
    const stage: LessonStage = {
        frozen: () => state.frozen,
        levelPerPart: () => state.perPart,
        together: () => state.together,
        chainTriangles: () => state.chain,
        drawnTriangles: () => state.drawn,
        setFrozen(on) {
            state.frozen = on
        },
        setLevelPerPart(on) {
            state.perPart = on
        },
        setTogether(on) {
            state.together = on
        },
        setAllowedPx(px) {
            state.allowedPx = px
        },
        setLens(mode) {
            state.lens = mode
        },
        toHill() {
            state.toHill += 1
        },
    }
    return { state, stage }
}

test('the script follows the caption rules: at most five, twelve words each', () => {
    assert.deepEqual(lessonProblems(createLesson(createStage().stage)), [])
})

test('mounting changes no control: the first step stages nothing', () => {
    const { state, stage } = createStage()
    state.frozen = true
    state.perPart = false
    state.together = false
    state.allowedPx = 8
    state.lens = 'off'
    new Lesson().setSteps(createLesson(stage))
    assert.deepEqual(
        [state.frozen, state.perPart, state.together, state.allowedPx, state.lens],
        [true, false, false, 8, 'off'],
        'a link that sets the controls keeps them',
    )
})

test('a link that freezes with one level for the island is followed, not undone', () => {
    // The capture's `broken` shot, and any link to the break: both gates are open on arrival, and the lesson
    // walks through them to the step that names what is on screen.
    const { state, stage } = createStage()
    state.frozen = true
    state.perPart = false
    const lesson = new Lesson()
    lesson.setSteps(createLesson(stage))
    for (let step = 0; step < 4; step++) {
        lesson.update()
    }
    assert.equal(lesson.index, 2)
    assert.deepEqual([state.frozen, state.perPart], [true, false])
    // The same for a visitor who chose one level before freezing.
    const second = createStage()
    second.state.perPart = false
    const walked = new Lesson()
    walked.setSteps(createLesson(second.stage))
    walked.update()
    assert.equal(walked.index, 0)
    second.state.frozen = true
    walked.update()
    walked.update()
    assert.equal(walked.index, 2)
    assert.equal(second.state.perPart, false)
})

test('the gates open in the order a visitor meets them, and each step stages its own controls', () => {
    const { state, stage } = createStage()
    const lesson = new Lesson()
    lesson.setSteps(createLesson(stage))
    lesson.update()
    assert.equal(lesson.index, 0, 'waits for Freeze')
    state.frozen = true
    lesson.update()
    assert.equal(lesson.index, 1)
    lesson.update()
    assert.equal(lesson.index, 1, 'waits for one level')
    state.perPart = false
    lesson.update()
    assert.equal(lesson.index, 2)
    lesson.update()
    assert.equal(lesson.index, 2, 'the answer waits to be read')

    lesson.next()
    assert.equal(lesson.index, 3)
    assert.deepEqual(
        [state.frozen, state.perPart, state.allowedPx, state.lens],
        [false, true, 8, 'off'],
        'thawed, per part, coarse, and no Lens to hide a hole in',
    )
    assert.equal(lesson.current()?.gate?.hint, 'Controls, then Groups switch together')
    lesson.update()
    assert.equal(lesson.index, 3, 'groups switching together is where it starts, not the answer')
    state.together = false
    for (let step = 0; step < 600; step++) {
        lesson.update()
    }
    assert.equal(lesson.index, 3, 'the tear stays for as long as the visitor leaves it: no clock mends it')
    assert.equal(lesson.current()?.gate?.hint, 'Find a hole, then switch it on')
    state.together = true
    lesson.update()
    assert.equal(lesson.index, 4, 'mended by the visitor')
    assert.deepEqual([state.together, state.allowedPx, state.lens], [true, 1, 'wipe'], 'back to a pixel, Lens back')

    state.drawn = 4748
    state.chain = 16_383
    assert.equal(lesson.gateOpen(), false, 'the simpler model still draws more')
    state.chain = 4095
    assert.equal(lesson.gateOpen(), true)
    lesson.update()
    assert.equal(lesson.index, 4, 'the last step stays put')
    // Further out the clusters are ahead again from some sides (4,007 against 4,095): the step is done all the same.
    state.drawn = 4007
    assert.equal(lesson.gateOpen(), true, 'once is enough')
})

test('only a surface that could tear counts: one level for the island cannot', () => {
    const { state, stage } = createStage()
    const lesson = new Lesson()
    lesson.setSteps(createLesson(stage))
    lesson.goTo(3)
    state.perPart = false
    state.together = false
    lesson.update()
    state.together = true
    lesson.update()
    assert.equal(lesson.index, 3, 'nothing tore')
    state.perPart = true
    state.together = false
    lesson.update()
    state.together = true
    lesson.update()
    assert.equal(lesson.index, 4)
})

test('a step reached from a link or by stepping back sets what it needs, and asks its question again', () => {
    const { state, stage } = createStage()
    const lesson = new Lesson()
    lesson.setSteps(createLesson(stage))
    lesson.goTo(2)
    assert.deepEqual([state.frozen, state.perPart], [true, false])
    lesson.goTo(1)
    assert.deepEqual([state.frozen, state.perPart], [true, true])
    assert.equal(lesson.gateOpen(), false, 'stepping back does not bounce forward again')
    lesson.update()
    assert.equal(lesson.index, 1)
    // Back to the start and forward again: nothing was answered in between, and nothing is reset.
    lesson.goTo(0)
    state.frozen = false
    lesson.update()
    assert.equal(lesson.index, 0)
    state.frozen = true
    lesson.update()
    assert.equal(lesson.index, 1)
    assert.equal(state.perPart, true)

    // The fourth step tore and mended once already: reached again, it waits for a new tear.
    lesson.goTo(3)
    state.together = false
    lesson.update()
    state.together = true
    lesson.update()
    assert.equal(lesson.index, 4)
    lesson.goTo(3)
    lesson.update()
    assert.equal(lesson.index, 3)
    // And the last step, reached by a link with the surface torn, mends it.
    state.together = false
    lesson.goTo(4)
    assert.equal(state.together, true)
    // Having caught up once is forgotten on arriving again.
    state.drawn = 4748
    state.chain = 4095
    assert.equal(lesson.gateOpen(), true)
    lesson.goTo(3)
    lesson.goTo(4)
    state.chain = 16_383
    assert.equal(lesson.gateOpen(), false)
})

test('before the GPU has answered, nothing drawn is not a simpler model doing as well', () => {
    const { state, stage } = createStage()
    const lesson = new Lesson()
    lesson.setSteps(createLesson(stage), 4)
    state.chain = 0
    state.drawn = 0
    assert.equal(lesson.gateOpen(), false)
})

test('stepping back undoes what the later steps staged, so the earlier captions are true again', () => {
    const { state, stage } = createStage()
    const lesson = new Lesson()
    lesson.setSteps(createLesson(stage))
    state.frozen = true
    lesson.update()
    state.perPart = false
    lesson.update()
    lesson.next()
    assert.equal(lesson.index, 3)
    assert.deepEqual([state.allowedPx, state.lens, state.toHill], [8, 'off', 0], 'forward, the camera is left alone')
    // Back to "White": at 8 px the one level is a coarser one, and without the Lens no level has a color.
    lesson.prev()
    assert.equal(lesson.index, 2)
    assert.deepEqual([state.frozen, state.perPart, state.allowedPx, state.lens], [true, false, 1, 'wipe'])
    assert.equal(state.toHill, 1, 'and from where a hole was looked for it need not be white either')
    // Straight back to the question, as a jump would: the same two are put back there too.
    lesson.goTo(3)
    lesson.goTo(1)
    assert.deepEqual([state.perPart, state.allowedPx, state.lens], [true, 1, 'wipe'])
    assert.equal(lesson.gateOpen(), false)
})

test('a link that sets the error or the Lens keeps them on the steps it walks through', () => {
    const { state, stage } = createStage()
    state.frozen = true
    state.perPart = false
    state.allowedPx = 8
    state.lens = 'off'
    const lesson = new Lesson()
    lesson.setSteps(createLesson(stage))
    for (let step = 0; step < 4; step++) {
        lesson.update()
    }
    assert.equal(lesson.index, 2)
    assert.deepEqual([state.allowedPx, state.lens, state.toHill], [8, 'off', 0])
    // And a link straight to a step: nothing came before it to undo.
    const second = createStage()
    second.state.allowedPx = 4
    second.state.lens = 'off'
    new Lesson().setSteps(createLesson(second.stage), 2)
    assert.deepEqual([second.state.allowedPx, second.state.lens, second.state.toHill], [4, 'off', 0])
})

test('back from the far end, the fourth step is on the hill again, where a hole can be found', () => {
    const { state, stage } = createStage()
    const lesson = new Lesson()
    lesson.setSteps(createLesson(stage), 3)
    assert.equal(state.toHill, 0, 'reached by a link, the camera stays where the link put it')
    state.together = false
    lesson.update()
    state.together = true
    lesson.update()
    assert.equal(lesson.index, 4)
    assert.equal(state.toHill, 0)
    lesson.prev()
    assert.equal(lesson.index, 3)
    assert.equal(state.toHill, 1)
})

test('the fourth hint names the switch that is in the way: one level for the island cannot tear', () => {
    const { state, stage } = createStage()
    const lesson = new Lesson()
    lesson.setSteps(createLesson(stage), 3)
    assert.equal(lesson.current()?.gate?.hint, 'Controls, then Groups switch together')
    state.perPart = false
    state.together = false
    lesson.update()
    assert.equal(lesson.index, 3)
    assert.equal(lesson.current()?.gate?.hint, 'Switch Level per part on')
    state.perPart = true
    lesson.update()
    assert.equal(lesson.current()?.gate?.hint, 'Find a hole, then switch it on')
    // Torn once, the step is waiting for the mend whichever way the first switch is now.
    state.perPart = false
    assert.equal(lesson.current()?.gate?.hint, 'Find a hole, then switch it on')
})
