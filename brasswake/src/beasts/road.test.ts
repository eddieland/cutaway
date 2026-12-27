import assert from 'node:assert/strict'
import { test } from 'node:test'

import type { Order, Style } from '../combat/bout.ts'
import { distance, flareCharge, rollHealth, styles } from '../combat/bout.ts'
import { dice } from '../mesh.ts'
import { guidance, orderAvailable } from './guidance.ts'
import { bird, contest, gate, kits, shelteredSalt, shrine } from './road.ts'
import type { Contest, Kit } from './road.ts'

function choose(g: Contest, policy: number): Order {
    const a = g.left
    const due = g.right.due === g.tick + 1
    if (policy === 3 && due && g.move === 'pound' && a.tile > 0) {
        return 'back'
    }
    if (policy === 3 && a.tile < 3 && g.right.tile > 3) {
        return 'close'
    }
    const fixed = (g.tick + 1) % 4 === 0
    if (a.bells && !a.muted && (policy === 1 ? fixed : policy >= 2 && due && g.bell && !g.caught)) {
        return 'answer'
    }
    if (policy > 0 && a.charge === flareCharge && !a.armed) {
        return 'flare'
    }
    if (a.food && a.hp <= a.max - rollHealth) {
        return 'eat'
    }
    return 'wait'
}
function duel(kit: Kit, style: Style, policy: number, seed: number) {
    const g = contest(gate, kit, style, seed)
    while (g.tick < 120 && g.left.hp && g.right.hp) {
        g.step(choose(g, policy))
    }
    return Number(g.left.hp > 0 && g.right.hp === 0)
}
test('North gate, paired dice across policies and gear', () => {
    for (const kit of kits) {
        const win = []
        for (let policy = 0; policy < 4; policy++) {
            const random = dice(631)
            let n = 0
            for (let i = 0; i < 6000; i++) {
                n += duel(kit, styles[i % styles.length] ?? 'Blade', policy, Math.floor(random() * 2 ** 32))
            }
            win.push(n)
        }
        console.log(kit.name, win)
        const [click = 0, fixed = 0, read = 0, moved = 0] = win
        assert.ok(kit.level === 40 ? click > 0 : click === 0, kit.name)
        assert.ok(click <= fixed && fixed < read && read < moved, kit.name)
        if (kit === kits[0]) {
            assert.ok(moved > 600 && moved < 3000)
        }
    }
})

// First two columns reuse the gate's clicker and winning policy verbatim.
// The third recognises the move only on its last tick. The fourth uses both.
function read(g: Contest, policy: number): Order {
    if (policy < 2) return choose(g, policy ? 3 : 0)
    const { left: a, right: b, move } = g
    const gap = distance(a, b)
    const n = b.due - g.tick
    if (n <= policy - 1) {
        if (move === 'fan' && (gap > 1 || n === 2)) return 'close'
        if (move === 'bill' && gap < 3) return 'back'
        if (move === 'hook' && gap !== 2) return gap > 2 ? 'close' : 'back'
        if (move === 'toll' && n === 1 && a.food) return 'eat'
        if (move === 'knell' && n === 1 && a.bells && !a.muted) return 'answer'
        if (move === 'vow') return n === 2 ? 'close' : 'wait'
    }
    if (move === 'fan' && gap > 1 && policy === 3) return 'close'
    if (a.charge === flareCharge && !a.armed) return 'flare'
    if (g.site === bird && a.food && a.hp <= a.max - rollHealth) return 'eat'
    return 'wait'
}
for (const site of [bird, shrine]) {
    test(site.name + ' on the gate dice', () => {
        for (const kit of kits) {
            const wins = [0, 1, 2, 3].map((policy) => {
                const random = dice(631)
                let n = 0
                for (let i = 0; i < 6000; i++) {
                    const g = contest(site, kit, styles[i % 3] ?? 'Blade', Math.floor(random() * 2 ** 32))
                    while (g.tick < 120 && g.left.hp && g.right.hp) g.step(read(g, policy))
                    if (g.left.hp && !g.right.hp) n++
                }
                return n
            })
            console.log(site.name, kit.name, wins)
            const [click = 0, ape = 0, last = 0, both = 0] = wins
            if (site === bird) {
                assert.ok(both > 2000 && both < 6000 && both > last && last >= Math.max(click, ape), kit.name)
            } else {
                assert.ok(both > 600 && both > last && last > Math.max(click, ape), kit.name)
            }
            assert.ok(ape < 180, kit.name)
        }
    })
}

test('The bill needs two steps. Only the first miss catches the rack. The hook spares exactly two.', () => {
    for (const gap of [1, 2, 3]) {
        const g = contest(bird, kits[1], 'Bow', 51)
        for (let t = 0; t < 4; t++) g.step('close')
        while (g.tick < 7) g.step('wait')
        g.step(gap === 3 ? 'back' : 'wait')
        const jab = g.step(gap > 1 ? 'back' : 'wait')
        assert.equal(jab.b.inside, gap < 3)
        assert.equal(jab.intervention, gap === 3)
        assert.equal(jab.aid, gap === 3 ? 12 : 0)
        assert.equal(g.right.due, gap === 3 ? 16 : 13)
        assert.equal(g.move, 'hook')
        while (g.tick < g.right.due - 2) g.step('wait')
        g.step(gap === 3 ? 'back' : 'wait')
        const rake = g.step(gap > 1 ? 'back' : 'wait')
        assert.equal(distance(g.left, g.right), gap)
        assert.equal(rake.b.inside, gap !== 2)
        if (gap === 3) {
            while (g.tick < 23) g.step('close')
            g.step('back')
            const again = g.step('back')
            assert.equal(again.b.contact, 'Short')
            assert.equal(again.intervention, false)
            assert.equal(again.aid, 0)
        }
    }
})

test('A full roll, a risky Answer, then a bow one beat early with a quiet last tick', () => {
    for (const bow of [true, false]) {
        for (const quiet of [true, false]) {
            const g = contest(shrine, kits[1], 'Blade', 51)
            for (let t = 0; t < 3; t++) g.step('wait')
            assert.ok(g.step('eat').payment)
            assert.equal(g.left.food, 1)
            assert.equal(g.left.hp, g.left.max)
            while (g.tick < 8) g.step('wait')
            const ring = g.step('answer')
            assert.ok(ring.intervention && ring.a.first && ring.b.damage >= 8)
            assert.equal(g.right.due, 16)
            while (g.tick < 14) g.step('wait')
            g.step(bow ? 'close' : 'wait')
            const vow = g.step(quiet ? 'wait' : 'close')
            assert.equal(vow.kept, bow && quiet)
            assert.equal(vow.b.attempt, !vow.kept)
            if (vow.kept) {
                while (g.tick < 20) g.step('wait')
                assert.ok(g.step('eat').payment)
                while (g.tick < 25) g.step('wait')
                const again = g.step('answer')
                assert.ok(again.a.first && !again.intervention)
                assert.equal(again.aid, 0)
            }
        }
    }
})

test('A second retreat to the wall still leaves a pocket for the hook. Preview includes both steps.', () => {
    const g = contest(bird, kits[1], 'Spark', 51)
    for (let i = 0; i < 9; i++) g.step('wait')
    g.left.tile = 0
    g.right.tile = 1
    assert.equal(g.move, 'hook')
    assert.equal(g.projectedGap('wait'), 2)
    assert.equal(g.right.tile, 1)
    while (g.move === 'hook') {
        const gap = g.projectedGap('wait')
        const { b } = g.step('wait')
        assert.equal(distance(g.left, g.right), gap)
        assert.equal(gap, 2)
        assert.equal(b.inside, false)
    }
})

test('Shelter reduces Salt wind to a known cost without changing the open hit', () => {
    for (const shelter of [true, false]) {
        const g = contest(bird, kits[0], 'Bow', 51)
        g.step('close')
        g.step('close')
        g.step('wait')
        const wind = g.step(shelter ? 'close' : 'back')
        assert.equal(wind.b.inside, !shelter)
        assert.equal(wind.salted, shelter)
        assert.equal(g.left.hp, g.left.max - wind.b.damage)
        if (shelter) assert.equal(wind.b.damage, shelteredSalt)
        else assert.ok(wind.b.damage > shelteredSalt)
    }
})


test('A starter Blade can win both fights by following the displayed orders', () => {
    for (const [site, run] of [[bird, 1], [shrine, 3]] as const) {
        let seed = 1539
        for (let i = 0; i < run; i++) seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
        const g = contest(site, kits[0], 'Blade', seed)
        while (g.tick < 120 && g.left.hp && g.right.hp) {
            const order = guidance(g)?.order ?? 'wait'
            assert.ok(orderAvailable(g, order))
            g.step(order)
        }
        assert.ok(g.left.hp > 0 && g.right.hp === 0, site.name)
    }
})
