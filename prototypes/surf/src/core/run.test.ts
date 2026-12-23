import assert from 'node:assert/strict'
import { test } from 'node:test'

import { createBot, SKILLS } from './bot.ts'
import type { SkillId } from './bot.ts'
import { buildCourse } from './course.ts'
import type { CourseSpec } from './course.ts'
import { COURSES, FIRST_LIGHT, LONG_WATER } from './courses.ts'
import { stepsFromRadians } from './math.ts'
import { FORWARD, LEFT, RIGHT } from './move.ts'
import { createRun, createRunner, record, replay } from './run.ts'
import type { Run } from './run.ts'
import { clonePreset, steppingOf } from './settings.ts'
import type { PresetId, Settings } from './settings.ts'

const play = (spec: CourseSpec, settings: Settings, skill: SkillId, seed: number, inputs: number[] = []): Run => {
    const course = buildCourse(spec, settings.difficulty)
    const run = createRun(course, settings)
    const step = createRunner(course, settings)
    const bot = createBot(SKILLS[skill], seed)
    const most = 240_000 / steppingOf(settings).wallMs
    while (run.phase !== 'finished' && run.tick < most) {
        const input = bot(run)
        record(inputs, input)
        step(run, input)
    }
    return run
}

const PRESET_IDS: PresetId[] = ['cs16', 'source', 'easy']

for (const spec of COURSES) {
    for (const preset of PRESET_IDS) {
        test(`${spec.id} on ${preset}: some run of the expert bot finishes without a fall`, () => {
            const settings = clonePreset(preset)
            const clean = Array.from({ length: 12 }, (_, seed) => play(spec, settings, 'expert', seed + 1)).filter(
                (run) => run.phase === 'finished' && run.falls === 0,
            )
            assert.ok(clean.length > 0)
        })
    }
}

test('the same inputs give the same run, to the last bit', () => {
    for (const preset of PRESET_IDS) {
        const settings = clonePreset(preset)
        const inputs: number[] = []
        const first = play(LONG_WATER, settings, 'regular', 7, inputs)
        const copy: Settings = structuredClone(settings)
        const course = buildCourse(LONG_WATER, copy.difficulty)
        const again = createRun(course, copy)
        const next = replay(inputs, createRunner(course, copy), again)
        while (next()) {
            // Every recorded step.
        }
        assert.equal(again.tick, first.tick)
        assert.deepEqual(again.mover.position, first.mover.position)
        assert.deepEqual(again.mover.velocity, first.mover.velocity)
        assert.equal(again.timeMs, first.timeMs)
    }
})

test('a different seed gives a different run', () => {
    const settings = clonePreset('source')
    const a = play(FIRST_LIGHT, settings, 'regular', 1)
    const b = play(FIRST_LIGHT, settings, 'regular', 2)
    assert.notDeepEqual(a.mover.position, b.mover.position)
})

const cleanShare = (spec: CourseSpec, settings: Settings, skill: SkillId): number => {
    const runs = Array.from({ length: 40 }, (_, seed) => play(spec, settings, skill, seed + 1))
    return runs.filter((run) => run.falls === 0 && run.phase === 'finished').length / runs.length
}

test('the ranking holds: the lesson is easier than the course, and the easy preset than the engines', () => {
    const source = clonePreset('source')
    assert.ok(cleanShare(FIRST_LIGHT, source, 'regular') > cleanShare(LONG_WATER, source, 'regular'))
    assert.ok(cleanShare(LONG_WATER, clonePreset('easy'), 'regular') > cleanShare(LONG_WATER, source, 'regular'))
    assert.ok(cleanShare(FIRST_LIGHT, source, 'expert') >= cleanShare(FIRST_LIGHT, source, 'beginner'))
})

test('without checkpoints a fall starts the run and its clock again', () => {
    const settings = clonePreset('source')
    settings.difficulty.checkpoints = false
    const course = buildCourse(FIRST_LIGHT, settings.difficulty)
    const run = createRun(course, settings)
    const step = createRunner(course, settings)
    let fell = false
    for (let i = 0; i < 2000 && !fell; i += 1) {
        step(run, { yaw: 0, keys: 1 })
        fell = run.news === 'fall'
    }
    assert.ok(fell, 'holding forward falls')
    assert.equal(run.timeMs, 0)
    assert.equal(run.phase, 'ready')
})

/** A first player who does what the hints say and nothing else: the right key, and a look held at one angle. */
const obey = (settings: Settings, awayDeg: number, wrongKey = false): Run => {
    const course = buildCourse(FIRST_LIGHT, settings.difficulty)
    const run = createRun(course, settings)
    const step = createRunner(course, settings)
    const most = 60_000 / steppingOf(settings).wallMs
    while (run.phase !== 'finished' && run.falls === 0 && run.tick < most) {
        const beside = course.line[run.lineIndex]
        assert.ok(beside)
        const side = course.line.slice(run.lineIndex).find((point) => point.side !== 0)?.side ?? 1
        const key = (side === 1) === wrongKey ? RIGHT : LEFT
        step(run, {
            yaw: stepsFromRadians(beside.heading - (side * awayDeg * Math.PI) / 180),
            keys: run.phase === 'ready' ? FORWARD : key,
        })
    }
    return run
}

test('doing just what the hints say finishes the lesson on Easy, and the assist is why', () => {
    for (const awayDeg of [-1, 0, 2, 5, 8]) {
        const run = obey(clonePreset('easy'), awayDeg)
        assert.equal(run.phase, 'finished', `looking ${awayDeg} degrees away`)
        assert.equal(run.falls, 0)
    }
    const bare = clonePreset('easy')
    bare.difficulty.strafeAssist = 0
    assert.equal(obey(bare, 2).falls, 1)
})

test('full assist gives the wrong key no help', () => {
    const settings = clonePreset('easy')
    settings.difficulty.strafeAssist = 1
    assert.equal(obey(settings, 0, true).falls, 1)
})
