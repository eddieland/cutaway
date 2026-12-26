import assert from 'node:assert/strict'
import { test } from 'node:test'

import type { Bay } from './fight.ts'
import { Round } from './round.ts'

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
            const target = f.play.taut ? f.play.other : f.play.carrier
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
