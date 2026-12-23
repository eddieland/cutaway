import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'

import {
    OPENING_CORNERS,
    STEP_S,
    WEIGHTS,
    createCar,
    createThought,
    drive,
    layTrack,
    sense,
    think,
    toStart,
} from '@cutaway/sim'

import { breed, champion, createCrowd, firstGeneration, pickParent } from './technique.ts'
import type { Crowd } from './technique.ts'

/** PyTorch's answers, written by `tools/referee/referee.py`. */
interface Fixture {
    readonly seed: number
    readonly generation: number
    readonly change: number
    readonly parents: readonly number[]
    readonly scores: readonly number[]
    readonly parentOf: readonly number[]
    readonly children: Readonly<Record<string, readonly number[]>>
}

function isFixture(value: unknown): value is Fixture {
    return typeof value === 'object' && value !== null && 'parentOf' in value && 'children' in value
}

test('children have the parents and the weights that PyTorch works out for them', () => {
    const torch: unknown = JSON.parse(readFileSync(new URL('pytorch.json', import.meta.url), 'utf8'))
    assert.ok(isFixture(torch))
    const drivers = torch.scores.length
    const parents = createCrowd(drivers)
    parents.weights.set(torch.parents)
    parents.scores.set(torch.scores)
    // Families stand in for names: each parent is its own.
    parents.families.set([...torch.scores.keys()])
    const children = createCrowd(drivers)
    breed(torch.seed, torch.generation, parents, torch.change, true, children)
    assert.deepEqual([...children.families], torch.parentOf)
    for (const [child, theirs] of Object.entries(torch.children)) {
        const at = Number(child) * WEIGHTS
        for (const [w, weight] of theirs.entries()) {
            assert.ok(Math.abs((children.weights[at + w] ?? Number.NaN) - weight) < 1e-6, `child ${child}, weight ${w}`)
        }
    }
})

/** Breed for some generations and return the best distance of each, in meters. */
function raise(seed: number, drivers: number, generations: number, choosy: boolean): { best: number[]; crowd: Crowd } {
    const track = layTrack(OPENING_CORNERS)
    let crowd = createCrowd(drivers)
    let next = createCrowd(drivers)
    firstGeneration(seed, crowd)
    const car = createCar()
    const thought = createThought()
    const best: number[] = []
    for (let generation = 0; generation < generations; generation++) {
        for (let driver = 0; driver < drivers; driver++) {
            toStart(car, track, 0)
            for (let step = 0; step < 20 / STEP_S && !car.crashed; step++) {
                sense(track, car, thought.senses)
                think(crowd.weights, driver * WEIGHTS, thought)
                drive(track, car, thought.action[0] ?? 0, thought.action[1] ?? 0)
            }
            crowd.scores[driver] = Math.floor(Math.max(0, car.gainedM) * 10)
        }
        best.push((crowd.scores[champion(crowd)] ?? 0) / 10)
        breed(seed, generation + 1, crowd, 0.2, choosy, next)
        ;[crowd, next] = [next, crowd]
    }
    return { best, crowd }
}

test('with the best having children the best gets further; the champion is never lost', () => {
    const { best } = raise(1, 128, 8, true)
    for (let g = 1; g < best.length; g++) {
        // Every start here is the same, so an unchanged champion cannot do worse.
        assert.ok((best[g] ?? 0) >= (best[g - 1] ?? 0), `generation ${g}`)
    }
    assert.ok((best.at(-1) ?? 0) > (best[0] ?? 0) * 1.5)
})

test('with parents picked blindly it learns far less', () => {
    const chosen = raise(1, 128, 8, true).best.at(-1) ?? 0
    const blind = raise(1, 128, 8, false).best.at(-1) ?? 0
    assert.ok(blind < chosen * 0.7, `${blind} against ${chosen}`)
})

test('the same seed raises the same crowd, to the bit', () => {
    assert.deepEqual(raise(4, 32, 3, true).crowd.weights, raise(4, 32, 3, true).crowd.weights)
})

test('on a tie the first one wins, as it does on the GPU: equal scores choose the parents blind picking would', () => {
    const crowd = createCrowd(64)
    firstGeneration(5, crowd)
    crowd.scores.fill(7)
    assert.equal(champion(crowd), 0)
    for (let child = 0; child < 64; child++) {
        assert.equal(pickParent(5, 1, child, crowd, true), pickParent(5, 1, child, crowd, false))
    }
})
