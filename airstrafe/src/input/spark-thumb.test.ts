import assert from 'node:assert/strict'
import { test } from 'node:test'

import { stepsFromRadians } from '../core/math.ts'
import type { Input } from '../core/move.ts'
import { makeCourse } from '../core/play.ts'
import { createRun, createRunner } from '../core/run.ts'
import type { Run } from '../core/run.ts'
import { clonePreset } from '../core/settings.ts'
import { throughSparks } from '../core/spark-bot.ts'
import { collect, createHaul, laySparks } from '../core/sparks.ts'
import type { Haul } from '../core/sparks.ts'
import { createHands, helpTurn } from './steer.ts'
import { createThumbBot, SMALL_PHONE } from './thumb-bot.ts'

const settings = clonePreset('easy')
const course = makeCourse('first-light', settings)
const dares = laySparks(course, 'dare')

const play = (player: (run: Run) => Input): { run: Run; haul: Haul } => {
    const run = createRun(course, settings)
    const step = createRunner(course, settings)
    const haul = createHaul(dares, run)
    while (run.phase !== 'finished' && run.tick < 60 * 128) {
        step(run, player(run))
        collect(dares, haul, run)
    }
    return { run, haul }
}

test('the help for thumbs lets a good thumb reach the dares, and hands none to one that does not try', () => {
    const taken = (tries: boolean): number[] => {
        const hauls = Array.from({ length: 12 }, (_, seed) => {
            const through = throughSparks(dares)
            const mindful = tries ? through : (run: Run): Run => run
            const options = { screen: SMALL_PHONE, oneThumb: false, mindful, helped: through }
            return play(createThumbBot(settings, 'expert', seed + 1, options)).haul
        })
        return dares.map((_, i) => hauls.filter((haul) => haul.taken[i]).length)
    }
    assert.ok(taken(true).every((times) => times >= 2))
    assert.ok(taken(false).every((times) => times === 0))
})

test('it does not play for them: a thumb that lies still or only wiggles never finishes', () => {
    for (const id of ['first-light', 'long-water'] as const) {
        const there = makeCourse(id, settings)
        const step = createRunner(there, settings)
        const dt = 1 / settings.difficulty.tickHz
        for (const degrees of [0, 2, 4, 6, 8, 10, 15]) {
            for (const perS of [0.5, 1, 2]) {
                for (const seed of [1, 2, 3]) {
                    const run = createRun(there, settings)
                    const helped = throughSparks(laySparks(there, 'dare'))
                    const hands = createHands()
                    const pace = 2 * Math.PI * perS
                    let yaw = 0
                    for (let i = 0; i < 90 / dt && run.phase !== 'finished' && run.falls === 0; i += 1) {
                        const keys = hands.keysFor(run, { keys: 0, touching: true }, true, yaw)
                        const turn = ((degrees * Math.PI) / 180) * pace * Math.cos(pace * i * dt + seed) * dt
                        yaw += helpTurn(helped(run), yaw, turn)
                        step(run, { yaw: stepsFromRadians(yaw), keys })
                    }
                    assert.ok(run.phase !== 'finished' || run.falls > 0, `${id}, ${degrees} degrees, ${perS} a second`)
                }
            }
        }
    }
})
