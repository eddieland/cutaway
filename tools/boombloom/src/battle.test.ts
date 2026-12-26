import assert from 'node:assert/strict'
import { test } from 'node:test'

import { resolve, start, suggest } from '../../../apps/lab/src/boombloom/battle.ts'
import { endBeat, section } from '../../../apps/lab/src/boombloom/clock.ts'
import { trials } from './bot.ts'

test('four forgiving turns, three tight calls to frenzy and one stumble to lose it', () => {
    let s = start(18)
    const miss = { order: 'Miss', quality: 0 } as const
    s = resolve(s, miss)
    for (let i = 1; i <= 3; i++) {
        assert.equal(suggest(s), 'March')
        s = resolve(s, { order: 'March', quality: 1 })
        assert.equal(s.combo, i)
        assert.equal(s.frenzy, i === 3)
    }
    assert.equal(s.gap, 1)
    assert.equal(s.hp, 100)
    s = resolve(s, miss)
    assert.ok(!s.frenzy && s.hp < 100)
    while (!s.done) {
        s = resolve(s, miss)
    }
    assert.equal(s.hp, 0)
    assert.ok(s.turn < endBeat / 8)
    assert.equal(resolve(s, miss), s)
})

test('on the very same beat, wind changes the payoff and a warning reverses the fight', () => {
    const range = { ...start(12), turn: 5, hp: 48, wind: 1 }
    const march = { order: 'March', quality: 1 } as const
    const strike = { order: 'Strike', quality: 1 } as const
    const bloom = { order: 'Bloom', quality: 1 } as const
    const guard = { order: 'Guard', quality: 1 } as const
    assert.equal(resolve(range, strike).damage, 0)
    assert.equal(resolve(range, march).steps, 2)
    const tail = { ...range, gap: 0 }
    const head = { ...tail, wind: -1 }
    assert.ok(resolve(head, bloom).heal > resolve(tail, bloom).heal)
    assert.ok(resolve(tail, strike).damage > resolve(head, strike).damage)
    const field = { ...head, foe: 0, cleared: true, boss: true, hp: 100 }
    assert.equal(suggest(field), 'Bloom')
    assert.ok(resolve(field, bloom).score > resolve(field, march).score)
    assert.equal(resolve(tail, guard).damage, 0)
    const warning = { ...tail, danger: true }
    const save = resolve(warning, guard)
    const fail = resolve(warning, strike)
    assert.ok(save.damage > 0 && save.hurt === 0)
    assert.ok(fail.damage === 0 && fail.hurt > 0)
    assert.equal(save.wind, fail.wind)
    assert.deepEqual(save, resolve(warning, guard))
})

test('each place gives even a passive survivor a boss fight, with no extra turns', () => {
    let s = start(24)
    const bosses = new Set<number>()
    while (!s.done) {
        assert.equal(s.stage, Math.floor((8 * s.turn) / section))
        if (s.boss) {
            bosses.add(s.stage)
        }
        s = resolve(s, { order: 'Bloom', quality: 1 })
    }
    assert.equal(s.turn * 8, endBeat)
    assert.equal(bosses.size, 3)
    assert.equal(s.score, 0)
})

test('the three bots have disjoint scores over the same 256 seeds', () => {
    const blind = trials('blind')
    const loose = trials('loose')
    const both = trials('both')
    assert.equal(blind.misses, 0)
    assert.equal(both.misses, 0)
    assert.ok(loose.misses > 0)
    assert.ok(blind.max < loose.min && loose.max < both.min)
    assert.ok(blind.score * 2 < loose.score && loose.score * 1.5 < both.score)
    assert.ok(blind.kills < 1 && loose.kills > 2)
    assert.equal(both.allThree, both.seeds)
})
