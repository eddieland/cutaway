import assert from 'node:assert/strict'
import { test } from 'node:test'
import { bagSize } from '../bag/carry.ts'
import { beatSec } from '../clock.ts'
import type { Order } from '../combat/bout.ts'
import { game } from '../life.ts'
import { View } from '../renderer.ts'
import { bush, logs, roll } from '../west/cargo.ts'
import { build } from '../world.ts'
import { roadCamera } from './camera.ts'
import { roadside } from './field.ts'
import { skins } from './pose.ts'
import { reading, well } from './well.ts'
import { dial } from './wheel.ts'

function visit() {
    const world = build()
    const q = new URLSearchParams('boss=well&people=5')
    const road = roadside(world, game(world, q), q)
    const { state, mill } = road
    let time = 0
    function frame(dt = 0) {
        time += dt
        road.update(time, dt)
    }
    function ticks(n: number) {
        for (let i = 0; i < n * 6; i++) frame(beatSec / 6)
    }
    function start() {
        road.challenge()
        frame()
        assert.ok(road.fight?.wheel)
        assert.equal(road.fight.left.weapon, 'Bow')
        assert.equal(road.fight.tick, 0)
    }
    // Use only the words painted on the low face, including through both rests.
    function follow() {
        const g = road.fight!
        const { action } = reading(g.wheel!, g.match, road.order)
        const key = action.startsWith('Take ') ? action.split(' ')[1] as Order :
            action.startsWith('Back') ? 'back' : action.startsWith('Close') ? 'close' :
            action === 'Flare now' ? 'flare' : undefined
        if (key) {
            road.command(key)
            assert.equal(road.order, key)
        }
        ticks(1)
    }
    frame()
    assert.equal(road.seen, mill.actor)
    return { road, state, mill, frame, ticks, start, follow }
}

test('One order in 600 ms. Walk on is open at the offer, mid-stroke, during rest and after a fall', () => {
    for (const stop of ['offer', 'stroke', 'rest', 'fall']) {
        const { road, state, start, frame, follow, ticks } = visit()
        const { pack } = state
        pack.add(logs, 2)
        pack.add(roll, 2, true)
        pack.shoulder = true
        const before = JSON.stringify(pack)
        if (stop !== 'offer') {
            start()
            road.command('Spark')
            road.command('back')
            assert.equal(road.order, 'back')
            road.command('back')
            assert.equal(road.order, 'wait')
            road.command('close')
            for (let i = 0; i < 5; i++) frame(0.1)
            frame(0.099)
            assert.equal(road.fight?.tick, 0)
            frame(0.0011)
            assert.equal(road.fight?.tick, 1)
            assert.equal(road.fight?.left.tile, 5)
            assert.equal(road.fight?.left.weapon, 'Bow')
            if (stop === 'rest') {
                for (let i = 0; i < 73; i++) follow()
                assert.equal(road.fight?.wheel?.pause, 8)
            }
            if (stop === 'fall') {
                ticks(130)
                assert.equal(road.fight?.left.hp, 0)
                assert.match(road.lesson, /^You stood at gap [0-9] when the pointer marked [0-9]\.$/)
            }
        }
        road.walkOn()
        ticks(20)
        assert.equal(road.fight, undefined)
        assert.equal(road.seen, undefined)
        assert.equal(state.walking, false)
        assert.equal(state.hero.z, -4)
        assert.equal(JSON.stringify(pack), before)
    }
})

test('The ninth slip ends the loan. Retry keeps the highest stage, even when the visitor survives on rolls', () => {
    const { road, state, start, follow, ticks } = visit()
    const { data } = road.west
    road.changeKit()
    state.pack.add(logs)
    const before = JSON.stringify(state.pack)
    start()
    for (const stage of [1, 2]) {
        const g = road.fight!
        for (let i = 0; i < 150 && g.wheel!.stage < stage; i++) follow()
        assert.equal(data.wellStage, stage)
        // Hold the wrong tool, even if the first stamp has already been matched.
        while (g.left.hp && g.tick < 400) {
            const tool = g.wheel!.stroke.tool
            road.command(g.left.food && g.left.max - g.left.hp >= 8 ? 'eat' : tool === 'Spark' ? 'Blade' : 'Spark')
            ticks(1)
        }
        assert.equal(g.wheel?.slips, 9)
        assert.match(road.result, /chain slipped/)
        assert.match(road.lesson, /^You held [A-Za-z]+ when the stamp called for [A-Za-z]+\.$/)
        assert.equal(JSON.stringify(state.pack), before)
        road.retry()
        assert.equal(road.fight?.wheel?.stage, stage)
        assert.equal(road.fight?.wheel?.seated, 0)
        assert.equal(road.fight?.wheel?.slips, 0)
        assert.equal(road.fight?.left.hp, 35)
        assert.equal(road.fight?.left.food, 2)
    }
})

test('A full pack leaves exactly one bush at the trough, followed by one repair in Bellwick', () => {
    const { road, state, mill, ticks, start, follow } = visit()
    const { data } = road.west
    const { pack } = state
    pack.add(logs, bagSize - pack.places())
    const before = JSON.stringify(pack)
    const { actor } = mill
    ticks(4)
    assert.ok(actor.rotation > 0)
    start()
    for (let i = 0; i < 319; i++) follow()
    assert.equal(road.fight?.right.hp, 0)
    assert.equal(road.fight?.wheel?.slips, 0)
    assert.equal(actor.flow, 0)
    const stop = actor.rotation
    ticks(10)
    assert.ok(actor.rotation < stop)
    assert.equal(actor.flow, 1)
    assert.equal(data.well, 'water')
    assert.equal(JSON.stringify(pack), before)
    pack.take(logs)
    mill.take()
    mill.take()
    road.challenge()
    ticks(1)
    assert.equal(road.fight, undefined)
    assert.equal(data.well, 'carried')
    assert.equal(pack.bag[bush], 1)
    assert.equal(pack.loose[bush], 0)
    road.west.act('pulley')
    assert.equal(data.well, 'carried')
    road.returnToRigger()
    ticks(55)
    assert.ok(road.west.market())
    road.west.act('pulley')
    road.west.act('pulley')
    mill.take()
    assert.equal(pack.bag[bush], 0)
    assert.equal(data.well, 'fitted')
    assert.equal(actor.flow, 1)
})

test('The full low face clears the HUD. The rim leaves both frames and the open hands leave the phone', () => {
    const triangles = skins.well.mesh.indices.length / 3
    console.log('Wheel, arms and hanging gauge', triangles)
    assert.ok(triangles <= 1948)
    for (const still of [false, true]) {
        const { road, mill, start, follow } = visit()
        const a = mill.actor
        a.still = still
        const v = new View()
        start()
        const { x, y, z } = a.body
        let shock = 0
        for (let i = 0; i < 319; i++) {
            for (const [width, height] of [[390, 844], [1440, 900]] as const) {
                v.width = width
                v.height = height
                roadCamera(v, road)
                v.project(x, y + well.height, z)
                assert.ok(v.sy < 0)
                v.project(x, y + dial.y, z + dial.z)
                assert.ok(v.sx > 140 && v.sx < width - 140)
                assert.ok(v.sy > 140 && v.sy < height - 210)
                if (width === 390) {
                    v.project(x - 6.49, y + 3.27, z + 2)
                    assert.ok(v.sx < 0)
                    v.project(x + 6.49, y + 6.59, z + 2)
                    assert.ok(v.sx > width)
                }
            }
            follow()
            shock = Math.max(shock, Math.abs(a.shake))
        }
        assert.equal(shock, still ? 0 : 1)
        assert.equal(road.state.bag[bush], 1)
        assert.equal(road.fight?.right.hp, 0)
    }
})

test('Even a retreat past the marks leaves the boots and low face clear of the controls', () => {
    const { road, start, ticks, frame } = visit()
    const v = new View()
    start()
    for (let tile = 5; tile >= 0; tile--) {
        road.command(tile === 5 ? 'close' : 'back')
        ticks(1)
        if (tile === 5) frame(0.25) // Sample after movement, before automatic pursuit.
        const hero = road.state.hero
        assert.equal(road.fight?.left.tile, tile)
        for (const [width, height] of [[390, 844], [1440, 900]] as const) {
            v.width = width
            v.height = height
            roadCamera(v, road)
            v.project(hero.x, hero.y, hero.z)
            assert.ok(v.sy < height - 150, 'boots at ' + v.sy)
            v.project(well.x, road.mill.actor.body.y + dial.y, well.z + dial.z)
            assert.ok(v.sy > 145 && v.sy < height - 210)
        }
    }
})
