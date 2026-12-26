import assert from 'node:assert/strict'
import { test } from 'node:test'

import { duration, rows, stall } from './stall.ts'

test('One customer, one settlement. The first favor changes a single price.', () => {
    const cart = stall(121)
    const s = cart.state
    cart.tick(60)
    assert.equal(s.left, duration)
    assert.equal(s.capital, 110)
    const before = cart.cost('pin')
    cart.answer(true)
    cart.answer(true)
    assert.equal(s.served, 1)
    assert.equal(s.stock.chip, 0)
    assert.equal(cart.cost('pin'), before - 2)
    cart.buy('pin')
    assert.ok(cart.cost('pin') > before)
    cart.buy('pin')
    const cash = s.coins
    cart.buy('roll')
    assert.equal(cart.room(), 0)
    assert.equal(s.coins, cash)
    assert.equal(s.stock.pin, 1)
    cart.tick(2.5)
    assert.equal(s.stock.pin, 3)
    for (let i = 0; i < 25; i++) {
        cart.move(1)
    }
    cart.answer(true)
    assert.equal(s.served, 1)
    assert.equal(s.lost, 1)
    cart.tick(duration)
    assert.equal(s.left, 0)
    cart.answer(true)
    assert.equal(s.coins, cash)
})
test('Identical reactions need not mean identical purses', () => {
    const hints = new Map<number, Set<number>>()
    for (let seed = 1; seed <= 100; seed++) {
        const { cap, hint } = stall(seed).state.now
        const values = hints.get(hint) ?? new Set<number>()
        values.add(cap)
        hints.set(hint, values)
    }
    assert.ok([...hints.values()].some((s) => s.size === 3))
})

function haggle(cart: ReturnType<typeof stall>) {
    // Ask at the first hesitation. The visitor can still walk.
    while (cart.reply() !== 'I’d take that.') {
        cart.move(-1)
    }
    while (cart.reply() === 'I’d take that.') {
        cart.move(1)
    }
}

test('All eight goods trade. Compare no stock purchases with buying ahead in the same five minutes.', () => {
    for (const policy of ['coast', 'late', 'restock', 'price']) {
        let net = 0
        let joined = 0
        const seen = new Set<string>()
        for (let seed = 1; seed <= 500; seed++) {
            const cart = stall(seed)
            const s = cart.state
            cart.move(1)
            cart.move(-1)
            while (s.left > 0) {
                const { g } = s.now
                seen.add(g)
                if (policy === 'price' && s.stock[g]) {
                    haggle(cart)
                }
                if (policy === 'late' && !s.stock[g]) {
                    cart.buy(g)
                }
                cart.tick(3)
                if (!s.left) {
                    break
                }
                cart.answer(s.stock[g] > 0)
                if ((policy === 'restock' || policy === 'price') && !s.stock[s.next.g]) {
                    cart.buy(s.next.g)
                }
                cart.tick(2.4)
                assert.equal(s.coins, 42 + s.taken - s.spent)
                assert.ok(cart.room() >= 0 && s.coins >= 0)
            }
            net += s.coins - s.capital
            joined += Number(s.west >= 12 && s.east >= 12)
        }
        assert.equal(seen.size, rows.length)
        console.log(policy, net / 500, joined)
    }
})
test('Even in a fire sale, the clock stops as soon as every remaining trade is impossible', () => {
    const cart = stall(101)
    const s = cart.state
    for (const k of rows) {
        s.stock[k] = 0
    }
    s.stock.chip = 1
    s.coins = 0
    s.tags.chip = 1
    cart.answer(true)
    assert.equal(s.left, 0)
    assert.equal(s.coins, 1)
})
