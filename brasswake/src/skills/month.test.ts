import assert from 'node:assert/strict'
import { test } from 'node:test'

import { loads } from './loads.ts'
import type { Load } from './loads.ts'
import { doors, goods, lives, month, shelf } from './market.ts'
import type { Life, Trial } from './market.ts'

test('One supply table, first field then the mixed handoff and hostile residents', () => {
    const fields: (keyof Load)[] = ['win', 'beats', 'roll', 'cut', 'shaft', 'chip']
    for (const [name, rows] of loads) {
        const means = fields.map((f) => (rows.reduce((sum, row) => sum + row[f], 0) / rows.length).toFixed(2))
        console.log(name, ...means)
        if (name === 'yardPureSpark') {
            assert.deepEqual(means, ['0.62', '15.42', '1.82', '0.00', '0.00', '4.96'])
        }
    }
})

function run(life: Life, trial: Trial, seed: number, share = 0.2) {
    const result = month(life, trial, seed, share)
    const { stock, home, made, consumed, coins, till, ledger } = result
    const { freight, dues, fares, imports, relief } = ledger
    const start = trial === 'silent' ? 0 : 120
    const stake = trial === 'corner' || trial === 'reserve' ? 5000 : 0
    assert.equal(coins + till, 6000 + start + stake + freight + fares + relief - imports - dues)
    for (const g of goods) {
        const dump = g === 'roll' && trial === 'dump' ? 1000 : 0
        assert.equal(shelf[g] + made[g] + dump, consumed[g] + stock[g] + home[g])
        assert.ok(stock[g] >= 0 && stock[g] <= shelf[g] && home[g] >= 0)
    }
    assert.ok(result.daily.every((d) => d.coins >= 0 && d.till >= 0))
    return result
}

test('Thirty days, independent weather and encounter streams, paid and physical stocks balance', () => {
    for (const life of lives) {
        const runs = Array.from({ length: 50 }, (_, i) => run(life, 'road', 17 + i))
        const first = runs[0]
        assert.ok(first)
        const hours = [...doors, 'weapon', 'casting', 'rack'].map((door) => {
            const times = runs.map((m) => m.route[door] ?? Infinity).toSorted((a, b) => a - b)
            return ((times[24] ?? Infinity) / 60).toFixed(2)
        })
        const stuck = runs.filter((m) => m.route['circuit'] === undefined).length
        const gaps = runs.map((m) => m.longest).toSorted((a, b) => a - b)
        console.log(
            life,
            ...hours,
            'stuck, gap p50/p95, blocked, no weapon, end coin, relief',
            stuck,
            gaps[24],
            gaps[47],
            ...(['ridgeGap', 'earlyRidge', 'usefulGap'] as const).map(
                (k) => runs.map((m) => m[k]).toSorted((a, b) => a - b)[47],
            ),
            runs.reduce((s, m) => s + m.blocked, 0),
            runs.filter((m) => m.route['weapon'] === undefined).length,
            first.coins,
            first.ledger.relief,
        )
        assert.ok(first.route['circuit'] !== undefined)
        const { quiet, active, townQuiet, townActive } = first.cutting
        assert.ok(quiet >= active && townQuiet > townActive)
        console.log(life, first.cutting)
        if (life === 'pure') {
            assert.equal(stuck, 0)
            assert.equal(first.loaded, 1)
            console.log(first.ledger, first.consumed, first.till, first.trips, first.missed)
            for (const day of first.daily) {
                if ([1, 7, 8, 10, 14, 15, 21, 30].includes(day.day)) {
                    console.log(day.day, day.prices, day.stock)
                }
            }
        }
        if (life === 'maker') {
            assert.equal(first.escorts, first.trips)
        }
    }
})

test('Scarce carts, camping, total contest, speculation, oversupply and absence', () => {
    const trials: Trial[] = ['thin', 'road', 'camp', 'siege', 'corner', 'reserve', 'dump', 'away', 'silent']
    for (const trial of trials) {
        const life = ['thin', 'corner', 'reserve', 'dump'].includes(trial) ? 'fighter' : 'pure'
        const m = run(life, trial, 17)
        console.log(
            trial,
            m.route['circuit'],
            m.route['weapon'],
            m.trips,
            m.failures,
            m.missed,
            m.blocked,
            m.hungry,
            m.ledger.relief,
            m.coins,
            m.longest,
            m.shortages,
        )
        if (trial === 'dump' || trial === 'corner' || trial === 'reserve') {
            console.log(m.attack)
        }
        if (trial === 'away') {
            assert.equal(m.daily[6]?.coins, m.daily[13]?.coins)
            assert.equal(m.daily[6]?.stage, m.daily[13]?.stage)
            console.log(m.daily[6], m.daily[13], m.daily[14])
        }
        if (trial === 'dump') {
            assert.ok(m.attack.unsold > 800)
        }
        if (trial === 'corner' || trial === 'reserve') {
            assert.ok(m.attack.paid > m.attack.received)
        }
        if (trial === 'camp' || trial === 'siege') {
            assert.ok(m.route['circuit'] !== undefined)
        }
    }
})

test('Who pays to defend a boat? Pair the same 6,000 landings with and without a boarder', () => {
    const rams = loads.get('fieldPureSpark')
    const rivals = loads.get('rivalPureSpark')
    assert.ok(rams && rivals)
    let safe = 0
    let defended = 0
    let bill = 0
    for (const [i, ram] of rams.entries()) {
        const rival: Load | undefined = rivals[i]
        assert.ok(rival)
        safe += ram.win
        defended += ram.win * rival.win
        bill += rival.roll * 7 + rival.chip * 3
    }
    // One of eight claimants, 40 cargo bonus, passenger fare certain. A boarder
    // takes the cargo if nobody resists. Even ignore the additional weapon wear.
    console.log(
        'unopposed and contested clears, personal upside / defense cost',
        safe,
        defended,
        (5 * defended) / rams.length,
        bill / rams.length,
    )
    assert.ok(5 * defended < bill)
})

test('Same road without an active cut, and with every available shortcut', () => {
    for (const life of lives) {
        for (const share of [0, 1]) {
            const visits = Array.from({ length: 50 }, (_, i) => run(life, 'road', 17 + i, share))
            const complete = visits.filter((m) => m.route['circuit'] !== undefined)
            const median = (field: string) =>
                visits.map((m) => m.route[field] ?? Infinity).toSorted((a, b) => a - b)[24]
            console.log(
                life,
                share,
                complete.length,
                median('circuit'),
                median('weapon'),
                visits[0]?.cutting,
                visits[0]?.coins,
            )
            if (share === 0) {
                assert.equal(complete.length, 50)
                assert.equal(visits[0]?.cutting.active, 0)
                assert.equal(visits[0].cutting.townActive, 0)
            }
        }
    }
})
