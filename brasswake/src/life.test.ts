import assert from 'node:assert/strict'
import { test } from 'node:test'

import { index, places } from './land.ts'
import { game, limit } from './life.ts'
import { build } from './world.ts'

test('All six starting tiles can be reached on foot from the market', () => {
    const { land } = build()
    const start = index(0, 4)
    land.flood(start)
    for (const p of places) {
        const route = land.route(p.x, p.z, start)
        assert.equal(route.at(-1), index(p.x, p.z), p.name)
        assert.ok(route.every((i) => land.blocked[i] === 0))
    }
})

test('At full population the horn fills the square without stacking stationary figures', () => {
    const world = build()
    const play = game(world, new URLSearchParams('skip&people=5000'))
    const { state } = play
    assert.equal(state.count, limit)
    play.update(7.2, 0)
    play.finish(world.horn)
    let gathered = 0
    for (const time of [7.2, 14.4, 20.4, 23, 29, 40]) {
        play.update(time, 0.05)
        const taken = new Set([index(state.hero.x, state.hero.z)])
        let square = 0
        for (const person of state.people) {
            if (person.moving) {
                continue
            }
            const { x, z, name } = person.target
            const tile = index(x, z)
            assert.equal(world.land.blocked[tile], 0, name)
            assert.ok(!taken.has(tile), name)
            taken.add(tile)
            if (Math.abs(x) < 14 && Math.abs(z) < 14) {
                square++
            }
        }
        gathered = Math.max(gathered, square)
    }
    assert.ok(gathered > 400)
})

test('Chopping, waiting for regrowth and trading a log change the same world and bag', () => {
    const world = build()
    const play = game(world, new URLSearchParams('skip&people=20'))
    const tree = world.trees[0]
    const stall = world.objects.find((o) => o.verb === 'Trade')
    assert.ok(tree && stall)
    const { state } = play
    const advance = (seconds: number) => {
        for (let i = 0; i < seconds * 10; i++) {
            play.update(state.time + 0.1, 0.1)
        }
    }
    play.use(tree)
    advance(6)
    assert.equal(state.bag[4], 1)
    assert.ok(tree.until > state.time)
    play.use(tree)
    advance(3)
    assert.equal(state.bag[4], 1)
    play.use(stall)
    advance(16)
    assert.equal(state.bag[4], 0)
    assert.equal(state.bag[8], 1)
    assert.ok(tree.until < state.time)
})

test('Walkers leave space for the fencers, Nell’s lantern and Pell’s call', () => {
    const play = game(build(), new URLSearchParams('skip&people=1200'))
    for (let frame = 0; frame < 120; frame++) {
        play.update(frame * 0.15, 0.15)
        const nell = play.state.people[0]?.target
        const pell = play.state.people[1]?.target
        assert.ok(nell && pell)
        for (let i = 0; i < play.state.count; i++) {
            const a = play.state.people[i]
            if (a?.moving) {
                const { x, z } = a.target
                assert.ok(Math.abs(x + 4) > 1.84 || Math.abs(z - 7) > 0.84)
                assert.ok(Math.hypot(x - nell.x, z - nell.z) > 1.4)
                assert.ok(Math.hypot(x - pell.x, z - pell.z) > 1.4)
            }
        }
    }
})

test('Sparring marks start on contact and share the player’s two-hit spacing', () => {
    const play = game(build(), new URLSearchParams('skip&people=36'))
    const { hero, hits, people } = play.state
    play.update(0.413, 0.01)
    assert.equal(hits.next, 0)
    play.update(0.415, 0.002)
    assert.equal(hits.next, 1)
    assert.equal(hits.marks[0]?.target, people[22]?.target)
    play.update(0.8, 0.2)
    assert.equal(hits.next, 1)
    play.update(1.32, 0.2)
    assert.equal(hits.marks[1]?.value, 0)
    assert.equal(hits.marks[1].target, people[16]?.target)
    for (const target of [hero, people[5]?.target]) {
        assert.ok(target)
        hits.add(target, 4, 2)
        hits.add(target, 8, 2.16)
        assert.equal(hits.marks[hits.next - 2]?.offset, 0)
        assert.ok((hits.marks[hits.next - 1]?.offset ?? 0) >= 50)
        assert.ok(hits.marks[hits.next - 1]?.heavy)
    }
})
