import assert from 'node:assert/strict'
import { test } from 'node:test'

import { createRng } from '@cutaway/core'
import { OPENING_CORNERS, STEP_S, layTrack, steadyHand } from '@cutaway/sim'

import { COPIES, Classroom, MOST_EXAMPLES, ROUND_S } from './classroom.ts'

const KNOCK_M = 3

/** A classroom that has watched the demonstrator's whole lap. */
function afterOneLap(seed: number): Classroom {
    const room = new Classroom(layTrack(OPENING_CORNERS), seed, createRng(seed))
    const hands = new Float32Array(2)
    do {
        steadyHand(room.track, room.you, hands)
    } while (!room.driveYou(hands[0] ?? 0, hands[1] ?? 0))
    return room
}

/** Copies left just before a round is over. */
function lastARound(room: Classroom): number {
    room.newRound(KNOCK_M)
    for (let step = 1; step < ROUND_S / STEP_S && room.onRoad > 0; step++) {
        room.stepCopies(KNOCK_M)
    }
    return room.onRoad
}

test('copies of one clean lap crash; copies that saw slips do not, though they miss it by more', () => {
    for (const seed of [1, 2]) {
        const clean = afterOneLap(seed)
        clean.teach(2400, false)
        const slipped = afterOneLap(seed)
        slipped.teach(2400, true)
        assert.ok(lastARound(clean) < COPIES * 0.7, `clean, seed ${seed}`)
        assert.ok(lastARound(slipped) > COPIES * 0.9, `slips, seed ${seed}`)
        assert.ok(slipped.mistake > clean.mistake, `mistake, seed ${seed}`)
    }
})

test('the same seed teaches the same driver, to the bit', () => {
    const [a, b] = [afterOneLap(3), afterOneLap(3)]
    a.teach(100, true)
    b.teach(100, true)
    assert.deepEqual(a.learner.weights, b.learner.weights)
})

test('a crash puts you back on the road and is not remembered', () => {
    const room = new Classroom(layTrack(OPENING_CORNERS), 1, createRng(1))
    let most = 0
    // Straight on, whatever the road does.
    for (let step = 0; step < 600; step++) {
        most = Math.max(most, room.examples)
        room.driveYou(0, 1)
        assert.equal(room.you.crashed, false)
    }
    assert.ok(room.examples < 600 / 3)
    assert.ok(most > 0)
})

test('memory is bounded, and forgetting empties it', () => {
    const room = afterOneLap(1)
    const hands = new Float32Array(2)
    for (let step = 0; step < MOST_EXAMPLES * 3 + 300; step++) {
        steadyHand(room.track, room.you, hands)
        room.driveYou(hands[0] ?? 0, hands[1] ?? 0)
    }
    assert.equal(room.examples, MOST_EXAMPLES)
    room.teach(5, true)
    room.forget()
    assert.equal(room.examples, 0)
    assert.equal(room.learner.lessons, 0)
    room.teach(5, true)
    assert.equal(room.learner.lessons, 0)
})
