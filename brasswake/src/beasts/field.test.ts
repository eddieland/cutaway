import assert from 'node:assert/strict'
import { test } from 'node:test'

import type { Order } from '../combat/bout.ts'
import { game } from '../life.ts'
import { index } from '../land.ts'
import { bagSize } from '../bag/carry.ts'
import { logs, roll, truffle } from '../west/cargo.ts'
import { carter, hollow } from './east.ts'
import { Rig } from '../motion.ts'
import { build } from '../world.ts'
import { ape, cart, fisher, outline, toll } from './carving.ts'
import { roadNotes, roadside } from './field.ts'
import { fallLesson, guidance, orderAvailable } from './guidance.ts'
import { articulate } from './pose.ts'
import { bird, contest, gate, kits, shrine, sow } from './road.ts'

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

test('Walk from the market past all five sites and leave without spending anything', () => {
    const { road, advance } = session('skip')
    const bag = [...road.state.bag]
    assert.equal(road.kit, kits[0])
    for (const a of road.actors) {
        road.use(a.body)
        advance(a.site === sow ? 350 : 125)
        assert.equal(road.seen, a)
        assert.equal(road.state.hero.x, a.site === sow ? 29 : a.site.x)
        assert.equal(road.state.hero.z, a.site === sow ? 0 : a.site.z + (a.site === gate ? 5 : 4))
        assert.equal(road.fight, undefined)
        road.dismiss()
        advance(1)
        assert.equal(road.seen, undefined)
    }
    road.walk(0, 4)
    advance(215)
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

test('Leaving a live fight clears its order and returns control to the town camera', () => {
    const { road, advance } = session('skip')
    const { state } = road
    const first = road.actors[0]
    assert.ok(first)
    const camera = [state.yaw, state.pitch, state.distance]
    const bag = [...state.bag]
    road.use(first.body)
    advance(125)
    road.challenge()
    advance(27)
    assert.ok(road.fight?.tick)
    road.command('answer')
    assert.equal(road.order, 'answer')
    state.yaw += 0.36
    road.leaveFight()
    advance(1)
    assert.equal(road.fight, undefined)
    assert.equal(road.seen, undefined)
    assert.equal(road.focus, undefined)
    assert.equal(road.order, 'wait')
    assert.equal(state.tool, 0)
    assert.ok(road.slash > 10 && road.turn > 10 && road.burst > 10 && road.aid > 10)
    assert.equal(first.active, false)
    assert.deepEqual([state.yaw, state.pitch, state.distance], camera)
    assert.deepEqual(state.bag, bag)
    road.walk(0, 4)
    advance(145)
    assert.equal(state.hero.z, 4)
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
    const sizes = [ape(true), ape(false), outline(), fisher(), toll(), cart(), fisher(true), toll(true)].map(
        (m) => m.indices.length / 3,
    )
    assert.ok(
        sizes.every((n, i) => n > 0 && n <= ([1755, 290, 52, 500, 400, 300, 800, 960][i] ?? 0)),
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

test('A first visit on foot can pass every offer or take the loan and strike', () => {
    const { road, advance } = session('')
    const bag = [...road.state.bag]
    assert.ok(road.state.flight)
    advance(200)
    road.state.flight = false
    road.walk(0, -24)
    advance(100)
    assert.equal(road.seen?.site, gate)
    assert.equal(road.kit, kits[0])
    for (const site of [bird, shrine]) {
        assert.equal(road.nextSite, site)
        road.walkOn()
        advance(70)
        assert.equal(road.seen?.site, site)
        assert.equal(road.fight, undefined)
    }
    road.walkOn()
    advance(90)
    assert.match(road.state.line, /End of the north road/)
    assert.equal(road.seen?.site, undefined)
    assert.deepEqual(road.state.bag, bag)

    const first = road.actors[0]
    assert.ok(first)
    road.use(first.body)
    advance(190)
    assert.equal(road.seen?.site, gate)
    road.challenge()
    advance(15)
    const match = road.fight
    assert.ok(match)
    assert.equal(match.right.hp, gate.hp - 6)
    assert.deepEqual(road.state.bag, bag)
})

test('the oak fades in place and reverses when the visitor leaves', () => {
    const { road, advance } = session('boss=ape')
    assert.equal(road.oakOpacity, 1)
    road.challenge()
    advance(2)
    const half = road.oakOpacity
    assert.ok(half > 0 && half < 1)
    advance(3)
    assert.equal(road.oakOpacity, 0)
    road.leaveFight()
    advance(1)
    assert.ok(road.oakOpacity > 0 && road.oakOpacity < half)
    advance(4)
    assert.equal(road.oakOpacity, 1)
})

test('The wall lesson refers to room that had to be made earlier', () => {
    const { road, advance } = session('boss=ape')
    road.challenge()
    advance(1)
    const g = road.fight
    assert.ok(g)
    for (let i = 0; i < 3; i++) {
        road.command('back')
        advance(6)
    }
    advance(24)
    assert.equal(g.left.tile, 0)
    assert.equal(g.move, 'pound')
    g.left.hp = 1
    advance(6)
    assert.match(road.result, /Two fists/)
    assert.match(road.lesson, /wall.*Close earlier/)
    advance(28)
    assert.match(road.lesson, /wall/)
})

for (const site of [gate, bird, shrine]) {
    test(site.name + ' holds a ring as the crowd watches, flinches and scatters', () => {
        const { road, advance } = session('boss=' + site.id)
        const locals = road.state.people.slice(36, 42)
        assert.ok(locals.every((p) => p.activity === 'Watching ' + site.name))
        road.challenge()
        advance(1)
        let flinch = false,
            run = false
        for (let i = 0; i < 40; i++) {
            advance(1)
            for (const p of locals) {
                assert.ok(Math.abs(p.target.x - site.x) >= 4.25)
                if (p.activity === 'Flinching' && p.left < -1) flinch = true
                if (p.activity === 'Running for cover' && p.moving) run = true
            }
        }
        assert.ok(flinch && run)
        road.leaveFight()
        advance(1)
        assert.equal(road.seen, undefined)
        road.walk(0, 4)
        advance(220)
        assert.equal(road.audience, undefined)
    })
}

test('A late retreat cannot clear a point-blank bill. Waiting with Blade can lose a safe gap.', () => {
    const g = contest(bird, kits[1], 'Blade', 51)
    while (g.tick < 7) g.step('close')
    assert.match(guidance(g)?.text ?? '', /Back now.*Back next/)
    g.step('wait')
    assert.equal(g.projectedGap('back'), 2)
    assert.match(guidance(g)?.text ?? '', /Too late/)
    g.left.tile = g.right.tile - 3
    assert.equal(g.projectedGap('wait'), 2)
    assert.match(guidance(g)?.text ?? '', /Back now/)
    g.left.weapon = 'Bow'
    assert.match(guidance(g)?.text ?? '', /clear/)
})


test('The player can follow the shrine cues through two payments and get an actionable fall lesson', () => {
    const { road, advance } = session('boss=3')
    while (road.kit !== kits[0]) road.changeKit()
    road.challenge()
    advance(1)
    const g = road.fight
    assert.ok(g)
    let next = -1
    for (let i = 0; i < 650 && !road.result; i++) {
        if (next !== g.tick) {
            next = g.tick
            const cue = guidance(g)
            if (cue) {
                assert.ok(orderAvailable(g, cue.order), cue.text)
                road.command(cue.order)
            }
        }
        advance(1)
    }
    assert.match(road.result, /Fell to Bread toll/)
    assert.equal(g.left.food, 0)
    assert.match(road.lesson, /both rolls paying tolls.*loan/)
    road.command('close')
    assert.equal(road.order, 'wait')
    road.retry()
    assert.equal(road.order, 'wait')
    assert.equal(road.fight?.left.food, 2)
})

test('A toll lesson distinguishes a roll spent early from one still in hand', () => {
    const g = contest(shrine, kits[0], 'Blade', 17)
    assert.match(fallLesson(g, 'wait', 0), /Spend a roll on the tick/)
    g.left.food = 0
    assert.match(fallLesson(g, 'wait', 1), /Save your rolls/)
})

test('Two deliberate presses cancel, and a press in the final 50 ms goes into the current tick', () => {
    const { world, road } = session('boss=2')
    road.challenge()
    let now = road.state.time
    const update = (dt: number) => road.update(now += dt, dt)
    update(0.2)
    const g = road.fight
    assert.ok(g)
    road.command('back')
    road.command('back')
    assert.equal(road.order, 'wait')
    const tile = g.left.tile
    update(0.2)
    update(0.151)
    assert.equal(g.tick, 0)
    road.command('back')
    update(0.05)
    assert.equal(g.tick, 1)
    assert.equal(g.left.tile, tile - 1)
    assert.equal(road.order, 'wait')
    assert.ok(world.land.height(road.state.hero.x, road.state.hero.z) > 0)
})


test('Road captions name the current tell and respect the displayed order', () => {
    const g = contest(shrine, kits[0], 'Blade', 51)
    g.left.hp = 20
    g.left.charge = 3
    g.step('wait')
    g.step('wait')
    assert.ok(roadNotes(g).some((n) => n.caption === 'Bread toll · 2 ticks'))
    assert.ok(!roadNotes(g).some((n) => n.id === 'bread' || n.id === 'ready'))
    g.step('wait')
    g.left.hp = g.left.max
    assert.equal(guidance(g)?.order, 'eat')
    assert.ok(roadNotes(g).some((n) => n.caption === 'Bread toll · next tick'))
    assert.ok(roadNotes(g).some((n) => n.id === 'bread' && n.caption === 'Eat · pay one roll'))
    assert.ok(!roadNotes(g).some((n) => n.id === 'charge' || n.id === 'ready'))
})

test('A wheel a week, then a clear road, one truffle and a warm roll from Pell', () => {
    const { road, advance, world } = session('boss=rutsow')
    const { state, east, west } = road
    const pig = road.actors.find((a) => a.site === sow)
    const driver = state.people[carter]
    assert.ok(pig && driver)
    assert.equal(driver.target.name, 'Hobb')
    assert.match(driver.activity, /wheel a week/)
    assert.ok(Math.abs(east.cart.z) > 3)
    assert.equal(world.land.blocked[index(sow.x, sow.z)], 1)
    const habits = new Set<string>()
    for (let i = 0; i < 36; i++) {
        habits.add(pig.body.note.split(' ')[0] ?? '')
        advance(10)
    }
    assert.deepEqual([...habits], ['Rooting', 'Eating', 'Wallowing', 'Sleeping'])
    road.trail()
    assert.ok(road.caps)
    assert.equal(west.data.east, 'ruts')
    road.trail()
    advance(180)
    assert.equal(west.data.east, 'led')
    assert.ok(!road.fight && world.objects.includes(east.hole))
    assert.equal(pig.body.z, hollow.z)
    assert.ok(Math.abs(east.cart.z) < 1)
    assert.equal(world.land.blocked[index(sow.x, sow.z)], 0)
    assert.ok(state.pack.add(logs, bagSize - state.pack.places()))
    road.use(east.hole)
    assert.ok(!west.data.dug)
    state.pack.take(logs)
    road.use(east.hole)
    east.search()
    assert.equal(state.bag[truffle], 1)
    assert.ok(!world.objects.includes(east.hole))
    west.act('truffle')
    assert.ok(!west.data.baked)
    road.returnToPell()
    advance(185)
    assert.ok(west.market())
    west.act('truffle')
    west.act('truffle')
    assert.equal(state.bag[roll], 1)
    assert.equal(state.bag[truffle], 0)
    assert.ok(west.data.baked)
    assert.match(state.line, /Pell/)
})

for (const drive of [true, false]) {
    test(
        drive
            ? 'A Close in each opening drives her alive to the hollow'
            : 'Fighting to the end leaves new boards and the prize',
        () => {
            const { road, advance, world } = session('boss=rutsow')
            const { data } = road.west
            const pig = road.seen
            assert.ok(pig && pig.site === sow)
            road.challenge(drive)
            advance(1)
            const g = road.fight
            assert.ok(g)
            while (!road.result && g.tick < 300) {
                const cue = guidance(g)
                if (cue) road.command(cue.order)
                advance(6)
            }
            assert.equal(g.driven, drive)
            assert.equal(data.east, drive ? 'driven' : 'mended')
            assert.equal(road.state.bag[truffle], drive ? 0 : 1)
            road.retry()
            assert.equal(road.fight, g)
            advance(80)
            assert.ok(!road.fight)
            assert.equal(world.objects.includes(pig.body), drive)
            assert.equal(world.objects.includes(road.east.hole), drive)
            if (drive) assert.equal(pig.body.z, hollow.z)
            road.challenge()
            advance(1)
            assert.ok(!road.fight)
            road.walkOn()
            advance(80)
            assert.equal(road.state.hero.x, 42)
            assert.ok(!road.seen)
        },
    )
}

test('Falling in the ruts explains the last order and keeps loose freight, the loan and the retry separate', () => {
    const { road, advance } = session('boss=rutsow')
    road.state.pack.add(logs, 2)
    const cargo = [...road.state.bag]
    road.challenge()
    advance(55)
    const hp = road.fight?.right.hp
    advance(48)
    road.command('back')
    advance(6)
    assert.match(road.result, /Charge · 12/)
    assert.match(road.lesson, /one more step Back/)
    assert.deepEqual(road.state.bag, cargo)
    assert.equal(road.west.data.east, 'ruts')
    road.retry()
    advance(55)
    assert.equal(road.fight?.right.hp, hp)
    road.leaveFight()
    assert.equal(road.state.hero.x, 29)
    assert.deepEqual(road.state.bag, cargo)
})

test('A silent traveller sees the same commitment as the warning captions', () => {
    const g = contest(sow, kits[0], 'Blade', 7)
    for (let n = 1; n <= 8; n++) {
        const r = g.step(n === 4 || n === 8 ? 'back' : 'wait')
        const notes = roadNotes(g, r)
        if (n === 2 || n === 7)
            assert.ok(notes.some((note) => note.caption === (n === 2 ? 'Turn a sod' : 'Charge') + ' · 2 ticks'))
        if (n === 3 || n === 8)
            assert.ok(notes.some((note) => note.caption === (n === 3 ? 'Turn a sod' : 'Charge') + ' · next tick'))
    }
})
