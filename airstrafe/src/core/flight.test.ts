import assert from 'node:assert/strict'
import { test } from 'node:test'

import { createForecast, needed } from './flight.ts'
import type { Landing } from './flight.ts'
import { LEFT, RIGHT } from './move.ts'
import { makeBot, makeCourse } from './play.ts'
import { copyRun, createRun, createRunner } from './run.ts'
import type { Run } from './run.ts'
import { clonePreset, steppingOf } from './settings.ts'

const asText = ({ course: _course, mover, ...run }: Run): string => JSON.stringify([run, { ...mover, rampPiece: mover.rampPiece?.name }])

test('the forecast leaves the run as it was, and tells most landings before they come', () => {
    const settings = clonePreset('easy')
    const { wallMs } = steppingOf(settings)
    const ago = Math.round(350 / wallMs)
    const right: boolean[] = []
    for (let seed = 1; seed <= 16; seed += 1) {
        const course = makeCourse('first-light', settings)
        const run = createRun(course, settings)
        const step = createRunner(course, settings)
        const forecast = createForecast(course, settings)
        const bot = makeBot(settings, 'beginner', seed)
        const told: (Landing | null)[] = []
        let inGap = false
        while (run.phase !== 'finished' && run.tick * wallMs < 60_000) {
            const input = { ...bot(run) }
            const speed = Math.hypot(run.mover.velocity.x, run.mover.velocity.z)
            step(run, input)
            const was = run.tick % 50 === 0 ? asText(run) : ''
            told.push(run.tick % 4 === 0 ? forecast(run, input) : (told.at(-1) ?? null))
            assert.equal(run.tick % 50 === 0 ? asText(run) : '', was)
            const side = course.line[run.lineIndex]?.side
            inGap ||= side === 0 && run.section > 0 && !run.mover.onRamp
            const stopped = speed > 200 && Math.hypot(run.mover.velocity.x, run.mover.velocity.z) < speed / 2
            if (run.news === 'fall') {
                inGap = false
            } else if (inGap && (stopped || (run.mover.onRamp && side !== 0))) {
                right.push(told.at(-1 - ago)?.on === (stopped ? 'front' : 'face'))
                inGap = false
            }
        }
    }
    assert.ok(right.length > 20)
    assert.ok(right.filter(Boolean).length / right.length > 0.9)
})

test('on a ramp the light is for whoever leaves the line, and out for whoever surfs well', () => {
    const settings = clonePreset('easy')
    const lit = (skill: 'beginner' | 'expert'): number => {
        let steps = 0
        let on = 0
        for (let seed = 1; seed <= 6; seed += 1) {
            const course = makeCourse('first-light', settings)
            const run = createRun(course, settings)
            const step = createRunner(course, settings)
            const forecast = createForecast(course, settings)
            const bot = makeBot(settings, skill, seed)
            while (run.phase !== 'finished' && run.tick < 8000) {
                const input = { ...bot(run) }
                step(run, input)
                const there = run.tick % 8 === 0 ? forecast(run, input) : null
                if (there?.on === 'ramp') {
                    steps += 1
                    on += needed(there) > 0.3 ? 1 : 0
                }
            }
        }
        return on / steps
    }
    assert.ok(lit('expert') < 0.15, `expert ${lit('expert')}`)
    assert.ok(lit('beginner') > lit('expert') * 2)
})

test('the spot is on the ramp, on the side the player is going to', () => {
    const settings = clonePreset('easy')
    const course = makeCourse('first-light', settings)
    const run = createRun(course, settings)
    const step = createRunner(course, settings)
    const forecast = createForecast(course, settings)
    const bot = makeBot(settings, 'expert', 1)
    while (run.lineIndex < 12) {
        step(run, bot(run))
    }
    const ahead = (turnDeg: number, keys: number): Landing | null =>
        forecast(copyRun(run), { yaw: Math.round((turnDeg / 360) * 65_536 + 65_536) % 65_536, keys })
    // The ridge of the first ramp is on the left.
    const up = ahead(14, LEFT)
    const down = ahead(-14, LEFT)
    assert.ok(up !== null && down !== null)
    assert.ok(up.high > down.high + 20)
    assert.ok(up.at.y > down.at.y)
    assert.ok(ahead(0, RIGHT) !== null)
})

test('there is no spot above the ridge for somebody who is on the far face', () => {
    const settings = clonePreset('easy')
    const course = makeCourse('long-water', settings)
    const run = createRun(course, settings)
    const step = createRunner(course, settings)
    const forecast = createForecast(course, settings)
    let far = 0
    for (let seed = 1; seed <= 3; seed += 1) {
        const bot = makeBot(settings, 'beginner', seed)
        Object.assign(run, createRun(course, settings))
        while (run.phase !== 'finished' && run.tick < 9000) {
            const input = { ...bot(run) }
            // They aim up the face, a little too much.
            input.yaw = (input.yaw + (course.line[run.lineIndex]?.side ?? 0) * 900 + 65_536) % 65_536
            step(run, input)
            const beside = course.line[run.lineIndex]
            const there = run.tick % 4 === 0 && beside !== undefined ? forecast(run, input) : null
            const ramp = course.ramps.find(({ name }) => name === course.sections[beside?.section ?? 0]?.name)
            if (ramp === undefined || beside === undefined) {
                continue
            }
            far += run.mover.onRamp && beside.side !== 0 && -run.astray * beside.side > 130 ? 1 : 0
            if (there?.on === 'ramp') {
                assert.ok(there.at.y < Math.max(ramp.ridge[0].y, ramp.ridge[1].y) + 8)
            }
        }
    }
    assert.ok(far > 50, `only ${far} steps on the far face`)
})
