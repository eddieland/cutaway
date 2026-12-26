import assert from 'node:assert/strict'
import { test } from 'node:test'

import { beatSec } from '../life.ts'
import { dice } from '../mesh.ts'
import { bout, styles, until } from './bout.ts'
import type { Bout, Build, Order, Rival, Style } from './bout.ts'

const quarry: Rival[] = ['Malt rook', 'Kiln ram', 'Fen latch', 'Prize bout']
function hunt(game: Bout): Order {
    const { left: a, right: b, beat } = game
    const danger = until(b, a, beat) === 1
    const canRing = a.bells > 0 && !a.muted
    if (danger) {
        if (b.weapon === 'Crush' && a.tile) {
            return 'back'
        }
        if (b.weapon === 'Hoof' && a.tile && b.hp > 14) {
            return 'back'
        }
        if (canRing) {
            return 'answer'
        }
    }
    if (a.charge === 3 && !a.armed) {
        return 'flare'
    }
    if (a.food && a.hp <= a.max - 8) {
        return 'eat'
    }
    return 'wait'
}
function trial(name: Rival, style: Style, build: Build, seed: number, active: boolean) {
    const game = bout(style, build, name, seed)
    const { left, right } = game
    let flares = 0
    while (left.hp && right.hp && game.beat < 120) {
        const result = game.step(active ? hunt(game) : 'wait', 'wait')
        if (result.a.flare) {
            flares++
        }
    }
    assert.ok(game.beat < 120)
    return {
        win: Number(left.hp > 0 && game.points < right.max / 2),
        dead: Number(!left.hp),
        beats: game.beat,
        food: 2 - left.food,
        uses: left.used[style],
        bells: (build === 'Pure' ? 2 : build === 'Half' ? 1 : 0) - left.bells,
        flares,
    }
}
test('Creature ledger, equal shares of every starting discipline and build', () => {
    for (const name of quarry) {
        let beats = 0,
            bells = 0,
            chips = 0,
            click = 0,
            cuts = 0,
            death = 0,
            flares = 0,
            food = 0,
            shafts = 0,
            timed = 0
        const rand = dice(7962)
        const count = 9000
        for (let i = 0; i < count; i++) {
            const build = i % 9 < 3 ? 'Pure' : i % 9 < 6 ? 'Half' : 'Round'
            const style = styles[i % 3] ?? 'Blade'
            const seed = Math.floor(rand() * 2 ** 32)
            click += trial(name, style, build, seed, false).win
            const r = trial(name, style, build, seed, true)
            timed += r.win
            food += r.food
            death += r.dead
            beats += r.beats
            bells += r.bells
            flares += r.flares
            if (style === 'Blade') {
                cuts += r.uses
            } else if (style === 'Bow') {
                shafts += r.uses
            } else {
                chips += r.uses
            }
        }
        console.log(
            name,
            ...[click * 100, timed * 100, death * 100, beats, food, cuts, shafts, chips, bells, flares].map((n) =>
                (n / count).toFixed(2),
            ),
            Math.round(3600 / ((beats * beatSec) / count + 6)),
        )
    }
})

test('Rook doubles, then leaves a gap. A bell can cut between ordinary swings.', () => {
    const g = bout('Blade', 'Pure', 'Malt rook', 729)
    g.step('wait', 'wait')
    g.step('wait', 'wait')
    const first = g.step('answer', 'wait')
    assert.ok(first.a.first && first.b.damage)
    assert.equal(g.left.due, 5)
    assert.equal(g.right.due, 4)
    g.step('wait', 'wait')
    assert.equal(g.right.due, 8)
})

test('Ring on the small claw, yield one stone on the crush, strike through recovery', () => {
    for (const ring of [true, false]) {
        const g = bout('Blade', 'Pure', 'Fen latch', 729)
        g.step('wait', 'wait')
        assert.equal(g.step('wait', 'wait').a.contact, 'Clang')
        g.step('wait', 'wait')
        g.step(ring ? 'answer' : 'wait', 'wait')
        assert.equal(g.right.openUntil, ring ? 9 : 6)
        assert.equal(g.right.weapon, 'Crush')
        g.step('wait', 'wait')
        assert.equal(g.step('back', 'wait').b.contact, 'Short')
        g.step('wait', 'wait')
        const recovery = g.step('wait', 'wait')
        if (!ring) {
            assert.equal(recovery.a.contact, 'Clang')
        }
        assert.equal(g.right.due, 10)
    }
})
test('The prize archer only spends on actual shots and cannot take credit for overkill', () => {
    const g = bout('Bow', 'Pure', 'Prize bout', 729)
    g.step('wait', 'wait')
    assert.equal(g.guest?.used.Bow, 0)
    const exchange = g.step('wait', 'wait')
    assert.equal(g.guest.used.Bow, 1)
    assert.equal(g.points, exchange.shot?.damage)
    assert.equal(g.points + exchange.a.damage, g.right.max - g.right.hp)
})
