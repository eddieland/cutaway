import assert from 'node:assert/strict'
import { test } from 'node:test'

import { createRng } from '@cutaway/core'
import type { Rng } from '@cutaway/core'

import { bays, crossing, crowd, Fight } from './fight.ts'
import type { Play, Bay } from './fight.ts'
import { Round } from './round.ts'

type Player = (play: Play, beat: number, rng: Rng) => Bay | undefined

// Read the pose and then the boots, without access to the adjudicator, cuts, RNG or visit.
function rope(p: Play) {
    return p.crew[p.taut ? p.mate : p.driver]?.bay
}

// Start with the hand holding the wedge. Trace each quicker way up, from slowest to fastest.
function watch(p: Play) {
    let bay = p.crew[p.driver]?.bay
    for (const hand of [
        p.taut ? p.mate : undefined,
        p.catch,
        p.climb === undefined ? undefined : 'Rung',
        p.swing === undefined ? undefined : 'Mallet',
    ] as const) {
        if (!hand || (hand === 'Lamp' && p.bait)) {
            continue
        }
        const end = p.crew[hand]?.bay
        if (end !== p.water || p.brace) {
            bay = end
        } else if (p.pier !== undefined) {
            bay = p.crew.Hook?.bay
        }
    }
    return bay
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
    fewest: (p, _beat, r) => {
        const sizes = bays.map((b) => crowd(p, b).length)
        const small = bays.filter((b) => sizes[b] === Math.min(...sizes))
        return small[r.int(small.length)]
    },
    left: () => 0,
    middle: () => 1,
    right: () => 2,
    random: (_p, _beat, r) => bays[r.int(3)],
    rhythm: (_p, beat) => bays[beat % 3],
    wedge: (p) => p.carrier,
    rope,
    watching: (p, _b, r) => (r.chance(0.8) ? watch(p) : bays[r.int(3)]),
    watch,
    idle,
}

function trial(name: string, player: Player, count: number) {
    let visits = 0
    let long = 0
    let byNine = 0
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
        if (fight.visit <= 9) {
            byNine++
        }
        if (fight.visit === 14) {
            long++
        }
    }
    return {
        name,
        visits: visits / count,
        byNine: byNine / count,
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
        if (row.name === 'rope') {
            assert.ok(row.visits >= 7 && row.visits < 9.1 && row.byNine >= 0.95 && row.long === 0)
        }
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

function timedTrial(delay: number) {
    let visits = 0
    let long = 0
    let late = 0
    let stops = 0
    let blows = 0
    const count = 1000
    for (let seed = 1; seed <= count; seed++) {
        const r = new Round(seed)
        const rng = createRng(seed + count)
        const clock = createRng(seed + 2 * count)
        const f = r.fight
        while (!f.over) {
            if (r.phase === 'start' || r.phase === 'ready') {
                const chosen = rng.chance(0.8) ? watch(f.play) : bays[rng.int(3)]
                assert.ok(chosen !== undefined)
                const ms = 470 + clock.int(251) + delay
                blows++
                if (ms < r.durationMs) {
                    r.tick(ms)
                    r.tap(chosen)
                } else {
                    late++
                }
            }
            r.tick(r.durationMs - r.ageMs)
            if ((r.phase === 'impact' || r.phase === 'pin') && r.saved) {
                stops++
            }
        }
        visits += f.visit
        if (f.visit === 14) {
            long++
        }
    }
    return { delay, visits: visits / count, long: long / count, late: late / blows, stops: stops / blows }
}

test('The same imperfect reader, a quarter second later on the game clock', () => {
    const onTime = timedTrial(0)
    const delayed = timedTrial(250)
    console.table([onTime, delayed])
    assert.ok(onTime.long > 0.95)
    assert.ok(delayed.long > 0.8 && delayed.late > 0)
})

function playEight(seed: number, bay: Bay) {
    const { fight: f } = new Round(seed, 8)
    const gap = f.hall.gap
    const hits = new Map<string, number>()
    while (f.visit === 8) {
        for (const h of crowd(f.play, bay)) {
            hits.set(h, (hits.get(h) ?? 0) + 1)
        }
        f.drop(bay)
        f.next()
    }
    assert.equal(f.memory.wash, bay)
    assert.equal(f.hall.gap, gap)
    const sore = f.memory.sore
    assert.ok(sore)
    assert.equal(hits.get(sore), Math.max(...hits.values()))
    const answers: Bay[] = []
    while (f.visit === 9) {
        assert.equal(f.play.bandage, sore)
        const b = watch(f.play)
        assert.ok(b !== undefined)
        answers.push(b)
        f.drop(b)
        f.next()
    }
    assert.equal(f.play.water, f.memory.wash)
    assert.equal(f.play.crew.Pack?.bay, f.play.water)
    return { answers, sore }
}

test('Two visits with the same starting hand remember different blows on visit eight', () => {
    let changed = 0
    let injuries = 0
    for (let seed = 1; seed <= 100; seed++) {
        const left = playEight(seed, 0)
        const right = playEight(seed, 2)
        if (left.answers.some((b, i) => b !== right.answers[i])) {
            changed++
        }
        if (left.sore !== right.sore) {
            injuries++
        }
    }
    console.table({ changed, injuries })
    assert.ok(changed >= 90 && injuries > 50)
})

test('On the same toss of the dice, each kind of scar can change the next run', () => {
    // Clone the same nine visits twice and vary just one fact before the next formation.
    // A change of bandage alone does not count.
    let ladder = 0
    let wrap = 0
    let wash = 0
    for (let seed = 1; seed <= 150; seed++) {
        const reply = (injury: 'Rung' | 'Mallet', cut: Bay, flood: Bay) => {
            const { fight: f } = new Round(seed, 9)
            f.drop(watch(f.play))
            f.hall.gap = cut
            f.memory = { wash: flood, sore: injury }
            f.next()
            return f.play
        }
        const control = reply('Mallet', 0, 0)
        if (control.climb !== reply('Mallet', 2, 0).climb) {
            ladder++
        }
        if (control.climb !== reply('Rung', 0, 0).climb) {
            wrap++
        }
        if (control.carrier !== reply('Mallet', 0, 2).carrier) {
            wash++
        }
    }
    assert.ok(ladder > 20 && wrap > 15 && wash > 5)
})

test('Water spoils a climb, ballast restores it and a pier transfers the load.', () => {
    const above = new Round(12, 12).fight.play
    assert.ok(above.climb !== undefined && above.water === above.climb)
    assert.ok(above.pier !== undefined)
    assert.equal(crossing(above).bay, above.pier)
    const loose = { ...above, pier: undefined }
    assert.notEqual(crossing(loose).bay, loose.climb)
    assert.equal(crossing({ ...loose, brace: true }).bay, loose.climb)
    let doubled = 0
    let turns = 0
    let changes = 0
    for (let seed = 1; seed <= 100; seed++) {
        const { fight: f } = new Round(seed, 10)
        for (;;) {
            const p = f.play
            for (const bay of bays) {
                assert.ok(crowd(p, bay).length <= 3 && crowd(p, bay).length > 0)
            }
            if (p.pier !== undefined) {
                assert.equal(p.crew.Hook?.bay, p.pier)
                assert.notEqual(p.pier, p.water)
                assert.notEqual(p.pier, 1)
            }
            if (p.brace) {
                assert.equal(p.crew.Pack?.bay, p.water)
            }
            const moves = [
                p.catch !== undefined,
                p.taut && p.mate === 'Coil',
                p.bait,
                p.climb !== undefined,
                p.brace,
                p.pier !== undefined,
                p.swing !== undefined,
            ]
            if (moves.filter(Boolean).length >= 2) {
                doubled++
            }
            if (p.climb !== undefined && p.climb !== watch(p)) {
                changes++
            }
            turns++
            assert.ok(f.drop(watch(p)).stopped)
            if (f.over) {
                break
            }
            f.next()
        }
    }
    console.table({ doubled, turns, changes })
    assert.ok(doubled > turns * 0.8 && changes > 100)
})
