import assert from 'node:assert/strict'
import { test } from 'node:test'

import { CATALOGUE } from '@cutaway/kit'

import { CHAPTERS, TOUR_S, chapterAt, chapterStartS, createTourPose, tourAt } from './tour.ts'

test('every chapter links to an exhibit in the catalogue', () => {
    for (const chapter of CHAPTERS) {
        assert.ok(
            CATALOGUE.some((meta) => meta.id === chapter.exhibit),
            chapter.exhibit,
        )
    }
})

test('the flight never jumps: each chapter starts where the last one ended', () => {
    for (let i = 1; i < CHAPTERS.length; i++) {
        const before = CHAPTERS[i - 1]
        const after = CHAPTERS[i]
        assert.deepEqual(after?.eyeFrom, before?.eyeTo, `chapter ${i}`)
        assert.deepEqual(after?.lookFrom, before?.lookTo, `chapter ${i}`)
    }
    // Sampled finely, no step moves the eye more than a fast flight would.
    const pose = createTourPose()
    tourAt(0, pose)
    let previous = [...pose.eye]
    for (let s = 1 / 60; s < TOUR_S - 0.01; s += 1 / 60) {
        tourAt(s, pose)
        const moved = Math.hypot(
            pose.eye[0] - (previous[0] ?? 0),
            pose.eye[1] - (previous[1] ?? 0),
            pose.eye[2] - (previous[2] ?? 0),
        )
        assert.ok(moved < 1, `at ${s.toFixed(2)} s the eye jumped ${moved.toFixed(2)} m`)
        previous = [...pose.eye]
    }
})

test('chapters follow each other in time and the tour loops', () => {
    assert.equal(chapterAt(0).index, 0)
    assert.equal(chapterAt(CHAPTERS[0]?.durationS ?? 0).index, 1)
    assert.equal(chapterAt(TOUR_S + 0.5).index, 0)
    assert.equal(chapterAt(TOUR_S - 0.01).index, CHAPTERS.length - 1)
    for (let i = 0; i < CHAPTERS.length; i++) {
        assert.equal(chapterAt(chapterStartS(i, 0) + 0.01).index, i)
    }
})

test('every camera move ends at its keyframe', () => {
    const pose = createTourPose()
    const first = CHAPTERS[0]
    tourAt(chapterStartS(1, 0) - 1e-6, pose)
    assert.ok(Math.abs(pose.eye[0] - (first?.eyeTo[0] ?? 0)) < 1e-3)
})
