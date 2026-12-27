import assert from 'node:assert/strict'
import { test } from 'node:test'

import { FORWARD, LEFT, RESPAWN, RIGHT } from './move.ts'
import type { Input } from './move.ts'
import { makeBot, makeCourse } from './play.ts'
import type { CourseId } from './play.ts'
import { createRun, createRunner } from './run.ts'
import type { Run } from './run.ts'
import { clonePreset } from './settings.ts'
import type { PresetId } from './settings.ts'
import { createWitness } from './why.ts'
import type { Fall } from './why.ts'

type Spoil = (run: Run, input: Input) => void
const SURF: PresetId[] = ['easy', 'source', 'cs16']

/** An expert who makes one mistake on purpose, until the first fall. One answer for each of `count` experts who fell. */
const spoiled = (preset: PresetId, spoil: Spoil, count = 3, id: CourseId = 'first-light'): (Fall | null)[] => {
    const settings = clonePreset(preset)
    const course = makeCourse(id, settings)
    const falls: (Fall | null)[] = []
    for (let seed = 1; seed <= count * 2 && falls.length < count; seed += 1) {
        const run = createRun(course, settings)
        const step = createRunner(course, settings)
        const witness = createWitness(course, settings)
        const bot = makeBot(settings, 'expert', seed)
        while (run.phase !== 'finished' && run.tick < 6000 && run.falls === 0) {
            const input = { ...bot(run) }
            spoil(run, input)
            step(run, input)
            const fall = witness.after(run, input)
            if (run.news === 'fall') {
                falls.push(fall)
            } else {
                assert.equal(fall, null)
            }
        }
    }
    assert.ok(falls.length > 0, 'the mistake makes nobody fall')
    return falls
}
const turned = (input: Input, degrees: number): void => {
    input.yaw = (input.yaw + Math.round((degrees / 360) * 65_536) + 65_536) % 65_536
}
const all = (falls: (Fall | null)[], why: Fall['why'], where: string = why): void => {
    assert.deepEqual(
        falls.map((fall) => fall?.why),
        falls.map(() => why),
        where,
    )
}

test('a fall says the mistake that was made', () => {
    all(
        spoiled('source', (_, input) => {
            input.keys = FORWARD
        }),
        'forward',
    )
    all(
        spoiled('source', (run, input) => {
            // Straight off the side of the platform.
            input.yaw = run.section === 0 && run.lineIndex === 0 ? 16_384 : input.yaw
        }),
        'start',
    )
    for (const [degrees, why] of [
        [26, 'bottom'],
        [-34, 'top'],
        [9, 'low'],
    ] as const) {
        const falls = spoiled('source', (run, input) => {
            turned(input, run.section === 1 ? degrees : 0)
        })
        all(falls, why)
        assert.ok(falls.every((fall) => fall?.section === 1))
    }
})

test('the wrong key, or none, is named on every ramp, with the right one', () => {
    for (const preset of SURF) {
        for (const section of [0, 1, 2, 3]) {
            const right = section % 2 === 0 ? LEFT : RIGHT
            for (const keys of [0, right === LEFT ? RIGHT : LEFT]) {
                const falls = spoiled(preset, (run, input) => {
                    const beside = run.course.line[run.lineIndex]
                    input.keys = beside?.section === section && beside.side !== 0 ? keys : input.keys
                })
                all(falls, 'key', `${preset} ramp ${section} keys ${keys}`)
                assert.ok(falls.every((fall) => fall?.key === right && fall.section === section))
            }
        }
    }
})

test('back to the checkpoint because the player wants to is no mistake', () => {
    for (const preset of SURF) {
        for (const atMs of [650, 1500, 3000]) {
            assert.deepEqual(
                spoiled(preset, (run, input) => {
                    input.keys |= run.timeMs >= atMs ? RESPAWN : 0
                }),
                [null, null, null],
            )
        }
    }
})

test('a flight that went wrong in the air is not blamed on the ramp before it or after it', () => {
    for (const preset of SURF) {
        const falls = spoiled(
            preset,
            (run, input) => {
                const { line } = run.course
                turned(input, run.section === 1 && line[run.lineIndex]?.side === 0 ? 75 : 0)
                input.keys = run.section === 1 && line[run.lineIndex]?.side === 0 ? LEFT : input.keys
            },
            6,
        )
        assert.ok(falls.every((fall) => fall === null || fall.section === 1), preset)
        assert.ok(falls.every((fall) => fall?.why !== 'bottom' && fall?.why !== 'top'), preset)
    }
})
