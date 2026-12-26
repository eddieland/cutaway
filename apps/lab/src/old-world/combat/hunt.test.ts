import assert from 'node:assert/strict'
import { test } from 'node:test'

import { beatSec } from '../life.ts'
import { bout } from './bout.ts'
import { defeat } from './recap.ts'
import { quarry, loads } from './road.ts'

type Sample = ReturnType<typeof loads> extends Generator<infer T> ? T : never

// Food, cuts, shafts and chips. Never divide the second bill by everyone who set out.
function bill(rows: Sample['first'][] | NonNullable<Sample['second']>[]) {
    const means = []
    for (const key of ['food', 'cuts', 'shafts', 'chips'] as const) {
        const total = rows.reduce((sum, row) => sum + row[key], 0)
        means.push(total ? (total / rows.length).toFixed(2) : '0')
    }
    return means.join(' / ')
}

function report(rows: Sample[]) {
    const sample = rows[0]
    assert.ok(sample)
    assert.equal(rows.length, 1000)
    const survivors = rows.flatMap((r) => (r.second ? [r.second] : []))
    const fresh = rows.reduce((sum, r) => sum + (r.fresh ?? 0), 0)
    const through = survivors.reduce((sum, r) => sum + r.win, 0)
    const empty = rows.filter((r) => r.second && r.first.food === 2).length
    const percent = (n: number) => ((100 * n) / survivors.length).toFixed(1)
    console.log(
        '|',
        sample.name,
        '|',
        sample.build,
        sample.style,
        '|',
        bill(rows.map((r) => r.yard)),
        '|',
        bill(rows.map((r) => r.first)),
        '|',
        survivors.length,
        '|',
        percent(empty),
        '|',
        bill(survivors),
        '|',
        percent(through),
        '|',
        percent(fresh),
        '|',
        (through / 10).toFixed(1),
        '|',
    )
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
        let count = 0
        const groups = new Map<string, Sample[]>()
        for (const sample of loads(name)) {
            const { yard: r, auto, build, style, first, second } = sample
            const key = `${build} ${style}`
            const group = groups.get(key) ?? []
            group.push(sample)
            groups.set(key, group)
            assert.equal(Boolean(first.win), Boolean(second))
            assert.ok(first.food + (second?.food ?? 0) <= 2)
            assert.ok(first.shafts + (second?.shafts ?? 0) <= 6)
            assert.ok(first.chips + (second?.chips ?? 0) <= 6)
            count++
            click += auto
            timed += r.win
            food += r.food
            death += r.dead
            beats += r.beats
            bells += r.bells
            flares += r.flares
            cuts += r.cuts
            shafts += r.shafts
            chips += r.chips
        }
        assert.equal(count, 9000)
        assert.equal(groups.size, 9)
        for (const group of groups.values()) {
            report(group)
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

test('The death line remembers the incoming claw and order, even after the weapon changed', () => {
    const g = bout('Blade', 'Pure', 'Fen latch', 729)
    for (let i = 0; i < 5; i++) {
        g.step('wait', 'wait')
    }
    g.left.hp = 1
    const before = g.preview('answer', 'wait')
    const end = g.step('answer', 'wait')
    assert.equal(g.right.weapon, 'Claw')
    assert.equal(g.left.hp, 0)
    assert.equal(defeat(before, end, 'answer'), `The crush hit for ${end.b.damage} on beat 6 as you rang.`)
})

test('On the third hunt a single changed bite turns a defeat into a win on identical dice', () => {
    for (const bite of [13, 9]) {
        const g = bout('Blade', 'Pure', 'Fen latch', (729 + 2 * 0x9e3779b9) >>> 0)
        while (g.left.hp && g.right.hp && g.beat < 30) {
            const beat = g.beat + 1
            g.step(
                beat === bite || beat === 11
                    ? 'eat'
                    : beat === 4 || beat === 10
                      ? 'answer'
                      : beat === 7 || beat === 17
                        ? 'flare'
                        : beat % 6 === 0 && beat <= 18
                          ? 'back'
                          : 'wait',
                'wait',
            )
        }
        assert.deepEqual([g.beat, g.left.hp, g.right.hp], bite === 13 ? [24, 0, 5] : [22, 15, 0])
    }
})

test('Three losses on the same dice distinguish recovery, ringing and a surviving target', () => {
    for (const [ring, bite, line] of [
        [0, 0, 'The crush hit on beat 18. Your swing was due on 20.'],
        [18, 0, 'The crush hit for 19 on beat 18 as you rang.'],
        [4, 5, 'The crush hit on beat 18. Your blow left it at 3.'],
    ] as const) {
        const g = bout('Blade', 'Pure', 'Fen latch', 729)
        for (let i = 1; i < 18; i++) {
            g.step(i === ring ? 'answer' : i === bite ? 'eat' : 'wait', 'wait')
        }
        const action = ring === 18 ? 'answer' : 'wait'
        const before = g.preview(action, 'wait')
        const end = g.step(action, 'wait')
        assert.equal(g.left.hp, 0)
        assert.equal(defeat(before, end, action), line)
    }
})
