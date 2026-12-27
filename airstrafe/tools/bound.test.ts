import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'

import { makeCourse } from '../src/core/play.ts'
import { createRun, createRunner, replay } from '../src/core/run.ts'
import { clonePreset } from '../src/core/settings.ts'
import { unpackSteps } from '../src/ladder/plans.ts'
import type { PlanFile } from '../src/ladder/plans.ts'
import { boundMs, shortest } from './bound.ts'

test('Alien stays inside what the bound allows at every step: speed for the height, way and time', () => {
    for (const courseId of ['first-light', 'long-water'] as const) {
        for (const preset of ['source', 'cs16'] as const) {
            const settings = clonePreset(preset)
            const course = makeCourse(courseId, settings)
            const file = new URL(`../src/ladder/plans/${courseId}-${preset}.json`, import.meta.url)
            for (const plan of (JSON.parse(readFileSync(file, 'utf8')) as PlanFile).plans) {
                const run = createRun(course, settings)
                const next = replay(unpackSteps(plan.steps), createRunner(course, settings), run)
                const { position: p, velocity: v } = run.mover
                let start: Parameters<typeof boundMs>[2] | null = null
                let steps = 0
                let way = 0
                let last = { x: p.x, z: p.z }
                while (next()) {
                    if (run.phase === 'ready') {
                        last = { x: p.x, z: p.z }
                        continue
                    }
                    start ??= { ...p, speed: Math.hypot(v.x, v.z), rise: v.y }
                    way += steps === 0 ? 0 : Math.hypot(p.x - last.x, p.z - last.z)
                    last = { x: p.x, z: p.z }
                    const most: number =
                        start.speed ** 2 +
                        start.rise ** 2 +
                        2 * settings.difficulty.gravity * (start.y - p.y) +
                        steps * settings.engine.airSpeedCap ** 2
                    const has = v.x ** 2 + v.y ** 2 + v.z ** 2
                    assert.ok(has < most * 1.001 + 1, `${courseId}, ${preset}, step ${steps}: ${has} of ${most}`)
                    steps += 1
                }
                assert.ok(start !== null)
                assert.ok(way >= shortest(course, start))
                assert.ok((boundMs(course, settings, start) ?? Infinity) < plan.timeMs)
            }
        }
    }
})

test('there is no bound where the strafe assist or the jet pushes too', () => {
    const settings = clonePreset('easy')
    const start = { x: 0, y: 0, z: 0, speed: 800, rise: 0 }
    assert.equal(boundMs(makeCourse('first-light', settings), settings, start), null)
})
