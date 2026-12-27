import assert from 'node:assert/strict'
import { test } from 'node:test'

import { tickMs } from '../clock.ts'
import { distance, flareCharge, rollHealth, styles } from '../combat/bout.ts'
import type { Order } from '../combat/bout.ts'
import { dice } from '../mesh.ts'
import { fallLesson, guidance, shelter } from './guidance.ts'
import { contest, driveGoal, kits, sow } from './road.ts'
import type { Contest } from './road.ts'

// The same three boots apart at the warning. In the second rut the bank is underfoot.
test('Only earth between the boots and the charge stops her, even with identical gaps', () => {
    for (let seed = 0; seed < 128; seed++) {
        for (const safe of [false, true]) {
            const g = contest(sow, kits[4], 'Bow', seed)
            for (let i = 1; i <= 8; i++) {
                g.step(safe && i === 3 ? 'close' : safe && i === 8 ? 'back' : 'wait')
            }
            assert.equal(g.left.tile, 2)
            assert.equal(g.right.tile, 5)
            assert.equal(distance(g.left, g.right), 3)
            assert.equal(g.bank, safe ? 3 : 2)
            const expected = g.chargeEnd('wait')
            const hit = g.step('wait')
            assert.equal(g.right.tile, expected)
            assert.equal(hit.stopped, safe)
            assert.equal(hit.b.damage, safe ? 0 : 12)
            assert.equal(g.open, safe ? 3 : 0)
        }
    }
})

function blade() {
    const g = contest(sow, kits[0], 'Blade', 5)
    for (let i = 1; i <= 7; i++) {
        const r = g.step(i === 4 ? 'back' : 'wait')
        if (i === 4) {
            assert.equal(r.b.damage, 0)
            assert.equal(g.bank, 3)
        }
    }
    assert.equal(g.move, 'charge')
    assert.equal(g.right.due - g.tick, 2)
    return g
}

test('One late Back lands on the crest. Answer can strike first and still take twelve', () => {
    const g = blade()
    g.step('wait')
    assert.match(fallLesson(g, 'back', 0), /one more step Back/)
    assert.equal(g.step('back').b.damage, 12)
    const bell = blade()
    bell.step('wait')
    const r = bell.step('answer')
    assert.ok(r.a.first)
    assert.equal(r.b.damage, 12)
    assert.equal(bell.stops, 0)
    const trapped = contest(sow, kits[1], 'Bow', 4)
    for (let i = 0; i < 8; i++) trapped.step('back')
    assert.equal(trapped.bank, 0)
    assert.match(fallLesson(trapped, 'wait', 0), /edge/)
    assert.equal(trapped.step('wait').b.damage, 12)
})

test('Two steps, a broken bank, three open ticks and one chance to drive her', () => {
    const g = blade()
    g.step('back')
    assert.match(shelter(g, 'wait'), /On bank · 1 step/)
    assert.match(shelter(g, 'back'), /behind bank/)
    assert.match(shelter(g, 'flare'), /exposed/)
    assert.equal(g.projectedTile('wait'), 4)
    assert.equal(g.projectedTile('back'), 2)
    const r = g.step('back')
    assert.ok(r.stopped)
    assert.equal(r.b.damage, 0)
    assert.equal(r.aid, 20)
    assert.equal(g.bank, undefined)
    assert.equal(g.right.tile, 3)
    assert.equal(g.right.due, 16)
    for (let i = 3; i; i--) {
        assert.equal(g.open, i)
        g.left.due = g.tick + 1
        assert.ok(g.step('wait').a.damage >= 8)
        assert.equal(g.right.tile, 3)
    }
    assert.equal(g.open, 0)
    g.step('wait')
    assert.equal(g.right.tile, 4)
    const drive = contest(sow, kits[1], 'Blade', 5, true)
    while (drive.tick < 12) drive.step(drive.open ? 'close' : (guidance(drive)?.order ?? 'wait'))
    assert.equal(drive.pushes, 1)
    assert.equal(drive.stops, 1)
    assert.equal(drive.driven, false)
})

type Reader = 'click' | 'last' | 'both'
function choose(g: Contest, reader: Reader): Order {
    const { left: a, right, move, bank } = g
    const n = right.due - g.tick
    if (reader !== 'click') {
        if (n === 1 && move === 'dig' && g.projectedGap('wait') === 1 && a.tile) return 'back'
        if (bank !== undefined && n <= (reader === 'last' ? 1 : 2) && g.projectedTile('wait') >= bank && a.tile)
            return 'back'
        if (move === 'dig' && !g.open && n > 1 && a.tile < 2) return 'close'
        if (a.charge === flareCharge && !a.armed) return 'flare'
    }
    if (a.food && a.max - a.hp >= rollHealth) return 'eat'
    return 'wait'
}

test('East road on the north road dice, 2,000 starts per weapon and policy', () => {
    for (const kit of kits) {
        for (const reader of ['click', 'last', 'both'] as const) {
            const random = dice(631)
            const wins = [0, 0, 0]
            const times: number[] = []
            for (let i = 0; i < 6000; i++) {
                const k = i % styles.length
                const g = contest(sow, kit, styles[k] ?? 'Blade', Math.floor(random() * 2 ** 32))
                while (g.tick * tickMs < 180000 && g.left.hp && g.right.hp) g.step(choose(g, reader))
                if (g.left.hp && !g.right.hp) {
                    times.push(g.tick)
                    wins[k] = (wins[k] ?? 0) + 1
                }
            }
            times.sort((a, b) => a - b)
            console.log(kit.name, reader, wins, 'ticks (min, median, p95, max)', [
                times[0],
                times[Math.floor(times.length / 2)],
                times[Math.floor(times.length * 0.95)],
                times.at(-1),
            ])
            assert.deepEqual(
                wins,
                reader === 'click' ? [0, 0, 0] : reader === 'last' ? [0, 2000, 2000] : [2000, 2000, 2000],
            )
            if (reader === 'both') assert.ok(times.every((n) => n * tickMs >= 90000 && n * tickMs <= 180000))
        }
    }
})

test('The cues alone suffice with every loan, including driving her away alive', () => {
    for (const kit of kits)
        for (const style of styles)
            for (const drive of [true, false]) {
                for (let seed = 1; seed <= 64; seed++) {
                    const g = contest(sow, kit, style, seed, drive)
                    while (g.tick < 300 && g.left.hp && g.right.hp && !g.driven) g.step(guidance(g)?.order ?? 'wait')
                    assert.equal(g.left.hp, g.left.max)
                    assert.equal(g.driven, drive)
                    assert.equal(g.right.hp > 0, drive)
                    if (drive) assert.equal(g.pushes, driveGoal)
                    assert.ok(g.tick * tickMs >= 90000 && g.tick * tickMs <= 180000)
                }
            }
})

test('In Drive off an exhausted sow retreats even if a push was missed', () => {
    const g = contest(sow, kits[1], 'Blade', 2, true)
    while (g.tick < 300 && g.left.hp && g.right.hp) {
        const order = guidance(g)?.order ?? 'wait'
        g.step(g.open && order === 'close' ? 'wait' : order)
    }
    assert.ok(g.left.hp)
    assert.equal(g.right.hp, 0)
    assert.equal(g.pushes, 0)
    assert.ok(g.driven)
})
