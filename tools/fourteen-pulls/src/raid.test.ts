import assert from 'node:assert/strict'
import { test } from 'node:test'

import { BURN_S, END_S, MAX_PULLS, Raid } from '../../../apps/lab/src/fourteen-pulls/raid.ts'
import { play } from './bot.ts'

const STEP_S = 1 / 30

function runToImpact(raid: Raid) {
    while (raid.phase === 'raid' && !raid.lastImpact) {
        raid.step(STEP_S)
    }
}

function runToEnd(raid: Raid) {
    while (raid.phase === 'raid') {
        raid.step(STEP_S)
    }
    assert.ok(raid.timeS >= BURN_S && raid.timeS <= END_S + STEP_S)
}

test('one raider learns the fault while a guildmate is still caught', () => {
    const raid = new Raid(7)
    const vex = raid.guild.find((raider) => raider.name === 'Vex')
    const wick = raid.guild.find((raider) => raider.name === 'Wick')
    assert.ok(vex && wick)
    raid.start('fault')
    runToImpact(raid)
    assert.equal(vex.death, 'fault')
    runToEnd(raid)
    raid.start('fault')
    runToImpact(raid)
    assert.equal(vex.pastDeath, 'fault')
    assert.equal(vex.dodgedAtS, raid.lastImpact?.atS)
    assert.equal(wick.death, 'fault')
    runToEnd(raid)
    raid.start('fault')
    raid.step(STEP_S)
    raid.step(STEP_S)
    assert.equal(vex.read, 'fault')
    runToImpact(raid)
    assert.equal(raid.lastImpact?.hits, 0)
    runToEnd(raid)
    assert.equal(raid.phase, 'fallen')
})

test('the sixth opener can punish a refuge taught over five pulls', () => {
    const switched = play(7, 'Teach and betray').attempts[5]?.opener
    const repeated = play(7, 'Teach and betray', true).attempts[5]?.opener
    assert.ok(switched && repeated)
    assert.equal(switched.move, 'crown')
    assert.equal(repeated.move, 'pyre')
    assert.ok(switched.hits - repeated.hits >= 5)
    assert.ok(switched.trapped >= 5)
})

test('the final drill abandons guesses and wins with living raiders doing damage', () => {
    const raid = new Raid(7)
    raid.pull = MAX_PULLS - 1
    raid.start('fault')
    for (const habit of raid.habits) {
        habit.move = 'pyre'
        habit.streak = 5
    }
    assert.equal(raid.forecast(0), null)
    runToEnd(raid)
    assert.equal(raid.phase, 'fallen')
    assert.equal(raid.hp, 0)
    assert.equal(raid.alive, 12)
})
