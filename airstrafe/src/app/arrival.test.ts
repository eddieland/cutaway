import assert from 'node:assert/strict'
import { test } from 'node:test'

import { makeCourse } from '../core/play.ts'
import { PRESETS } from '../core/settings.ts'
import { againstBest, againstRival, mapOf, partsOf, spotOf, teacherOf } from './arrival.ts'
import type { Other } from './arrival.ts'

const RUN = { timeMs: 21_000, splitsMs: [6000, 12_000, 17_000, 21_000], fallsBySection: [0, 1, 0, 0] }
const other = (who: Other['who'], ...splitsMs: number[]): Other => ({ who, label: who, splitsMs })
const BOT = other('bot', 6500, 10_500, 15_000, 19_000)

test('the spot is where the most time went, not where the run was last behind', () => {
    const parts = partsOf(RUN.splitsMs, RUN.fallsBySection, BOT)
    assert.deepEqual(parts.map(({ lostMs }) => lostMs), [-500, 2000, 500, 0])
    assert.deepEqual(spotOf(parts), { section: 1, ms: 6000, falls: 1, lostMs: 2000 })
    assert.equal(spotOf(partsOf(RUN.splitsMs, [], { ...BOT, splitsMs: RUN.splitsMs })), null)
    assert.equal(spotOf(partsOf(RUN.splitsMs, [], null)), null)
    // A run on another cut of the course says nothing.
    assert.equal(spotOf(partsOf(RUN.splitsMs, [], { ...BOT, splitsMs: [1, 2] })), null)
})

test('who shows it was faster, and the rival who was raced comes first', () => {
    const slow = other('pip', 7000, 14_000, 20_000, 30_000)
    const sable = other('sable', 5000, 9000, 13_000, 17_000)
    assert.equal(teacherOf(RUN, [BOT, sable])?.teacher.who, 'bot')
    assert.equal(teacherOf(RUN, [slow, sable])?.teacher.who, 'sable')
    assert.equal(teacherOf(RUN, [null, sable])?.teacher.who, 'sable')
    assert.equal(teacherOf(RUN, [slow, null]), null)
    assert.equal(teacherOf(RUN, []), null)
})

test('one line against the best and one against the rival', () => {
    assert.deepEqual(againstBest(20_000, null), { text: 'A first time to beat', good: true })
    assert.deepEqual(againstBest(20_000, 20_420), { text: 'A new best, by 0.42\u00A0s', good: true })
    assert.deepEqual(againstBest(20_000, 19_200), { text: '0.80\u00A0s off your best', good: false })
    assert.deepEqual(againstBest(20_000, 20_001), { text: 'Level with your best', good: true })
    assert.deepEqual(againstRival(20_000, { ...BOT, label: 'the bot' }), { text: '1.00\u00A0s behind the bot', good: false })
    assert.deepEqual(againstRival(18_500, { ...BOT, label: 'Sable' }), { text: '0.50\u00A0s ahead of Sable', good: true })
})

test('the map holds every section of every course, from left to right, without holes', () => {
    for (const [id, preset] of [['first-light', 'easy'], ['long-water', 'source'], ['open-hills', 'ski']] as const) {
        const course = makeCourse(id, PRESETS[preset])
        const { width, height, sections } = mapOf(course)
        assert.equal(sections.length, course.sections.length)
        const points = sections.map((one) => one.trim().split(' ').map((point) => point.split(',').map(Number)))
        for (const [i, one] of points.entries()) {
            assert.ok(one.length > 1, `${id} ${i}`)
            assert.ok(one.every(([x = -1, y = -1]) => x >= 0 && x <= width && y >= 0 && y <= height), `${id} ${i}`)
            assert.deepEqual(one.at(-1), points[i + 1]?.[0] ?? one.at(-1))
        }
        assert.ok((points[0]?.[0]?.[0] ?? 0) < (points.at(-1)?.at(-1)?.[0] ?? 0))
    }
})
