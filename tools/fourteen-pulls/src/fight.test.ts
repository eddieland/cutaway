import assert from 'node:assert/strict'
import { test } from 'node:test'

import { danger, dodge, Fight, MOVES, REVERSE, WARNING } from '../../../apps/lab/src/fourteen-pulls/fight.ts'
import type { Move } from '../../../apps/lab/src/fourteen-pulls/fight.ts'
import { compareOpeners, score } from './bot.ts'

test('Moss dies, just clears the next Ring while Bea still burns, then moves earlier', () => {
    const f = new Fight(14)
    const moss = f.guild.find((r) => r.name === 'Moss')
    const bea = f.guild.find((r) => r.name === 'Bea')
    assert.ok(moss && bea)
    const opening: number[] = []
    for (let pull = 1; pull <= 3; pull++) {
        if (pull > 1) {
            assert.ok(f.hp)
            f.regroup()
        }
        while (!f.over) {
            f.prepare()
            f.cast('Ring')
            f.strike()
            if (f.beat === 1) {
                opening.push(moss.delayS)
                if (pull === 2) {
                    assert.equal(moss.escaped, 'Ring')
                    assert.equal(bea.hit, true)
                }
            }
        }
        if (pull === 1) {
            assert.equal(moss.hp, 0)
        }
    }
    const [first = 0, second = 0, third = 0] = opening
    assert.ok(first > second && second > third)
    assert.equal(f.hp, 0)
})

test('a predicted dodge is safe from that shape and exposed to its opposite', () => {
    for (const move of MOVES) {
        const f = new Fight(31)
        for (let i = 0; i < 7; i++) {
            f.prepare()
            if (f.guess) {
                assert.equal(f.guess, move)
                checkPrediction(f, move)
                checkImpact(f, REVERSE[move])
                assert.ok(f.traps > 0)
                break
            }
            checkImpact(f, move)
        }
        assert.ok(f.committed)
    }
})

function checkPrediction(f: Fight, move: Move) {
    for (const r of f.guild) {
        if (!r.hp || (r.start.radius === r.home.radius && r.start.angle === r.home.angle)) {
            continue
        }
        assert.ok(!danger(move, r.start))
        assert.ok(danger(REVERSE[move], r.start))
    }
}

function checkImpact(f: Fight, move: Move): void {
    f.cast(move)
    f.strike()
    const sample = { angle: 0, radius: 0 }
    for (const r of f.guild) {
        if (r.hp) {
            dodge(r, WARNING[move], sample)
            assert.equal(danger(move, sample), r.hit)
        }
    }
}

test('changing only the sixth opener catches most of the guild', () => {
    const { pairs, slam, ring } = compareOpeners()
    assert.ok(pairs > 180 && ring - slam > pairs * 9)
})

test('the visible prediction more than pays for the attacks spent teaching it', () => {
    const repeat = score('repeat')
    const random = score('random')
    const betray = score('betray')
    assert.ok(random.mean > repeat.mean + 1)
    assert.ok(betray.mean > random.mean * 1.5)
})

test('rehearsing the opener does not change the roll or the next fight', () => {
    const player = new Fight(8)
    const bot = new Fight(8)
    for (const move of MOVES) {
        player.prepare()
        bot.prepare()
        player.cast('Slam')
        player.cast(move)
        bot.cast(move)
        player.strike()
        bot.strike()
        assert.deepEqual(player.guild, bot.guild)
        assert.equal(player.hp, bot.hp)
    }
})
