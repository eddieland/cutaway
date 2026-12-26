import assert from 'node:assert/strict'
import { test } from 'node:test'

import { crossing } from './fight.ts'
import type { Bay } from './fight.ts'
import { Round, visitNumber } from './round.ts'

function run(strategy: 'alert' | 'late' | 'still' | 'split', lift: boolean) {
    const round = new Round(81)
    const f = round.fight
    const visits: number[] = []
    let start = 0
    let pin = 0
    for (let i = 0; i < 1000; i++) {
        const { phase } = round
        if (phase === 'home') {
            return { visits, pin, finish: round.elapsedMs, wedges: f.hall.pins.length }
        }
        if (phase === 'wait' && lift) {
            round.tap(1)
        }
        if (phase === 'pin') {
            pin = round.elapsedMs
        }
        if (phase === 'start' || (phase === 'ready' && strategy !== 'still')) {
            if (phase === 'ready') {
                round.tick(strategy === 'late' ? round.durationMs - 1 : 470)
            }
            const target = crossing(f.play).bay
            const pick: Bay = strategy === 'split' && f.turn % 2 === 1 ? (target === 0 ? 1 : 0) : target
            round.tap(pick)
            round.tap(pick === 0 ? 1 : 0)
            assert.equal(round.bay, pick)
        }
        round.tick(round.durationMs - round.ageMs)
        if (round.phase === 'pin' || phase === 'drain') {
            visits.push(round.elapsedMs - start)
            start = round.elapsedMs
        }
    }
    throw new Error('Stalled')
}

test('A tap commits for half a second. Even a perfect defense spends one catch in two visits.', () => {
    for (const player of ['alert', 'late', 'split', 'still'] as const) {
        const fight = run(player, true)
        const automatic = run(player, false)
        assert.equal(fight.wedges, 7)
        assert.equal(fight.visits.length, player === 'still' ? 7 : 14)
        assert.equal(automatic.finish - fight.finish, 4400)
        assert.equal(fight.finish - fight.pin, 8600)
        assert.ok(Math.min(...fight.visits) >= 20000 && Math.max(...fight.visits) <= 40000)
        if (player !== 'still') {
            assert.ok(fight.finish >= 360000 && automatic.finish <= 540000)
        }
    }
})

test('Each lesson has two presentations. Pausing and repainting do not spend another.', () => {
    const r = new Round(51)
    const f = r.fight
    const shown = new Map<string, number>()
    const moves = new Map<string, number>()
    while (!f.over) {
        if (r.phase === 'start' || r.phase === 'ready') {
            const key = r.teach
            if (key) {
                shown.set(key, (shown.get(key) ?? 0) + 1)
                if (!moves.has(key)) {
                    moves.set(key, f.visit)
                }
            }
            r.paused = true
            r.tick(5000)
            assert.equal(r.teach, key)
            r.paused = false
            r.tick(500)
            r.tap(crossing(f.play).bay)
            assert.equal(r.durationMs, 500)
        }
        r.tick(r.durationMs - r.ageMs)
    }
    for (const [key, count] of shown) {
        assert.equal(count, 2, key)
    }
    for (const [i, key] of ['pull', 'slide', 'lamp', 'ladder', 'brace', 'pier', 'swing'].entries()) {
        assert.equal(moves.get(key), (i + 1) * 2, key)
    }
})

test('Practice starts from a played history and waits for the first input', () => {
    for (const value of [null, '', '15', '0', '9.5', '09', '9x']) {
        assert.equal(visitNumber(value), 1)
    }
    for (let n = 1; n <= 14; n++) {
        const r = new Round(15, visitNumber(String(n)))
        const f = r.fight
        r.tick(30000)
        assert.equal(r.phase, 'start')
        assert.equal(f.visit, n)
        assert.equal(f.hall.cuts.length, (n - 1) * 7)
        assert.equal(f.hall.pins.length, Math.floor((n - 1) / 2))
        assert.equal(f.turn, 0)
        r.tap(crossing(f.play).bay)
        r.tick(499)
        assert.equal(r.phase, 'drop')
        r.tick(1)
        assert.equal(f.stops, 1)
    }
})
