import assert from 'node:assert/strict'
import test from 'node:test'

import { NIGHTS, RULES, Raid } from '../../../apps/lab/src/let-one-go/raid.ts'
import { PLANS, play } from './bot.ts'

const plan = (name: string) => {
    const found = PLANS[name]
    assert.ok(found !== undefined, name)
    return found
}

const night = (raid: Raid): void => {
    raid.startNight()
    while (raid.phase === 'night') {
        raid.step()
    }
}

const total = (name: string): number => [1, 2, 3, 4, 5, 6].reduce((sum, seed) => sum + play(seed, plan(name)).crates, 0)

test('the same seed is the same game', () => {
    const [a, b] = [play(4, plan('bait and channel')), play(4, plan('bait and channel'))]
    assert.deepEqual(a.reports, b.reports)
})

test('letting some go keeps more crates than killing all at the vault', () => {
    const bait = total('bait and channel')
    const kill = total('kill all at the vault: guns move to the trails')
    assert.ok(bait >= kill + 24, `${bait} against ${kill}`)
})

test('trails halve, and the dead leave none', () => {
    const raid = new Raid(3, 360, 520)
    night(raid)
    const [first] = raid.trails
    assert.ok(first !== undefined)
    assert.equal(first.strength, 1)
    assert.equal(raid.trails.length, RULES.crates - raid.crates)
    night(raid)
    assert.equal(first.strength, 0.5)
})

test('no crate is made or lost on the way, whatever happens to its thief', () => {
    for (const name of ['bait and channel', 'kill all at the vault: a ring']) {
        const raid = play(9, plan(name))
        const home = raid.reports.reduce((sum, report) => sum + report.vaultHome, 0)
        assert.equal(raid.crates + home, RULES.crates, name)
        assert.ok(raid.reports.length <= NIGHTS)
    }
})
