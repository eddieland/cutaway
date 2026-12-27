import assert from 'node:assert/strict'
import { test } from 'node:test'

import { makeBot, makeCourse } from '../core/play.ts'
import { createRun, createRunner } from '../core/run.ts'
import { clonePreset, steppingOf } from '../core/settings.ts'
import { createBody, createFeet } from './body.ts'
import type { Touchdown } from './body.ts'

const landings = (skill: 'beginner' | 'expert', seeds: number): Touchdown[] => {
    const settings = clonePreset('source')
    const course = makeCourse('first-light', settings)
    const { wallMs } = steppingOf(settings)
    const step = createRunner(course, settings)
    const all: Touchdown[] = []
    for (let seed = 1; seed <= seeds; seed += 1) {
        const run = createRun(course, settings)
        const bot = makeBot(settings, skill, seed)
        const feet = createFeet()
        while (run.phase !== 'finished' && run.tick < 9000) {
            const velocity = { ...run.mover.velocity }
            step(run, bot(run))
            const touchdown = feet.after(run, velocity, wallMs)
            if (touchdown !== null) {
                all.push(touchdown)
            }
        }
    }
    return all
}

test('an expert lands nearly every transfer clean, a beginner some, and the first drop never counts', () => {
    const transfers = 3
    const clean = (skill: 'beginner' | 'expert'): number => landings(skill, 8).filter((one) => one.clean > 0.5).length / 8
    assert.ok(clean('expert') > transfers * 0.75, `expert ${clean('expert')}`)
    assert.ok(clean('beginner') < clean('expert') * 0.8, `beginner ${clean('beginner')}`)
    assert.equal(landings('expert', 1)[0]?.clean, 0)
})

const film = (body: ReturnType<typeof createBody>, frameMs: number, seconds: number): { drop: number; push: number }[] =>
    Array.from({ length: Math.round((seconds * 1000) / frameMs) }, () => {
        body.move(frameMs, 0, true)
        return { drop: body.now.drop, push: body.now.push }
    })

test('the knees give and are up again within a third of a second, at any frame rate', () => {
    for (const frameMs of [1000 / 144, 1000 / 60, 1000 / 30]) {
        const body = createBody(() => false)
        body.land({ impact: 350, isTransfer: true, clean: 1 })
        const frames = film(body, frameMs, 1.5)
        const deepest = Math.max(...frames.map(({ drop }) => drop))
        assert.ok(deepest > 5 && deepest < 10, `${deepest} at ${frameMs}`)
        assert.ok(frames.every(({ drop }) => drop > -0.2))
        assert.ok(frames.slice(Math.round(330 / frameMs)).every(({ drop }) => drop < 1))
        const widest = Math.max(...frames.map(({ push }) => push))
        assert.ok(widest > 2.5 && widest < 5)
        assert.ok((frames.at(-1)?.push ?? 9) < 0.3)
    }
})

test('a picture that is asked to be calm does not drop and is not pushed', () => {
    const body = createBody(() => true)
    body.land({ impact: 500, isTransfer: true, clean: 1 })
    assert.ok(film(body, 16, 1).every(({ drop, push }) => drop === 0 && push === 0))
})

test('three hard landings at once give no more than one', () => {
    const body = createBody(() => false)
    let deepest = 0
    for (let i = 0; i < 3; i += 1) {
        body.land({ impact: 900, isTransfer: false, clean: 0 })
        deepest = Math.max(deepest, ...film(body, 16, 0.064).map(({ drop }) => drop))
    }
    assert.ok(deepest < 11, `${deepest}`)
})

test('a tremble on a ramp is not the air, and a new run stands on none', () => {
    const settings = clonePreset('source')
    const course = makeCourse('first-light', settings)
    const { wallMs } = steppingOf(settings)
    const step = createRunner(course, settings)
    const run = createRun(course, settings)
    const bot = makeBot(settings, 'expert', 1)
    const feet = createFeet()
    assert.ok(!feet.isDown())
    let raw = 0
    let felt = 0
    let was = [false, false]
    while (run.phase !== 'finished') {
        const velocity = { ...run.mover.velocity }
        step(run, bot(run))
        feet.after(run, velocity, wallMs)
        const now = [run.mover.onRamp, feet.isDown()]
        raw += now[0] === was[0] ? 0 : 1
        felt += now[1] === was[1] ? 0 : 1
        was = now
    }
    assert.ok(raw > 40, `${raw}`)
    assert.ok(felt <= 12, `${felt}`)
})

test('a run that is taken over on a ramp stands on it at once', () => {
    const feet = createFeet()
    feet.begin(true)
    assert.ok(feet.isDown())
    feet.begin(false)
    assert.ok(!feet.isDown())
})
