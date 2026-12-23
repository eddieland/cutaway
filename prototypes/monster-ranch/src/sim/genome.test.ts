import assert from 'node:assert/strict'
import { test } from 'node:test'

import { PLANS, STATS, braid, hatch, temperamentName } from './genome.ts'
import { braidWords, nameFrom, soundOf } from './words.ts'

test('a word always hatches the same sayling, whatever its capitals and spaces', () => {
    assert.deepEqual({ ...hatch('Old  Boots '), word: '' }, { ...hatch('old boots'), word: '' })
    assert.notDeepEqual(hatch('boots').palette, hatch('moon').palette)
})

test('anything hatches: nothing, emoji, other scripts, very long text', () => {
    for (const word of ['', ' ', '🐙🐙', 'かいじゅう', '12', 'x'.repeat(500)]) {
        const genome = hatch(word)
        assert.ok(genome.name.length > 0 && genome.name.length <= 28, genome.name)
        assert.ok(genome.voice.pitchHz >= 95)
    }
})

test('soft words are round and sharp words are pointed', () => {
    assert.ok(soundOf('bubbaloo').sharp < 0.3)
    assert.ok(soundOf('kikitex').sharp > 0.7)
})

test('every plan, and a spread of temperaments, turns up', () => {
    const plans = new Map<string, number>()
    const minds = new Set<string>()
    for (let i = 0; i < 2000; i++) {
        const genome = hatch(`word ${i * 7919}`)
        plans.set(genome.plan, (plans.get(genome.plan) ?? 0) + 1)
        minds.add(temperamentName(genome.temperament))
    }
    for (const plan of PLANS) {
        assert.ok((plans.get(plan) ?? 0) > 150, plan)
    }
    assert.ok(minds.size >= 9, [...minds].join())
})

test('a braid joins the words and takes after both parents', () => {
    assert.equal(nameFrom('my old boots'), 'Boots')
    const a = hatch('thunder')
    const b = hatch('marmalade')
    const child = braid(a, b)
    assert.deepEqual(child, braid(a, b))
    assert.equal(child.generation, 1)
    assert.ok([a.plan, b.plan].includes(child.plan))
    for (const stat of STATS) {
        assert.ok(child.aptitude[stat] >= Math.min(a.aptitude[stat], b.aptitude[stat]))
    }
    for (const [x, y] of [
        ['thunder', 'marmalade'],
        ['moon', 'pickle'],
        ['fog', 'bee'],
        ['velvet', 'anchor'],
    ]) {
        const word = braidWords(x, y)
        assert.ok(word.length >= 3 && word !== x && word !== y, word)
    }
})
