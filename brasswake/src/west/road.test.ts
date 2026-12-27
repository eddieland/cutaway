import assert from 'node:assert/strict'
import { test } from 'node:test'
import { beatSec } from '../clock.ts'
import { build } from '../world.ts'
import { game } from '../life.ts'
import { roadside } from '../beasts/field.ts'
import { braid, coins, fibre, logs, wick } from './cargo.ts'
import { foot, fork } from './places.ts'

function visit(json?: string) {
    const world = build()
    const q = new URLSearchParams('skip&people=48')
    const road = roadside(world, game(world, q), q)
    const { state, west } = road
    if (json) west.restore(json)
    function frames(n: number) {
        for (let i = 0; i < n; i++) road.update(state.time + 0.1, 0.1)
    }
    function settle() {
        let timeout = 600
        do {
            frames(1)
            assert.ok(timeout--, 'Unfinished ' + (west.way ?? west.work ?? 'fight'))
        } while (state.walking || west.way || west.work || west.fight)
    }
    function choose(...actions: string[]) {
        for (const action of actions) {
            west.act(action)
            settle()
        }
    }
    frames(1)
    return { west, world, road, state, pack: state.pack, choose, settle, frames, hero: state.hero }
}

test('A cut load fits one place at a time. Leave the last strip on the tree, then come back', () => {
    const { pack, choose, west, state } = visit()
    assert.ok(pack.add(5, 6, true))
    choose('talk', 'tree')
    assert.equal(pack.places(), 12)
    assert.equal(state.bag[logs], 2)
    assert.equal(state.bag[fibre], 0)
    choose('jig')
    assert.equal(pack.shoulder, false)
    assert.equal(state.bag[logs], 2)
    pack.take(5)
    choose('tree', 'jig')
    assert.ok(pack.shoulder)
    assert.equal(pack.places(), 9)
    choose('drop')
    pack.add(6, 3)
    choose('load')
    assert.equal(pack.places(), 12)
    assert.ok(pack.shoulder)
    assert.equal(west.data.ground, null)
})

test('Keep a partial run through a closed tab, reserve the inputs until the last knot and put up one ladder', () => {
    const first = visit()
    first.choose('talk')
    first.west.act('tree')
    first.frames(44)
    assert.equal(first.state.bag[logs], 1)
    const second = visit(first.west.save())
    second.settle()
    assert.ok(second.west.ready())
    second.west.act('jig')
    second.frames(53)
    assert.equal(second.west.work, 'bind')
    assert.equal(second.state.bag[logs], 2)
    const third = visit(second.west.save())
    third.settle()
    assert.ok(third.pack.shoulder)
    assert.equal(third.state.bag[logs], 0)
    third.choose('lodge')
    assert.equal(third.hero.x, fork)
    third.west.act('long')
    third.frames(95)
    assert.ok(third.hero.z <= -8)
    const fourth = visit(third.west.save())
    fourth.settle()
    assert.equal(fourth.hero.x, foot)
    fourth.west.act('raise')
    fourth.frames(25)
    assert.equal(fourth.west.data.open, false)
    assert.ok(fourth.pack.shoulder)
    const fifth = visit(fourth.west.save())
    fifth.settle()
    assert.equal(fifth.west.data.open, true)
    assert.equal(fifth.pack.shoulder, false)
    fifth.choose('climb')
    const roof = visit(fifth.west.save())
    assert.ok(roof.west.data.roof)
    assert.ok(roof.hero.y > 7)
    roof.choose('gather', 'ride')
    assert.equal(roof.state.bag[wick], 1)
    assert.equal(roof.pack.loose[wick], 0)
    assert.ok(roof.west.market())
    assert.equal(roof.west.data.open, true)
})

test('A fall costs only loose goods and the ladder on the shoulder. A grounded ladder and owned tools survive', () => {
    for (const lower of [false, true]) {
        const { state, pack, choose, west, road, world, hero } = visit()
        choose('talk', 'tree', 'jig')
        for (const o of [world.trees[0], world.pools[0], world.anvil, world.jobs.find((a) => a.verb === 'Mine')]) {
            assert.ok(o)
            road.use(o)
            assert.match(state.line, /both hands/)
        }
        road.command('Bow')
        assert.notEqual(road.style, 'Bow')
        choose('lodge')
        pack.add(logs, 1, true)
        pack.add(logs, 2)
        if (lower) {
            choose('drop', 'style')
            assert.equal(west.data.style, 'Bow')
        }
        choose('fight')
        assert.equal(hero.x, 0)
        assert.equal(pack.shoulder, false)
        assert.equal(state.bag[logs], 1)
        assert.deepEqual(state.bag.slice(0, 4), [1, 1, 1, 1])
        assert.equal(west.data.fell, true)
        assert.equal(Boolean(west.data.ground), lower)
        if (lower) choose('load')
        else choose('tree', 'jig')
        assert.equal(pack.shoulder, true)
    }
})

test('Two free sleeve echoes take the short cut. Loose roof wick is different from paid coins', () => {
    const { west, pack, choose, frames, settle, state, hero } = visit()
    choose('talk', 'tree', 'jig', 'lodge', 'build', 'listen')
    assert.equal(hero.x, fork)
    choose('build', 'build')
    assert.equal(west.bells, 2)
    const from = state.time
    choose('listen')
    assert.equal(hero.x, foot)
    assert.ok(state.time - from <= 36 * beatSec)
    assert.equal(west.data.build, 'Pure')
    assert.ok(!west.data.cleared)
    choose('gather', 'sell')
    assert.equal(state.bag[wick], 0)
    assert.equal(state.bag[coins], 0)
    choose('raise', 'climb')
    west.act('gather')
    frames(20)
    west.act('twist')
    settle()
    assert.equal(pack.loose[braid], 1)
    const time = state.time
    choose('ride')
    assert.ok(state.time - time < 14)
    choose('talk', 'sell', 'tree', 'talk', 'sell', 'talk', 'sell')
    assert.equal(state.bag[coins], 20)
    assert.deepEqual(west.data.purses, [0, 0])
    assert.deepEqual(west.data.filled, [true, true])
    const next = visit(west.save())
    next.choose('talk', 'sell')
    assert.equal(next.west.buyer, -1)
    assert.equal(next.state.bag[coins], 20)
    assert.ok(next.west.data.open)
})

test('A map walk cannot skip the latch. Keep the queued order on reload and win with the ladder still up', () => {
    let v = visit()
    v.choose('talk', 'tree', 'jig')
    v.road.walk(foot, 0)
    v.settle()
    assert.ok(v.west.atFork())
    v.choose('lodge')
    assert.ok(v.west.atFork())
    v.west.act('fight')
    let resumed = false
    let tick = -1
    for (let n = 0; n < 300 && v.west.fight; n++) {
        const g = v.west.fight
        if (tick !== g.tick) {
            tick = g.tick
            const { b } = g.preview('wait', 'wait')
            if (b.attempt && g.right.weapon === 'Crush') v.west.turn('back')
            else if (b.attempt && g.left.bells) v.west.turn('answer')
            else if (g.left.hp < 23 && g.left.food) v.west.turn('eat')
            else if (g.left.charge === 3) v.west.turn('flare')
            if (!resumed && v.west.order === 'back') {
                resumed = true
                v = visit(v.west.save())
                assert.equal(v.west.fight?.tick, tick)
                assert.equal(v.west.fight?.left.hp, g.left.hp)
                assert.equal(v.west.order, 'back')
            }
        }
        v.frames(1)
    }
    assert.ok(resumed)
    assert.ok(v.west.data.cleared)
    assert.ok(v.pack.shoulder)
    v.choose('lodge', 'raise', 'climb', 'rest')
    assert.ok(v.west.data.resting)
    const next = visit(v.west.save())
    assert.ok(next.west.data.resting)
    next.choose('rest', 'down')
    assert.equal(next.hero.x, foot)
    assert.ok(next.west.data.open)
    assert.ok(!next.west.data.roof)
})

test('The traveler returns tomorrow to find one grounded load. The horn does not turn a porter back', () => {
    const first = visit()
    first.choose('talk', 'tree', 'jig', 'lodge')
    first.west.act('long')
    first.frames(56)
    first.road.use(first.world.horn)
    assert.equal(first.west.way, 'trail')
    first.choose('drop')
    const next = visit(first.west.save())
    assert.deepEqual(next.west.data.ground, first.west.data.ground)
    assert.equal(next.world.objects.filter((o) => o.name === 'Ladder').length, 1)
    next.choose('load', 'lodge', 'raise')
    assert.ok(next.west.data.open)
    assert.ok(!next.world.objects.includes(next.west.groundLoad))
    next.frames(74)
    const porter = next.state.people[42]
    assert.equal(porter?.activity, 'Climbing')
    assert.ok(porter.target.y > next.hero.y)
    next.choose('climb')
    assert.ok(next.pack.add(5, 8, true))
    next.choose('gather')
    assert.equal(next.pack.places(), 12)
    assert.equal(next.state.bag[wick], 0)
    next.pack.take(5)
    next.choose('gather', 'ride', 'talk', 'sell')
    assert.equal(next.state.bag[coins], 9)
    assert.equal(next.pack.places(), 12)
    assert.deepEqual(next.west.data.purses, [5, 6])
    assert.deepEqual(next.west.data.filled, [true, false])
})

test('Nell and the lantern both bring the walker to the same conversation', () => {
    for (const lamp of [false, true]) {
        const { state, frames, road, world, west, settle } = visit()
        const nell = state.people[0]
        assert.ok(nell && west.greeting())
        const low = nell.left
        frames(19)
        assert.ok(nell.left > low + 0.3)
        road.use(lamp ? world.lantern : nell.target)
        settle()
        assert.ok(west.data.met && !west.greeting())
        assert.equal(west.buyer, 0)
        assert.ok(west.near(nell.target.x, nell.target.z, 1.8))
    }
})

test('A dropped ladder beyond the latch is reachable after choosing a route', () => {
    const first = visit()
    first.choose('talk', 'tree', 'jig', 'lodge', 'long', 'drop', 'home')
    const second = visit(first.west.save())
    second.choose('load')
    assert.ok(second.west.atFork())
    assert.ok(second.west.loadBeyondLatch())
    second.choose('load')
    assert.equal(second.hero.x, fork)
    assert.match(second.state.line, /beyond the latch/)
    second.choose('long', 'load')
    assert.ok(second.pack.shoulder)
    assert.equal(second.west.data.ground, null)
})

test('The first loaded steps sound on the slower beat as soon as the carrier leaves the jig', () => {
    const { state, choose, west, frames } = visit()
    choose('talk', 'tree', 'jig')
    let steps = 0
    state.sound = (name) => {
        if (name === 'step') steps++
    }
    west.act('lodge')
    frames(1)
    steps = 0
    frames(24)
    assert.equal(steps, 4)
})
