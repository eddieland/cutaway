import assert from 'node:assert/strict'
import { test } from 'node:test'

import { bout } from '../combat/bout.ts'
import type { Order, Rival } from '../combat/bout.ts'
import { fightBeat } from './bout.ts'
import { rate } from './forge.ts'
import { listen } from './listen.ts'
import { defaults, Mixer } from './mix.ts'
import { PlaceScore } from './place.ts'
import { playBlock } from './render.ts'
import { crowd } from './walk.ts'

const beasts: Rival[] = ['Malt rook', 'Kiln ram', 'Fen latch', 'Prize bout']
function fight(name: Rival, seed: number, phone: boolean, blind: boolean) {
    const game = bout('Bow', 'Pure', name, seed)
    const scene = new PlaceScore(seed)
    const mixer = new Mixer()
    mixer.target = { ...defaults, phone }
    const bar = new Float32Array(rate * 0.6)
    let events = fightBeat(game)
    let errors = 0
    let tells = 0
    let rings = 0
    while (game.left.hp && game.right.hp && game.beat < 90) {
        let order: Order = 'wait'
        if (blind) {
            const rendered = [...events, ...scene.beat('yard'), ...crowd()]
            playBlock(mixer, rendered, bar)
            const heard = listen(bar.subarray(0, rate * 0.4))
            order = heard.order
            const expected = events.find((n) => n.lane === 'warning' && n.id !== 'rise')?.id ?? ''
            if (expected) {
                tells++
            }
            if (heard.danger !== expected) {
                errors++
            }
        }
        const food = game.left.food
        const result = game.step(order, 'wait')
        if (result.a.first) {
            rings++
        }
        events = fightBeat(game, result, 'wait', game.left.food < food)
    }
    assert.ok(game.beat < 90)
    return { won: Number(game.left.hp > 0 && game.points < game.right.max / 2), errors, tells, rings }
}

test('Bow Pure plays by the first 400 ms of the mono mix alone, against the same unattended seeds', () => {
    for (const phone of [false, true]) {
        for (const name of beasts) {
            let errors = 0,
                idle = 0,
                rings = 0,
                tells = 0,
                wins = 0
            for (let seed = 1; seed <= 64; seed++) {
                const live = fight(name, seed, phone, true)
                errors += live.errors
                tells += live.tells
                rings += live.rings
                wins += live.won
                idle += fight(name, seed, phone, false).won
            }
            console.log({ name, phone, tells, errors, rings, wins, idle })
            assert.equal(errors, 0)
            assert.ok(rings > 0)
            assert.ok(wins >= idle)
        }
    }
})
