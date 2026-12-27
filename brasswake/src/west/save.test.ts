import assert from 'node:assert/strict'
import { test } from 'node:test'
import { beatSec } from '../clock.ts'
import { game } from '../life.ts'
import { build } from '../world.ts'
import { bush, logs, roll, truffle } from './cargo.ts'
import { remember } from './save.ts'

const key = 'brasswake.bellwick.1'

test('An idle tab leaves the shared save alone, and a stale tab cannot overwrite it', (t) => {
    const storage = browser(t)
    const first = visit()
    const original = first.west.save()
    storage.values.set(key, original)
    const saveFirst = remember(first, query)
    const second = visit()
    const saveSecond = remember(second, query)

    first.state.time = 2 * beatSec
    second.state.time = 2 * beatSec
    saveFirst()
    saveSecond(true)
    assert.equal(storage.values.get(key), original)

    second.state.pack.add(logs, 1, true)
    saveSecond(true)
    const newer = storage.values.get(key)
    assert.equal(newer, second.west.save())

    first.state.pack.add(logs, 2, true)
    saveFirst(true)
    assert.equal(storage.values.get(key), newer)
    assert.match(first.state.line, /Another tab saved/)
})

test('A full or unavailable browser can save the same visit when storage recovers', (t) => {
    const storage = browser(t)
    storage.values.set('brasswake.sound', '0.5,0.5,yes')
    for (const name of ['QuotaExceededError', 'SecurityError']) {
        storage.values.delete(key)
        storage.error = name
        const play = visit()
        const write = remember(play, query)
        play.state.pack.add(logs, 1, true)
        write()
        assert.match(play.state.line, name === 'QuotaExceededError' ? /No room/ : /unavailable/)
        assert.equal(storage.values.has(key), false)

        storage.error = undefined
        play.state.time += beatSec
        write()
        assert.equal(storage.values.get(key), play.west.save())
        assert.equal(play.state.line, 'Visit saved.')
        assert.equal(storage.values.get('brasswake.sound'), '0.5,0.5,yes')
    }
})

const query = new URLSearchParams('skip&people=5')

function visit() {
    return game(build(), query)
}

function browser(t: { after(fn: () => void): void }) {
    const values = new Map<string, string>()
    const storage = { values, error: undefined as string | undefined }
    const events = new EventTarget()
    const replacements = {
        window: events,
        document: events,
        localStorage: {
            getItem(key: string) { return values.get(key) ?? null },
            setItem(key: string, value: string) {
                if (storage.error) throw new DOMException('Cannot write', storage.error)
                values.set(key, value)
            },
        },
    }
    for (const [key, value] of Object.entries(replacements)) {
        const prior = Object.getOwnPropertyDescriptor(globalThis, key)
        Object.defineProperty(globalThis, key, { configurable: true, value })
        t.after(() => {
            if (prior) Object.defineProperty(globalThis, key, prior)
            else Reflect.deleteProperty(globalThis, key)
        })
    }
    return storage
}

test('The dusk start has its own continuing visit, separate from Nell in Bellwick', (t) => {
    const { values } = browser(t)
    const ordinary = visit()
    const saveTown = remember(ordinary, query)
    ordinary.state.pack.add(logs)
    saveTown(true)
    const town = values.get(key)
    const dusk = new URLSearchParams('lodge')
    const first = visit()
    const saveHouse = remember(first, dusk)
    assert.ok(first.west.outside())
    assert.equal(first.west.data.inn.stage, 0)
    assert.equal(first.state.bag[logs], 0)
    first.state.pack.add(logs, 5)
    first.west.act('stack')
    first.update(10, 0.1)
    saveHouse(true)
    const resumed = visit()
    const saveAgain = remember(resumed, dusk)
    assert.equal(resumed.west.work, 'stack')
    resumed.update(15, 0.1)
    assert.equal(resumed.west.data.inn.stage, 1)
    saveAgain(true)
    const next = visit()
    remember(next, dusk)
    assert.equal(next.west.data.inn.stage, 1)
    assert.equal(next.state.bag[logs], 0)
    assert.equal(values.get(key), town)
    const bellwick = visit()
    remember(bellwick, query)
    assert.ok(!bellwick.west.data.open)
    assert.equal(bellwick.state.bag[logs], 1)
})

for (const outcome of ['mended', 'driven', 'led'] as const) {
    test(`The ${outcome} east road, holes and one delivery survive reload in a separate visit`, (t) => {
        const { values } = browser(t)
        const east = new URLSearchParams('boss=rutsow')
        const bellwick = visit().west.save()
        values.set(key, bellwick)
        const first = visit()
        const write = remember(first, east)
        Object.assign(first.west.data, { east: outcome, dug: false, baked: false })
        write(true)
        const second = visit()
        const save = remember(second, east)
        assert.equal(second.west.data.east, outcome)
        assert.equal(second.west.data.dug, false)
        second.west.data.dug = true
        second.state.pack.add(truffle, 1, true)
        save(true)
        const third = visit()
        const trade = remember(third, east)
        assert.equal(third.state.bag[truffle], 1)
        third.west.act('truffle')
        trade(true)
        const last = visit()
        remember(last, east)
        assert.equal(last.west.data.east, outcome)
        assert.ok(last.west.data.baked && last.west.data.dug)
        assert.equal(last.state.bag[truffle], 0)
        assert.equal(last.state.bag[roll], 1)
        assert.equal(values.get(key), bellwick)
    })
}

test('An older lodge and satchel keep their positions and contents on the new road', () => {
    const old = visit()
    old.state.pack.add(roll)
    old.west.data.inn.chest[logs] = 3
    const snapshot = JSON.parse(old.west.save())
    for (const a of [snapshot.bag, snapshot.loose, snapshot.data.inn.chest]) a.length = truffle
    delete snapshot.data.east
    delete snapshot.data.dug
    delete snapshot.data.baked
    const next = visit()
    next.west.restore(JSON.stringify(snapshot))
    assert.deepEqual(next.west.data.inn.chest, old.west.data.inn.chest)
    assert.deepEqual(next.state.bag, old.state.bag)
    assert.deepEqual(next.state.pack.loose, old.state.pack.loose)
    assert.equal(next.west.data.east, 'ruts')
})

test('Visits before the roll, truffle or bush still open and keep their saved freight', () => {
    for (const length of [roll, truffle, bush]) {
        const old = visit()
        old.state.pack.add(logs, 2)
        old.west.data.inn.chest[logs] = 4
        if (length > truffle) {
            old.state.pack.add(truffle, 1, true)
            old.west.data.east = 'led'
            old.west.data.dug = true
        }
        const snapshot = JSON.parse(old.west.save())
        for (const a of [snapshot.bag, snapshot.loose, snapshot.data.inn.chest]) a.length = length
        delete snapshot.data.well
        delete snapshot.data.wellStage
        const next = visit()
        next.west.restore(JSON.stringify(snapshot))
        assert.deepEqual(next.west.data, old.west.data)
        assert.deepEqual(next.state.bag, old.state.bag)
        assert.deepEqual(next.state.pack.loose, old.state.pack.loose)
        assert.equal(next.state.bag[bush], 0)
    }
})

test('The Well keeps its checkpoint, water, axle bush and repair in a visit of its own', (t) => {
    const { values } = browser(t)
    const separate = new URLSearchParams('boss=well')
    const ordinary = visit().west.save()
    for (const name of [key, 'brasswake.rutsow.1', 'brasswake.lodge.1']) values.set(name, ordinary)
    const start = visit()
    const save = remember(start, separate)
    start.west.data.wellStage = 2
    save(true)
    const dry = visit()
    const win = remember(dry, separate)
    assert.equal(dry.west.data.wellStage, 2)
    assert.equal(dry.west.data.well, 'dry')
    dry.west.data.well = 'water'
    win(true)
    const wet = visit()
    const take = remember(wet, separate)
    assert.equal(wet.west.data.well, 'water')
    wet.west.data.well = 'carried'
    wet.state.pack.add(bush, 1, true)
    take(true)
    const town = visit()
    const fit = remember(town, separate)
    town.state.pack.fall()
    assert.equal(town.state.bag[bush], 1)
    town.west.act('pulley')
    fit(true)
    const restored = visit()
    remember(restored, separate)
    assert.equal(restored.west.data.well, 'fitted')
    assert.equal(restored.state.bag[bush], 0)
    for (const name of [key, 'brasswake.rutsow.1', 'brasswake.lodge.1']) assert.equal(values.get(name), ordinary)
})
