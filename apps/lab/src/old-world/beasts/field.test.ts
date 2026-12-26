import assert from 'node:assert/strict'
import { test } from 'node:test'

import type { Order } from '../combat/bout.ts'
import { game } from '../life.ts'
import { Rig } from '../motion.ts'
import { build } from '../world.ts'
import { ape, cart, fisher, outline, toll } from './carving.ts'
import { roadside } from './field.ts'
import { articulate } from './pose.ts'
import { bird, contest, gate, kits, shrine } from './road.ts'

function session(query: string) {
    const world = build()
    const q = new URLSearchParams(`people=60&${query}`)
    const road = roadside(world, game(world, q), q)
    let t = 0
    function advance(frames: number) {
        for (let i = 0; i < frames; i++) {
            t += 0.1
            road.update(t, 0.1)
        }
    }
    advance(1)
    return { world, road, advance }
}

test('Walk from the market past all three sites and leave without spending anything', () => {
    const { road, advance } = session('skip')
    const bag = [...road.state.bag]
    assert.equal(road.kit, kits[0])
    for (const a of road.actors) {
        road.use(a.body)
        advance(125)
        assert.equal(road.seen, a)
        assert.equal(road.state.hero.x, a.site.x)
        assert.equal(road.state.hero.z, a.site.z + (a.site === gate ? 5 : 4))
        assert.equal(road.fight, undefined)
        road.dismiss()
        advance(1)
        assert.equal(road.seen, undefined)
    }
    road.walk(0, 4)
    advance(160)
    assert.equal(road.state.hero.z, 4)
    assert.deepEqual(road.state.bag, bag)
})

test('A fall explains the blow, repeats dice on request and returns the satchel intact', () => {
    const { road, advance } = session('boss=ape')
    const bag = [...road.state.bag]
    assert.equal(road.kit, kits[1])
    road.challenge()
    advance(1)
    const first = road.fight
    assert.ok(first)
    advance(25)
    const hp = [first.left.hp, first.right.hp]
    for (let i = 0; i < 320 && !road.result; i++) {
        advance(1)
    }
    assert.match(road.result, /Fell/u)
    assert.ok(road.lesson)
    road.retry()
    advance(26)
    assert.deepEqual([road.fight?.left.hp, road.fight?.right.hp], hp)
    advance(340)
    assert.equal(road.fight, undefined)
    assert.equal(road.state.hero.z, -24)
    assert.deepEqual(road.state.bag, bag)
})

test('One queued order per tick, townspeople take cover, both helpers fire and the prize survives leaving', () => {
    const { road, advance } = session('boss=ape')
    road.challenge()
    advance(1)
    const g = road.fight
    assert.ok(g)
    const orders = new Map<number, Order>([
        [1, 'close'],
        [4, 'answer'],
        [6, 'flare'],
        [10, 'back'],
        [11, 'close'],
        [18, 'flare'],
        [20, 'answer'],
        [21, 'eat'],
        [26, 'back'],
        [29, 'flare'],
    ] as const)
    let next = 1
    for (let i = 0; i < 600 && !road.result; i++) {
        if (next === g.tick + 1) {
            const order = orders.get(next)
            if (order) {
                road.command(order)
            }
            next++
        }
        advance(1)
        if (g.tick === 4) {
            assert.equal(road.state.people[33]?.target.z, -16)
            assert.equal(road.state.people[35]?.activity, 'On watch')
            assert.equal(g.caught, true)
            assert.ok(road.aid < 0.61)
        }
    }
    assert.equal(g.cart, false)
    assert.equal(g.changed, true)
    assert.equal(road.result, 'Won · Salt bell')
    advance(27)
    road.walk(0, 4)
    advance(100)
    assert.equal(road.state.bag[9], 1)
    assert.equal(road.result, '')
})

test('A committed tell survives crossing half health. The other hand is safe to ring next time', () => {
    const g = contest(gate, kits[1], 'Blade', 11)
    g.step('wait')
    g.step('wait')
    g.right.hp = 50
    assert.ok(!g.step('wait').turn)
    const offered = g.step('answer')
    assert.equal(offered.bell, true)
    assert.equal(offered.aid, 10)
    assert.equal(offered.b.contact, 'Hit')
    assert.ok(offered.turn)
    while (g.tick + 1 < g.right.due) {
        g.step('wait')
    }
    const missed = g.step('back')
    assert.equal(missed.b.contact, 'Short')
    assert.ok(missed.burst)
    assert.equal(g.move, 'scoop')
    assert.equal(g.bell, true)
})

test('The two fists punish an Answer and only spill the cart in its own lane', () => {
    for (const order of ['back', 'answer'] as const) {
        const g = contest(gate, kits[1], 'Bow', 5)
        for (let t = 1; t < 8; t++) {
            g.step('wait')
        }
        const hit = g.step(order)
        assert.equal(hit.incoming, 'pound')
        assert.equal(hit.burst, false)
        if (order === 'back') {
            assert.equal(hit.b.damage, 0)
        } else {
            assert.ok(hit.a.first && hit.b.damage >= 24)
        }
    }
})

test('Close gets inside the salt wind. Only a roll on the due tick pays the road shrine', () => {
    for (const site of [bird, shrine]) {
        for (const timed of [true, false]) {
            const g = contest(site, kits[1], 'Bow', 28)
            g.left.hp = 22
            const order = site === bird ? 'close' : 'eat'
            g.step(site === bird ? 'close' : timed ? 'wait' : 'eat')
            g.step(site === bird ? 'close' : 'wait')
            g.step('wait')
            const r = g.step(timed ? order : 'wait')
            assert.equal(r.payment, timed && site === shrine)
            if (site === bird) {
                assert.equal(r.b.inside, !timed)
            } else {
                assert.equal(r.b.attempt, !timed)
            }
        }
    }
})

test('A planted fist carries weight until its own arm lifts. All three gestures separate', () => {
    const { world, road } = session('boss=ape')
    const a = road.actors[0]
    assert.ok(a)
    const r = new Rig()
    for (const move of ['sweep', 'scoop', 'pound'] as const) {
        a.move = move
        a.wind = 1
        articulate(r, a, 1, world.land)
        const h: number = a.wrists[4] ?? 0,
            x: number = a.wrists[0] ?? 0,
            y: number = a.wrists[1] ?? 0
        if (move === 'sweep') {
            assert.ok(x < -3 && y > 3 && h < 0.5)
        }
        if (move === 'scoop') {
            assert.ok(y < 0.5 && h > 1 && h < 2)
        }
        if (move === 'pound') {
            assert.ok(h > 6 && y > 6)
        }
    }
    a.wind = 0
    for (let t = 0; t <= 17; t += 0.1) {
        r.count = 0
        articulate(r, a, t, world.land)
        assert.ok(r.data.subarray(0, 17 * 12).every((n) => Number.isFinite(n)))
        assert.ok(Math.min(a.wrists[1] ?? 1, a.wrists[4] ?? 1) < 0.5)
    }
    const sizes = [ape(true), ape(false), outline(), fisher(), toll(), cart()].map((m) => m.indices.length / 3)
    assert.ok(
        sizes.every((n, i) => n > 0 && n <= ([1755, 290, 52, 500, 400, 300][i] ?? 0)),
        String(sizes),
    )
})

test('The other opening gives the same warning. Mail trades a bell for a thicker coat', () => {
    const g = contest(gate, kits[3], 'Blade', 0x20000000)
    assert.equal(g.right.due, 4)
    assert.equal(g.left.bells, 1)
    assert.equal(g.left.hp, 35)
    assert.equal(g.left.defense, 10)
    assert.equal(g.move, 'scoop')
    assert.equal(g.bell, false)
    for (let i = 0; i < 3; i++) {
        g.step('wait')
    }
    const hit = g.step('answer')
    assert.equal(hit.aid, 0)
    assert.ok(hit.b.damage >= 10)
})
