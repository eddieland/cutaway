import { strict as assert } from 'node:assert'
import { test } from 'node:test'

import { breach, runUp } from '../../../apps/lab/src/dry-flag/forecast.ts'
import { Beach, BUDGET, FLAG, PERIOD, SPACING, WIDTH, sample } from '../../../apps/lab/src/dry-flag/tide.ts'
import { play } from './bot.ts'

function advance(beach: Beach, ticks: number) {
    for (let j = 0; j < ticks; j++) {
        beach.step()
    }
}

function bank(tool: 'heap' | 'dig', opening = 0) {
    const beach = new Beach(13)
    for (let i = 0; i < BUDGET; i++) {
        const x = (i - (BUDGET - 1) / 2) * SPACING
        if (Math.abs(x) >= opening) {
            beach.dab(tool, x, tool === 'heap' ? -7 : -9)
        }
    }
    return beach
}

test('a moat stores the retreating wave, a full brush recharges only at the next break', () => {
    const bare = new Beach(13)
    const dug = bank('dig')
    assert.equal(dug.budget, 0)
    assert.ok(!dug.dab('heap', 0, -7))
    advance(bare, PERIOD)
    advance(dug, PERIOD - 1)
    assert.equal(dug.budget, 0)
    dug.step()
    assert.equal(dug.budget, BUDGET)
    assert.equal(sample(bare.water, 0, -9), 0)
    assert.ok(sample(dug.water, 0, -9) > 0.3)
    assert.ok(sample(bare.wet, 0, -9) > 0.5)
    assert.ok(dug.water.every((d) => d >= 0 && Number.isFinite(d)))
})

test('a breach passes water first and gets deeper as the water flows through', () => {
    const intact = bank('heap')
    const gap = bank('heap', 2)
    const sill = FLAG - 7 * WIDTH
    advance(gap, 70)
    const before = gap.sand[sill] ?? 0
    advance(gap, 86)
    advance(intact, 156)
    assert.ok((gap.sand[sill] ?? 0) < before - 0.03)
    assert.ok(sample(gap.water, 0, -5) > 0.35)
    assert.equal(sample(gap.water, 6, -5), 0)
    assert.equal(sample(intact.water, 0, -5), 0)
})

test('a connected channel floods at low tide before the breaker arrives', () => {
    const beach = new Beach(13)
    const bare = new Beach(13)
    // Reach the open sea at the low-water mark, using the same spacing as a drag.
    for (let j = 0; j < 12; j++) {
        beach.dab('dig', -5, -21 + j * SPACING)
    }
    advance(beach, 70)
    advance(bare, 70)
    assert.ok(sample(beach.water, -5, -9) > 0.3)
    assert.equal(sample(bare.water, -5, -9), 0)
})

test('loose sand slumps, a patted bank holds a steeper face, and the flag is off limits', () => {
    const a = new Beach(13)
    const b = new Beach(13)
    assert.ok(!a.dab('dig', 0, 0))
    for (let j = 0; j < 5; j++) {
        a.dab('heap', 8, -6)
        b.dab('heap', 8, -6)
    }
    const peak = sample(a.sand, 8, -6)
    b.dab('pat', 8, -6)
    advance(a, 40)
    advance(b, 40)
    assert.ok(sample(a.sand, 8, -6) < peak)
    assert.ok(sample(b.sand, 8, -6) > sample(a.sand, 8, -6))
})

test('placing a find pins the bed without changing which wave comes next', () => {
    const a = new Beach(5)
    const b = new Beach(5)
    advance(a, PERIOD * 2)
    advance(b, PERIOD * 2)
    assert.ok(a.dab('gift', -5, -7))
    assert.ok(!a.dab('gift', 5, -7))
    const pinned = sample(a.sand, -5, -7)
    advance(a, PERIOD)
    advance(b, PERIOD)
    assert.equal(sample(a.sand, -5, -7), pinned)
    assert.equal(a.aim, b.aim)
})

test('the stronger defense depends on the beach', () => {
    assert.ok(play(15, 'outer') > play(15, 'tight'))
    assert.ok(play(6, 'tight') > play(6, 'outer'))
})

test('a flow of sediment cannot raise the flag above every wave', () => {
    assert.ok(play(38, 'wall') < 20)
})

test('the visible crest predicts a breach and moves after the player builds', () => {
    const beach = new Beach(13)
    advance(beach, 2 * PERIOD)
    const copy = new Beach(0)
    const snapshot = () => runUp(Object.assign(copy, structuredClone(beach)))
    assert.ok((snapshot()[FLAG] ?? 0) > 0.12)
    assert.equal(beach.tick, 0)
    assert.equal(beach.score, 2)
    const guarded = Object.assign(new Beach(13), structuredClone(beach))
    for (let j = 0; j < BUDGET; j++) {
        guarded.dab('heap', (j - (BUDGET - 1) / 2) * SPACING, -7)
    }
    assert.equal(runUp(guarded)[FLAG], 0)
    advance(beach, PERIOD)
    assert.ok(beach.lost)
    const { path, reason } = breach(beach)
    assert.equal(path[0], FLAG)
    assert.ok(path.length >= 9)
    assert.match(reason, /right/u)
})
