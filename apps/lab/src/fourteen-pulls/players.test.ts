import assert from 'node:assert/strict'
import { test } from 'node:test'

import { createRng } from '@cutaway/core'
import type { Rng } from '@cutaway/core'

import { bays, crowd, Fight } from './fight.ts'
import type { Play, Bay } from './fight.ts'

type Player = (play: Play, beat: number, rng: Rng) => Bay | undefined

// Read the pose and then the boots, without access to the adjudicator, cuts, RNG or visit.
function watch(p: Play) {
    return p.crew[p.taut ? p.mate : p.driver]?.bay
}

function fullest(p: Play, _beat: number, rng: Rng) {
    const size = bays.map((b) => crowd(p, b).length)
    const full = bays.filter((b) => size[b] === Math.max(...size))
    return full[rng.int(full.length)]
}

function idle(): undefined {
    // No input before the window closes.
}

const players: Record<string, Player> = {
    fullest,
    left: () => 0,
    middle: () => 1,
    right: () => 2,
    random: (_p, _beat, r) => bays[r.int(3)],
    rhythm: (_p, beat) => bays[beat % 3],
    wedge: (p) => p.carrier,
    watching: (p, _b, r) => (r.chance(0.8) ? watch(p) : bays[r.int(3)]),
    watch,
    idle,
}

function trial(name: string, player: Player, count: number) {
    let visits = 0
    let long = 0
    let stops = 0
    let blows = 0
    let conflicts = 0
    let ropes = 0
    let temptations = 0
    for (let seed = 1; seed <= count; seed++) {
        const fight = new Fight(seed)
        const rng = createRng(seed + count)
        for (let beat = 0; ; beat++) {
            const p = fight.play
            if (p.taut) {
                ropes++
            }
            const sizes = bays.map((b) => crowd(p, b).length)
            const visible = watch(p)
            assert.ok(visible !== undefined)
            const bodies = crowd(p, visible).length
            if (p.taut || p.slack || p.bait || sizes.some((size, b) => b !== visible && size >= bodies)) {
                temptations++
            }
            if (bodies < Math.max(...sizes)) {
                conflicts++
            }
            blows++
            if (fight.drop(player(p, beat, rng)).stopped) {
                stops++
            }
            if (fight.over) {
                break
            }
            fight.next()
            assert.ok(fight.visit <= 14 && beat < 14 * 13)
        }
        visits += fight.visit
        if (fight.visit === 14) {
            long++
        }
    }
    return {
        name,
        visits: visits / count,
        long: long / count,
        stops: stops / blows,
        conflict: conflicts / blows,
        ropes: ropes / blows,
        choices: temptations / blows,
    }
}

test('Who can keep the boats waiting?', () => {
    const rows = Object.entries(players).map(([name, player]) => trial(name, player, 1000))
    console.table(rows)
    for (const row of rows) {
        if (row.name === 'watch' || row.name === 'watching') {
            assert.ok(row.long > 0.95)
            assert.ok(row.conflict > 0.65 && row.choices > 0.95)
        } else {
            assert.ok(row.visits < 9.5 && row.long < 0.05)
        }
    }
})

test('Return paths use real cuts. A second successful stand costs a catch but spoils the next pull.', () => {
    const f = new Fight(42)
    let slips = 0
    for (let i = 0; i < 98; i++) {
        const p = f.play
        const h = f.hall
        assert.equal(h.cuts.length, i)
        if (p.taut || p.slipped) {
            assert.ok(p.carrier === f.last || (f.visit >= 4 && p.carrier === f.before))
            assert.notEqual(p.carrier, p.other)
            if (p.mate === 'Hook' && h.railGone) {
                assert.notEqual(p.other, 1)
            }
        }
        if (p.slipped) {
            assert.equal(p.slack, true)
            assert.equal(p.taut, false)
            slips++
        }
        if (h.gap !== undefined && !h.bridge) {
            assert.equal(crowd(p, h.gap).length, 1)
        }
        const bay = watch(p)
        assert.ok(f.drop(bay).stopped)
        assert.equal(h.cuts.at(-1)?.bay, bay)
        if (f.drained) {
            assert.equal(h.pins.length, Math.floor(f.visit / 2))
            assert.equal(h.scrap, f.visit % 2 === 1)
        }
        if (!f.over) {
            f.next()
        }
    }
    assert.equal(f.hall.bridge, true)
    assert.equal(f.hall.railGone, true)
    assert.equal(slips, 6)
})

test('Counterfactual replay with the same seed and a different last blow', () => {
    let changed = 0
    for (let seed = 1; seed <= 100; seed++) {
        const a = new Fight(seed)
        const b = new Fight(seed)
        for (let i = 0; i < 6; i++) {
            a.drop(undefined)
            b.drop(undefined)
            a.next()
            b.next()
        }
        // Pick the two misses, so each game ends this visit on the same beat, with
        // the very same dice to roll next time. The new scar is the only difference.
        const misses = bays.filter((bay) => bay !== a.play.carrier)
        a.drop(misses[0])
        b.drop(misses[1])
        a.next()
        b.next()
        assert.equal(a.visit, 2)
        assert.equal(b.visit, 2)
        if (a.play.carrier !== b.play.carrier) {
            changed++
        }
    }
    assert.ok(changed > 30)
})
