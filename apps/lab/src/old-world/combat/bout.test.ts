import assert from 'node:assert/strict'
import { test } from 'node:test'

import { bout, timer } from './bout.ts'
import { forecast } from './forecast.ts'

test('The yard and island forecast the queued beat before any supplies are spent', () => {
    const game = bout('Blade', 'Pure', 'Malt rook', 729)
    game.step('wait', 'wait')
    game.step('wait', 'wait')
    game.left.hp = 23
    const before = structuredClone(game.left)
    const next = (order: 'wait' | 'eat' | 'back' | 'answer') => forecast(game.preview(order, 'wait'), game.beat)
    assert.deepEqual(next('wait'), { left: 3, right: 1, warning: 'First peck next!' })
    assert.equal(next('eat').left, 4)
    assert.equal(next('back').warning, 'Clear of the strike')
    assert.deepEqual(next('answer'), { left: 1, right: 1, warning: 'You go first · Risk a sure hit' })
    assert.deepEqual(game.left, before)
})

test('Predicting the windup cannot change contact, weight, orders or supplies', () => {
    const game = bout('Blade', 'Pure', 'mudPie', 729)
    const replay = bout('Blade', 'Pure', 'mudPie', 729)
    for (const action of ['wait', 'answer', 'wait', 'eat', 'Bow', 'Spark', 'Blade'] as const) {
        const snapshot = structuredClone(game.left)
        game.preview('back', 'close')
        const intent = game.preview(action, 'wait')
        assert.deepEqual(snapshot, game.left)
        assert.deepEqual(game.step(action, 'wait'), replay.step(action, 'wait'))
        assert.equal(game.left.tile, intent.left.tile)
        assert.deepEqual(game.left, replay.left)
    }
})
test('Two bells cannot spend on consecutive beats and a killing Answer cancels the return', () => {
    const game = bout('Blade', 'Pure', 'SirSock', 1)
    game.step('wait', 'wait')
    const clash = game.step('answer', 'answer')
    assert.ok(clash.a.first && clash.b.first && clash.a.damage && clash.b.damage)
    assert.equal(game.left.due, 3)
    assert.equal(game.step('answer', 'wait').a.first, false)
    assert.equal(game.left.bells, 1)
    assert.equal(game.left.muted, false)
    game.right.hp = 1
    game.right.due = 4
    const end = game.step('answer', 'wait')
    assert.ok(end.a.damage)
    assert.equal(end.b.contact, '')
    assert.equal(game.left.due, 6)
})
test('A retreat baits a bell once. The next pursuit catches the same retreat.', () => {
    const g = bout('Blade', 'Pure', 'SirSock', 35)
    function advance(back: boolean) {
        return g.step(back ? 'back' : 'wait', timer(g.right, g.left, g.beat))
    }
    advance(false)
    const bait = advance(true)
    assert.equal(bait.b.contact, 'Short')
    assert.ok(bait.b.ringing && !bait.b.first)
    advance(false)
    advance(false)
    const pursuit = advance(true)
    assert.ok(pursuit.b.inside)
    assert.equal(g.right.bells, 1)
})
test('Off-discipline blows earn nothing under seal. Guard redirects Round practice.', () => {
    for (const build of ['Pure', 'Half', 'Round'] as const) {
        const game = bout('Blade', build, 'mudPie', 729)
        game.left.stance = 'Guard'
        game.step('Bow', 'wait')
        for (let i = 0; i < 10; i++) {
            game.step('wait', 'wait')
        }
        assert.ok(game.left.hits)
        assert.equal(game.left.practice.Bow, 0)
        assert.equal(game.left.practice.Defense, build === 'Round' ? game.left.hits : 0)
    }
})
test('A bite delays a due cut before incoming damage. A switch keeps the old deadline.', () => {
    const game = bout('Blade', 'Pure', 'mudPie', 729)
    game.step('wait', 'wait')
    game.left.hp = 4
    const exchange = game.step('eat', 'wait')
    assert.equal(game.left.hp, 12 - exchange.b.damage)
    assert.equal(game.left.due, 3)
    assert.equal(exchange.a.contact, '')
    game.step('Spark', 'wait')
    assert.equal(game.left.due, 8)
    assert.equal(game.left.used.Spark, 1)
})
