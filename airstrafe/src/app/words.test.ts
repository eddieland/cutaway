import assert from 'node:assert/strict'
import { test } from 'node:test'

import { JET, LEFT, RIGHT, SKI } from '../core/move.ts'
import { makeCourse } from '../core/play.ts'
import { clonePreset } from '../core/settings.ts'
import { layoutPad } from '../input/pad.ts'
import { BUTTON_NAMES, fallText, helpFor, holdWord, readyHint, sectionHint, startHint } from './words.ts'
import type { Hand } from './words.ts'

const HANDS: Hand[] = ['touch', 'thumb', 'gamepad']
const COURSES = (['first-light', 'long-water', 'open-hills'] as const).map((id) =>
    makeCourse(id, clonePreset(id === 'open-hills' ? 'ski' : 'easy')),
)
const KEY = /\b(?:[ADWRTM]|Space|Shift|Esc)\b|mouse|right button/u
const SCREEN = { width: 800, height: 360, safe: { top: 0, right: 0, bottom: 0, left: 0 } }

const saidTo = (hand: Hand): string[] => [
    ...COURSES.flatMap((course) => [
        startHint(hand, course),
        ...course.sections.map((_, i) => sectionHint(hand, course, i)),
    ]),
    ...[LEFT, RIGHT, SKI, JET].flatMap((key) => [holdWord(hand, key), readyHint(hand, key)]),
    ...(['start', 'forward', 'key', 'bottom', 'top', 'low', 'slow'] as const).map((why) => fallText(hand, { why, key: LEFT, section: 1 }, 1)),
    fallText(hand, { why: 'key', key: LEFT, section: 1 }, 2),
    fallText(hand, null, 1),
    helpFor(hand, false),
    helpFor(hand, true),
]

test('nothing said to a thumb or a controller names a key', () => {
    for (const hand of HANDS) {
        for (const text of saidTo(hand)) {
            assert.doesNotMatch(text, KEY, hand)
        }
    }
})

test('a hint for touch only names buttons that are on the screen', () => {
    for (const hand of ['touch', 'thumb'] as const) {
        for (const course of COURSES) {
            const skiing = course.terrain !== null
            const shown = layoutPad(SCREEN, { size: 1, skiing, oneThumb: hand === 'thumb' }).map(
                ({ id }) => BUTTON_NAMES[id],
            )
            const said = [startHint(hand, course), ...course.sections.map((_, i) => sectionHint(hand, course, i))]
            for (const name of said.join(' ').match(/\b[A-Z]{3,}\b/gu) ?? []) {
                assert.ok(shown.some((one) => one === name), `${hand}, ${course.spec.id}: ${name}`)
            }
        }
    }
})

test('on every course a player without a keyboard is told how to start', () => {
    for (const hand of HANDS) {
        for (const course of COURSES) {
            assert.notEqual(startHint(hand, course), '')
        }
    }
})
