import assert from 'node:assert/strict'
import { test } from 'node:test'

import { Passage } from './passage.ts'
import { keys, sites, Walker } from './shore.ts'

test('Every station is reachable from each of the others, with water on all sides', () => {
    const w = new Walker()
    for (const from of keys) {
        for (const dest of keys) {
            w.x = sites[from].x
            w.z = sites[from].z + 1
            w.visit(dest)
            assert.equal(w.move(30), dest)
            assert.equal(w.x, sites[dest].x, dest)
            assert.equal(w.z, sites[dest].z + 1, dest)
        }
    }
})
test('A full load, one bid and a quiet pole. The flask returns empty, not a thirteenth slot', () => {
    const p = new Passage()
    assert.equal(p.free, 5)
    p.load()
    assert.equal(p.free, 0)
    p.start('stem')
    for (let n = 0; n < 10; n++) {
        p.finishLot()
    }
    assert.equal(p.job, undefined)
    assert.equal(p.flask.sap, 10)
    p.start('wax')
    p.finishLot()
    assert.equal(p.pole, true)
    assert.equal(p.free, 1)
    assert.equal(p.flask.sap, 0)
    p.sell('wood')
    p.stock.wood = 4
    p.sell('wood')
    assert.equal(p.stock.coins, 9)
    assert.equal(p.stock.wood, 4)
    assert.ok(p.check('bind'))
    p.fit()
    assert.equal(p.pole, false)
    assert.equal(p.installed, true)
})
test('Reserve the entire oven batch before spending a sheaf and merge shafts by twelves', () => {
    const p = new Passage()
    p.stock.sheaf = 2
    assert.ok(p.start('bake'))
    assert.equal(p.stock.sheaf, 2)
    p.stock.sheaf--
    p.start('bake')
    p.finishLot()
    assert.equal(p.free, 0)
    p.sell('roll')
    assert.equal(p.passengers, 1)
    p.load()
    assert.equal(p.free, 0)
    p.start('bind')
    p.finishLot()
    assert.equal(p.free, 0)
    p.finishLot()
    assert.equal(p.stock.shafts, 24)
    assert.equal(p.free, 1)
})
test('A road fall spends shots, food and freight. No borrowed mark survives the loan', () => {
    const p = new Passage()
    p.pole = true
    p.style = 'Bow'
    p.flask.sap = 8
    p.load()
    p.engage('Kiln ram')
    for (let i = 0; i < 50 && !p.verdict; i++) {
        if (i === 6) {
            p.order = 'eat'
        }
        p.step()
    }
    assert.equal(p.verdict, 'Fell')
    assert.equal(p.stock.roll, 1)
    assert.equal(p.stock.shafts, 12 - p.wear)
    assert.equal(p.flask.sap + p.stock.wood, 0)
    assert.equal(p.pole, false)
    p.build = 'Round'
    p.engage('Malt rook')
    assert.deepEqual(p.game?.left.practice, { Blade: 0, Bow: 0, Spark: 0, Defense: 0 })
    assert.equal(p.game.left.bells, 0)
})
test('One Answer changes ownership on the same rolls. Nothing else is needed to board', () => {
    for (const ring of [false, true]) {
        const p = new Passage()
        p.engage('Prize bout')
        for (let i = 0; i < 50 && !p.verdict; i++) {
            if (ring && i === 4) {
                p.order = 'answer'
            }
            p.step()
        }
        assert.equal(p.brass, ring)
        assert.equal(p.game?.points, ring ? 21 : 30)
        p.fit()
        assert.equal(p.installed, ring)
    }
})
test('Nell leaves a full packet alone if her coins would take a thirteenth place', () => {
    const p = new Passage()
    p.stock.coins = 0
    p.load()
    assert.match(p.sell('shafts'), /room/u)
    assert.equal(p.stock.shafts, 12)
    assert.equal(p.sold.shafts, false)
    p.spend('shafts', 6)
    p.sell('shafts')
    assert.equal(p.stock.coins, 12)
    assert.equal(p.free, 0)
})
test('Shoot personal shafts first and spill only the loose shares on a fall', () => {
    const p = new Passage()
    p.stock.shafts = 8
    p.stock.wood = 1
    p.start('bind')
    p.finishLot()
    p.spend('shafts', 3)
    assert.equal(p.stock.shafts, 11)
    p.stock.sheaf = 1
    p.start('bake')
    p.finishLot()
    assert.equal(p.stock.roll, 7)
    p.engage('Kiln ram')
    for (let i = 0; i < 11; i++) {
        p.step()
    }
    assert.equal(p.verdict, 'Fell')
    assert.equal(p.stock.shafts, 5)
    assert.equal(p.stock.roll, 2)
    assert.equal(p.marks.Binding + p.marks.Baking, 2)
})
