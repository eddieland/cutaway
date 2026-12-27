import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { test } from 'node:test'

import { makeCourse } from '../core/play.ts'
import { createRun, createRunner, replay } from '../core/run.ts'
import { clonePreset } from '../core/settings.ts'
import { attempt, falling, inputsOf, justAhead, nextTry, playTry, triesUpTo } from './board.ts'
import type { Attempt } from './board.ts'
import { handsFrom, PEOPLE } from './people.ts'
import type { Gifts, Person } from './people.ts'
import { packSteps, planAfter, presetOf, unpackSteps } from './plans.ts'
import type { PlanFile } from './plans.ts'
import { giftsAfter, habitAfter, progress, runsThatCount } from './practice.ts'

const KEYS = ['eyes', 'aim', 'turn', 'keys', 'line', 'plan', 'calm'] as const
const person = (id: string): Person => {
    const found = PEOPLE.find((one) => one.id === id)
    assert.ok(found)
    return found
}
const SEEDS = Array.from({ length: 60 }, (_, i) => i * 7919 + 1)
const RUNS = [0, 1, 2, 3, 5, 8, 13, 21, 50, 100, 333, 1000, 1e4, 1e6, 1e9, 1e15, Number.MAX_VALUE, Infinity]

test('no amount of practice, luck or carry-over takes anybody past their ceiling', () => {
    for (const one of PEOPLE) {
        const top = handsFrom(one.talent)
        for (const seed of SEEDS) {
            for (const here of RUNS) {
                for (const elsewhere of [0, 40, 1e12]) {
                    const runs = runsThatCount(one, { here, elsewhere })
                    assert.ok(progress(one, seed, runs) < 1)
                    const now = giftsAfter(one, seed, runs)
                    for (const key of KEYS) {
                        assert.ok(now[key] <= one.talent[key], `${one.name}, ${key}, ${runs} runs`)
                    }
                    const hands = handsFrom(now)
                    for (const [name, value] of Object.entries(hands)) {
                        const best = top[name as keyof typeof top]
                        const more = name === 'turnDegPerS' || name === 'planS' || name === 'runUp'
                        assert.ok(more ? value <= best : value >= best, `${one.name}, ${name}, ${runs} runs`)
                    }
                    assert.ok(habitAfter(one, seed, runs) >= one.habit * one.habitLeft)
                }
            }
        }
    }
})

test('practice never makes anybody forget, comes slower and slower, and stands still now and then', () => {
    for (const one of PEOPLE) {
        let flat = 0
        for (const seed of SEEDS) {
            let last = 0
            const gains: number[] = []
            for (let runs = 0; runs <= one.halfway * 30; runs += one.halfway / 2) {
                const now = progress(one, seed, runs)
                assert.ok(now >= last)
                gains.push(now - last)
                last = now
            }
            const early = gains.slice(1, 9).reduce((sum, gain) => sum + gain, 0)
            const late = gains.slice(-8).reduce((sum, gain) => sum + gain, 0)
            assert.ok(early > late * 5)
            flat += gains.slice(1, 12).some((gain, i) => gain < (gains[i + 2] ?? 0) * 0.5) ? 1 : 0
        }
        assert.ok(flat > SEEDS.length * 0.3, `${one.name}: ${flat} plateaus`)
    }
})

test('skill is a pure function of who, seed and runs', () => {
    const moss = person('moss')
    const first = giftsAfter(moss, 5, 77)
    giftsAfter(moss, 6, 12)
    assert.deepEqual(giftsAfter(moss, 5, 77), first)
    assert.notDeepEqual(giftsAfter(moss, 6, 77), first)
})

test('little talent flattens early, and two of the four low starters end near the top', () => {
    const sum = (g: Gifts): number => KEYS.reduce((all, key) => all + g[key], 0)
    const people = PEOPLE.filter(({ id }) => id !== 'alien')
    const byTalent = people.toSorted((a, b) => sum(b.talent) - sum(a.talent))
    const byStart = people.toSorted((a, b) => sum(a.start) - sum(b.start))
    assert.equal(byStart.slice(0, 4).filter((one) => byTalent.slice(0, 3).includes(one)).length, 2)
    const after = (id: string): number =>
        SEEDS.reduce((all, seed) => all + progress(person(id), seed, 60), 0) / SEEDS.length
    assert.ok(after('dozer') > after('moss') + 0.35)
})

test('running elsewhere helps, for less than running here', () => {
    const vex = person('vex')
    const elsewhere = runsThatCount(vex, { here: 0, elsewhere: 40 })
    assert.ok(elsewhere > 0 && elsewhere < runsThatCount(vex, { here: 40, elsewhere: 0 }))
})

const WHO = { seed: 3, courseId: 'first-light', settings: clonePreset('easy') } as const
const boardOf = (who: Person, runs: number): Attempt[] => {
    const tries: Attempt[] = []
    for (let next = nextTry(tries, runs); next !== null; next = nextTry(tries, runs)) {
        tries.push(playTry({ ...WHO, person: who }, tries, next))
    }
    return tries
}

test('a board that grew day by day is the board made at once', () => {
    const vex = person('vex')
    const once = boardOf(vex, 9)
    const grown = boardOf(vex, 2)
    for (let next = nextTry(grown, 9); next !== null; next = nextTry(grown, 9)) {
        grown.push(playTry({ ...WHO, person: vex }, grown, next))
    }
    assert.deepEqual(grown, once)
    assert.equal(once.length, triesUpTo(9).length)
    const curve = falling(once)
    assert.ok(curve.every((ms, i) => i === 0 || ms <= (curve[i - 1] ?? 0)))
})

test('a run of anybody plays again as a ghost, to the same time and with no way back to the start', () => {
    let fellFirst = 0
    for (const preset of ['easy', 'source'] as const) {
        for (const id of ['pip', 'moss', 'dozer', 'vex']) {
            for (const seed of [1, 2, 3, 4]) {
                const settings = clonePreset(preset)
                const who = { seed, courseId: 'first-light', settings, person: person(id) } as const
                const course = makeCourse(who.courseId, who.settings)
                const tries: Attempt[] = Array.from({ length: 6 }, () => ({
                    runs: 30,
                    timeMs: null,
                    falls: 0,
                    splitsMs: [],
                }))
                const made = attempt({ ...who, course }, 30, 5, [])
                const inputs = inputsOf(who, tries, 5)
                const run = createRun(course, who.settings)
                const next = replay(inputs, createRunner(course, who.settings), run)
                let begun = false
                while (next()) {
                    begun ||= run.phase !== 'ready'
                    assert.ok(!begun || run.phase !== 'ready', `${id}, ${preset}, seed ${seed}`)
                }
                assert.equal(run.timeMs, made.timeMs)
                assert.equal(run.phase, made.phase)
                fellFirst += made.falls > run.falls ? 1 : 0
            }
        }
    }
    // Else this test has not tried what it is for.
    assert.ok(fellFirst > 5, `${fellFirst}`)
})

test('the first-timer falls off the first ramp for the reasons a first-timer does', () => {
    const { settings } = WHO
    const course = makeCourse('first-light', settings)
    let forwardOnRamp = 0
    let falls = 0
    for (let i = 0; i < 6; i += 1) {
        const inputs: number[] = []
        const run = attempt({ ...WHO, person: person('pip'), course }, 0, i, [], inputs)
        falls += run.falls
        for (let at = 0; at < inputs.length; at += 3) {
            const keys = inputs[at + 2] ?? 0
            forwardOnRamp += (keys & 1) !== 0 && (keys & 12) !== 0 ? 1 : 0
        }
    }
    assert.ok(forwardOnRamp > 300, 'W held while strafing')
    assert.ok(falls > 12)
})

test('the one to race is the slowest of those who are faster', () => {
    const rows = [{ timeMs: 30 }, { timeMs: 20 }, { timeMs: null }, { timeMs: 10 }]
    assert.equal(justAhead(rows, 25)?.timeMs, 20)
    assert.equal(justAhead(rows, null)?.timeMs, 30)
    assert.equal(justAhead(rows, 5), null)
})

const PLANS = new URL('plans/', import.meta.url)
const files = readdirSync(PLANS).map((name) => JSON.parse(readFileSync(new URL(name, PLANS), 'utf8')) as PlanFile)

test('every plan of Alien is a run: from the start, by angle and keys alone, clean, and in the time it says', () => {
    assert.equal(files.length, 7)
    for (const { course: id, preset, plans } of files) {
        const settings = clonePreset(preset)
        const course = makeCourse(id, settings)
        assert.ok(plans.length > 0)
        for (const [i, { steps, timeMs, splitsMs }] of plans.entries()) {
            const inputs = unpackSteps(steps)
            const run = createRun(course, settings)
            const next = replay(inputs, createRunner(course, settings), run)
            while (next()) {
                // Nothing touches the run but the steps.
            }
            assert.equal(run.phase, 'finished')
            assert.equal(run.falls, 0)
            assert.equal(run.timeMs, timeMs)
            assert.deepEqual(run.splitsMs, splitsMs)
            for (let at = 2; at < inputs.length; at += 3) {
                // Going back to a checkpoint is not a trick it may use.
                assert.ok((inputs[at] ?? 0) < 128)
            }
            assert.ok(i === 0 || timeMs < (plans[i - 1]?.timeMs ?? 0), 'each idea is better than the last')
        }
    }
})

test('steps survive packing, and a plan is only offered for the physics it was made in', () => {
    const inputs = [2, 65_535, 104, 1, 0, 0, 3, 258, 4]
    const flat = [1, 65_535, 104, 1, 65_535, 104, 1, 0, 0, 1, 258, 4, 1, 258, 4, 1, 258, 4]
    assert.deepEqual(unpackSteps(packSteps(inputs)), flat)
    const settings = clonePreset('source')
    assert.equal(presetOf(settings), 'source')
    settings.difficulty.gravity += 1
    assert.equal(presetOf(settings), null)
    assert.deepEqual(
        [planAfter(0, 3), planAfter(6, 3), planAfter(99, 3), planAfter(99, 1), planAfter(0, 0)],
        [0, 1, 2, 0, -1],
    )
})
