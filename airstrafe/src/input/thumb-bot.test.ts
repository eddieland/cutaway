import assert from 'node:assert/strict'
import { test } from 'node:test'

import { stepsFromRadians } from '../core/math.ts'
import { LEFT, RIGHT } from '../core/move.ts'
import { makeCourse, playBot } from '../core/play.ts'
import type { CourseId } from '../core/play.ts'
import { createRun, createRunner } from '../core/run.ts'
import type { Run } from '../core/run.ts'
import { clonePreset } from '../core/settings.ts'
import { createHands, helpTurn } from './steer.ts'
import { playThumb, SMALL_PHONE } from './thumb-bot.ts'

const SEEDS = Array.from({ length: 120 }, (_, i) => i + 1)
const isClean = (run: Run): boolean => run.phase === 'finished' && run.falls === 0
const share = (runs: Run[]): number => runs.filter((run) => isClean(run)).length / runs.length

for (const oneThumb of [false, true]) {
    test(`on Easy, a beginner's ${oneThumb ? 'one thumb does' : 'two thumbs do'} as well as a beginner's mouse`, () => {
        const settings = clonePreset('easy')
        const mouse = share(SEEDS.map((seed) => playBot('first-light', settings, 'beginner', seed)))
        const options = { screen: SMALL_PHONE, oneThumb }
        const thumb = share(SEEDS.map((seed) => playThumb('first-light', settings, 'beginner', seed, options)))
        assert.ok(thumb >= mouse, `${thumb} against ${mouse}`)
    })
}

/** A thumb that slides back and forth and looks at nothing, while the right key is held for it. */
const wiggle = (id: CourseId, seed: number, degrees: number, perS: number): Run => {
    const settings = clonePreset('easy')
    const course = makeCourse(id, settings)
    const run = createRun(course, settings)
    const step = createRunner(course, settings)
    const hands = createHands()
    const dt = 1 / settings.difficulty.tickHz
    const pace = 2 * Math.PI * perS
    let yaw = 0
    for (let i = 0; i < 90 / dt && run.phase !== 'finished' && run.falls === 0; i += 1) {
        const keys = hands.keysFor(run, { keys: 0, touching: true }, true, yaw)
        yaw += helpTurn(run, yaw, ((degrees * Math.PI) / 180) * pace * Math.cos(pace * i * dt + seed) * dt)
        step(run, { yaw: stepsFromRadians(yaw), keys })
    }
    return run
}

test('the help does not play the game: a thumb that lies still or only wiggles never finishes', () => {
    for (const id of ['first-light', 'long-water'] as const) {
        for (const degrees of [0, 2, 4, 6, 8, 10, 15]) {
            for (const perS of [0.5, 1, 2]) {
                const clean = share([1, 2, 3, 4, 5, 6].map((seed) => wiggle(id, seed, degrees, perS)))
                assert.equal(clean, 0, `${id}, ${degrees} degrees, ${perS} a second`)
            }
        }
    }
})

test('without the strafe assist, on skis and on the platform, a drag turns just what it says', () => {
    const at = (preset: 'easy' | 'source' | 'ski', phase: Run['phase']): number => {
        const settings = clonePreset(preset)
        const run = createRun(makeCourse(preset === 'ski' ? 'open-hills' : 'first-light', settings), settings)
        run.phase = phase
        run.mover.rampPiece = run.course.brushes[1] ?? null
        return helpTurn(run, 0, 0.01)
    }
    assert.equal(at('source', 'running'), 0.01)
    assert.equal(at('ski', 'running'), 0.01)
    assert.equal(at('easy', 'ready'), 0.01)
    assert.ok(at('easy', 'running') < 0.01)
})

test('in a gap the one-thumb game steers toward the next ramp, and then holds that ramp', () => {
    const settings = clonePreset('easy')
    const run = createRun(makeCourse('first-light', settings), settings)
    run.phase = 'running'
    run.placed = null
    run.lineIndex = run.course.line.findIndex((point, i) => i > 3 && point.side === 0)
    const hands = createHands()
    const pick = (astray: number): number => {
        run.astray = astray
        return hands.keysFor(run, { keys: 0, touching: true }, true, 0)
    }
    assert.equal(pick(0), RIGHT, 'the next ramp is a left face')
    assert.equal(pick(40), LEFT, 'left the last one low, to the right of the line')
    assert.equal(pick(-40), RIGHT)
})
