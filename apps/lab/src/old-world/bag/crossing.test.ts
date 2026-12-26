import assert from 'node:assert/strict'
import { test } from 'node:test'

import { bout, timer, until } from '../combat/bout.ts'
import type { Bout, Build, Order, Rival, Style } from '../combat/bout.ts'
import { dice } from '../mesh.ts'

// hunt.test.ts policy for the ram. The second fight can also be the hostile resident from market.ts.
function hunt(g: Bout): Order {
    const { left: a, right: b, beat } = g
    if (until(b, a, beat) === 1) {
        if (a.tile && b.hp > 14) {
            return 'back'
        }
        if (a.bells && !a.muted) {
            return 'answer'
        }
    }
    if (a.charge === 3 && !a.armed) {
        return 'flare'
    }
    return a.food && a.hp <= a.max - 8 ? 'eat' : 'wait'
}
const people: Rival[] = ['MrsKnife', 'SirSock', 'teaTax', 'oldMoss']
const profiles: [Build, Style][] = [
    ['Pure', 'Spark'],
    ['Pure', 'Bow'],
    ['Round', 'Blade'],
]
function crossing(
    build: Build,
    style: Style,
    rolls: number,
    supplies: number,
    rival: boolean,
    rest: boolean,
    strip: boolean,
) {
    const random = dice(68543)
    let eaten = 0,
        empty = 0,
        first = 0,
        wear = 0,
        won = 0
    for (let i = 0; i < 6000; i++) {
        const seed = Math.floor(random() * 2 ** 32)
        const resident = people[i % 4] ?? 'MrsKnife'
        let food = rolls
        let ammo = supplies
        let health = Infinity
        for (const foe of ['Kiln ram', rival ? resident : 'Kiln ram'] as const) {
            const g = bout(style, build, foe, health === Infinity ? seed : seed ^ 0x51ac)
            const { left: a, right: b } = g
            const ready = Math.min(2, food)
            a.food = ready
            a.hp = Math.min(a.hp, health)
            while (a.hp && b.hp && g.beat < 120) {
                // Turn around with a dry weapon. Never roll a free attack or a free Answer.
                if (style !== 'Blade' && a.used[style] >= ammo) {
                    empty++
                    break
                }
                const order = foe === 'Kiln ram' ? hunt(g) : timer(a, b, g.beat)
                // A knife-only escort can't counter with weapons that stayed in town.
                const swap = order === 'Spark' || order === 'Bow' || order === 'Blade'
                g.step(swap ? 'wait' : order, foe === 'Kiln ram' ? 'wait' : timer(b, a, g.beat))
            }
            wear += a.used[style]
            eaten += ready - a.food
            if (!a.hp || b.hp) {
                break
            }
            if (health === Infinity) {
                first++
            } else {
                won++
            }
            health = rest ? a.max : a.hp
            if (!rest) {
                food = strip ? 0 : food - (ready - a.food)
                ammo -= a.used[style]
            }
        }
    }
    return { first, won, empty, eaten, wear }
}
test('Two visits, same dice and seal, no free provisions between fights', () => {
    for (const [build, style] of profiles) {
        for (const hostile of [false, true]) {
            const run = (rolls: number, ammo: number, rest = false, strip = false) =>
                crossing(build, style, rolls, ammo, hostile, rest, strip)
            const rows = [run(2, 99, true), run(2, 12, false, true), run(2, 6), run(2, 12), run(4, 12), run(4, 24)]
            console.log(style, hostile, rows)
            for (const r of rows) {
                assert.ok(r.first >= r.won && r.wear > 0)
            }
            assert.ok((rows[5]?.won ?? 0) > (rows[1]?.won ?? 0))
        }
    }
})
