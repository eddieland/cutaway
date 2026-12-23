import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'

import { INPUTS, OUTPUTS, WEIGHTS, createThought, think } from '@cutaway/sim'

import { EXAMPLE, blame, createLearner, nudge } from './technique.ts'
import type { Learner } from './technique.ts'

/** PyTorch's answers, written by `tools/referee/referee.py`. */
interface Fixture {
    readonly pace: number
    readonly weights: readonly number[]
    readonly examples: readonly number[]
    readonly answers: readonly number[]
    readonly mistake: number
    readonly gradient: readonly number[]
    readonly after: Readonly<Record<string, readonly number[]>>
}

function isFixture(value: unknown): value is Fixture {
    return typeof value === 'object' && value !== null && 'gradient' in value && 'after' in value
}

function readFixture(): Fixture {
    const value: unknown = JSON.parse(readFileSync(new URL('pytorch.json', import.meta.url), 'utf8'))
    assert.ok(isFixture(value))
    return value
}

const torch = readFixture()
const examples = Float32Array.from(torch.examples)
const count = examples.length / EXAMPLE

function studentOfTorch(): Learner {
    const learner = createLearner(1)
    learner.weights.set(torch.weights)
    return learner
}

function lesson(learner: Learner): number {
    let mistake = 0
    for (let e = 0; e < count; e++) {
        mistake += blame(learner, examples, e * EXAMPLE)
    }
    return mistake / count
}

/** The largest difference between two lists of the same length. */
function furthest(ours: ArrayLike<number>, theirs: ArrayLike<number>): number {
    assert.equal(ours.length, theirs.length)
    let most = 0
    for (let i = 0; i < ours.length; i++) {
        most = Math.max(most, Math.abs((ours[i] ?? Number.NaN) - (theirs[i] ?? Number.NaN)))
    }
    return most
}

test('the network answers what PyTorch answers', () => {
    const weights = Float32Array.from(torch.weights)
    const thought = createThought()
    const answers: number[] = []
    for (let e = 0; e < count; e++) {
        thought.senses.set(examples.subarray(e * EXAMPLE, e * EXAMPLE + INPUTS))
        think(weights, 0, thought)
        answers.push(...thought.action)
    }
    assert.equal(answers.length, count * OUTPUTS)
    assert.ok(furthest(answers, torch.answers) < 1e-6)
})

test('every weight gets the blame PyTorch gives it', () => {
    const learner = studentOfTorch()
    const mistake = lesson(learner)
    assert.ok(Math.abs(mistake - torch.mistake) < 1e-6)
    const average = learner.blame.map((sum) => sum / count)
    assert.ok(furthest(average, torch.gradient) < 1e-6)
    // And the blame is there to be compared: not a list of zeros against a list of zeros.
    assert.ok(torch.gradient.filter((g) => Math.abs(g) > 1e-3).length > WEIGHTS / 2)
})

test('after 1, 2, 10 and 50 nudges the weights are where PyTorch’s Adam puts them', () => {
    const learner = studentOfTorch()
    for (let update = 1; update <= 50; update++) {
        lesson(learner)
        nudge(learner, count, torch.pace)
        const theirs = torch.after[String(update)]
        if (theirs !== undefined) {
            assert.ok(furthest(learner.weights, theirs) < 1e-5, `after ${update}`)
        }
    }
    assert.deepEqual(Object.keys(torch.after), ['1', '2', '10', '50'])
})
