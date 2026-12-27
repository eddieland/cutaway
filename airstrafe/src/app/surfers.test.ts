import assert from 'node:assert/strict'
import { test } from 'node:test'

import type { PersonId } from '../ladder/people.ts'
import type { Row } from './rivals.ts'
import { besideOf, BOT, fastestOf, sameOrFastest, surfersOf } from './surfers.ts'

const row = (id: PersonId | null, timeMs: number | null, busy = false): Row => ({
    id,
    name: id ?? 'You',
    about: '',
    timeMs,
    splitsMs: [],
    curve: [],
    busy,
})
const ROWS = [row('alien', 13_000), row('sable', 17_000), row('moss', null, true), row('pip', null), row(null, null)]

test('everybody has a row, the player once they have a time, and the bot comes last', () => {
    assert.deepEqual(
        surfersOf(ROWS).map(({ who, time, ready }) => [who, time, ready]),
        [
            ['alien', '13.00', true],
            ['sable', '17.00', true],
            ['moss', 'practicing', false],
            ['pip', 'no finish yet', false],
            ['bot', 'shows the way', true],
        ],
    )
    assert.ok(surfersOf([row(null, 20_000)]).some(({ who, ready }) => who === 'best' && ready))
})

test('the next one to watch is the next one with a run, round and round', () => {
    const surfers = surfersOf(ROWS)
    assert.equal(besideOf(surfers, 'alien', 1).who, 'sable')
    assert.equal(besideOf(surfers, 'sable', 1).who, 'bot')
    assert.equal(besideOf(surfers, 'bot', 1).who, 'alien')
    assert.equal(besideOf(surfers, 'alien', -1).who, 'bot')
    assert.equal(besideOf(surfersOf([]), 'alien', 1).who, 'bot')
})

test('on another course it is the same surfer, or the fastest there, or the bot', () => {
    assert.equal(sameOrFastest(surfersOf(ROWS), 'sable').who, 'sable')
    assert.equal(sameOrFastest(surfersOf(ROWS), 'moss').who, 'alien')
    assert.equal(sameOrFastest(surfersOf([row('pip', null)]), 'pip'), BOT)
    assert.equal(fastestOf(surfersOf([row(null, 12_000), ...ROWS]))?.who, 'best')
    assert.equal(fastestOf([BOT]), null)
})
