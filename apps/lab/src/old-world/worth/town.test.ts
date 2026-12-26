import assert from 'node:assert/strict'
import { test } from 'node:test'

import { month, goods, shelf } from '../skills/market.ts'
import { ask, bid, step } from './stock.ts'
import { options, town } from './town.ts'

test('Unmodified one-person control and marginal prices on every shelf', () => {
    const control = month('pure', 'road', 17)
    assert.deepEqual([control.coins, control.till], [27658, 8714])
    for (const g of goods) {
        assert.equal(bid(g, shelf[g]), 0)
        for (let n = 1; n <= shelf[g]; n++) {
            assert.equal(ask(g, n) - bid(g, n - 1), step[g])
        }
    }
})

test('All seven towns balance to the coin, the drop and the last repair', () => {
    for (const option of options) {
        const { jobs, ledger, book, stock, cast, till, road, daily } = town(option)
        const { freight, fares, dues, relief, imports, sold, bought, gear, punt, lights, bell, escort, loan } = ledger
        const end = daily.at(-1)
        assert.ok(end)
        if (option === 'orders' || option === 'paired') {
            assert.equal(jobs.repeatFares, 0)
            assert.ok(jobs.claimed > 0 && jobs.claimed <= jobs.posted && jobs.empty > 0)
            assert.ok(ledger.dispatch <= jobs.claimed * 90)
        }
        assert.equal(daily.length, 60)
        assert.equal(cast.length, 300)
        assert.equal(till, 6000 + freight + relief + bought + gear - sold - imports - ledger.dispatch)
        assert.equal(
            end.coins,
            300 * 120 + ledger.dispatch + fares + sold - bought - gear - dues - escort - loan - punt - lights - bell,
        )
        assert.equal(
            end.top,
            cast
                .map((p) => p.coins)
                .toSorted((a, b) => b - a)
                .slice(0, 30)
                .reduce((s, n) => s + n, 0),
        )
        assert.equal(Object.keys(book).length, 25)
        for (const [name, b] of Object.entries(book)) {
            assert.equal(b.open + b.made, b.input + b.meals + b.road + b.fitted + b.close, name)
            assert.ok(Object.values(b).every((n) => Number.isSafeInteger(n) && n >= 0))
        }
        for (const g of goods) {
            assert.ok(stock[g] >= 0 && stock[g] <= shelf[g])
        }
        assert.ok(cast.every((p) => p.coins >= 0 && p.ten >= 0 && p.bells <= 6))
        assert.ok(cast.every((p) => p.chance > 0 || !(p.boat + p.lights + p.bells)))
        assert.ok(cast.every((p) => !p.trips || p.circuit > 0))
        assert.ok(Math.abs(road.west - road.east) <= 1)
        for (const name of ['punt', 'lights', 'bell'] as const) {
            assert.equal(
                ledger[name] > 0,
                option === name ||
                    option === 'together' ||
                    ((option === 'orders' || option === 'paired') && name !== 'punt'),
            )
        }
    }
})
