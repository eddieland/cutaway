import assert from 'node:assert/strict'
import { test } from 'node:test'

import { WFC_EVENT, WaveCollapse, buildTileSet, popCount, rotateTile } from './wfc.ts'
import type { WfcTile } from './wfc.ts'

test('a quarter turn moves the north edge to the east', () => {
    const tile: WfcTile = { name: 'bend', edges: [1, 2, 3, 4], weight: 1 }
    assert.deepEqual(rotateTile(tile, 1).edges, [4, 1, 2, 3])
    assert.deepEqual(rotateTile(tile, 4).edges, [1, 2, 3, 4])
})

test('pop count counts options', () => {
    assert.equal(popCount(0), 0)
    assert.equal(popCount(0b1011), 3)
    assert.equal(popCount(0xffffffff), 32)
})

/** Pipes: a line that may not end, in two turns, and an empty tile. Any grid can be filled. */
const PIPES = buildTileSet([
    { name: 'empty', edges: [0, 0, 0, 0], weight: 2 },
    rotateTile({ name: 'line', edges: [1, 0, 1, 0], weight: 1 }, 0),
    rotateTile({ name: 'line', edges: [1, 0, 1, 0], weight: 1 }, 1),
    rotateTile({ name: 'bend', edges: [1, 1, 0, 0], weight: 1 }, 0),
    rotateTile({ name: 'bend', edges: [1, 1, 0, 0], weight: 1 }, 1),
    rotateTile({ name: 'bend', edges: [1, 1, 0, 0], weight: 1 }, 2),
    rotateTile({ name: 'bend', edges: [1, 1, 0, 0], weight: 1 }, 3),
])

test('a tile only allows neighbours whose touching edge matches', () => {
    const n = PIPES.tiles.length
    // East (direction 1) of a horizontal line (tile 2: edges 0,1,0,1) must have a pipe on its west edge.
    const east = PIPES.allow[n + 2] ?? 0
    for (let b = 0; b < n; b++) {
        assert.equal(((east >>> b) & 1) === 1, PIPES.tiles[b]?.edges[3] === 1)
    }
})

test('a solve decides every cell, one decision per step, and finishes', () => {
    const wave = new WaveCollapse(PIPES, 12, 9, { seed: 3, backtracking: true, pick: 'fewest' })
    assert.equal(wave.decided(), 0)
    assert.equal(wave.step(), true)
    assert.equal(wave.stats.decisions, 1)
    assert.ok(wave.decided() >= 1)
    wave.solve()
    assert.equal(wave.finished, true)
    assert.equal(wave.decided(), 12 * 9)
    assert.equal(wave.lastEvent, WFC_EVENT.finished)
    for (let c = 0; c < 12 * 9; c++) {
        assert.ok(wave.tileAt(c) >= 0)
    }
})

test('the same seed takes the same steps', () => {
    const a = new WaveCollapse(PIPES, 10, 10, { seed: 5, backtracking: true, pick: 'random' })
    const b = new WaveCollapse(PIPES, 10, 10, { seed: 5, backtracking: true, pick: 'random' })
    for (let i = 0; i < 30; i++) {
        a.step()
        b.step()
        assert.deepEqual(a.domain, b.domain)
    }
})

test('rules nothing can satisfy end in failure with backtracking, and in holes without', () => {
    // Two tiles that cannot stand beside each other or themselves: no grid wider than one cell fits.
    const hopeless = buildTileSet([
        { name: 'a', edges: [0, 1, 0, 2], weight: 1 },
        { name: 'b', edges: [0, 3, 0, 4], weight: 1 },
    ])
    const backtracking = new WaveCollapse(hopeless, 3, 1, {
        seed: 1,
        backtracking: true,
        pick: 'fewest',
        backtracksPerAttempt: 4,
        maxRestarts: 2,
    })
    backtracking.solve()
    assert.equal(backtracking.failed, true)
    assert.equal(backtracking.stats.restarts, 2)
    const without = new WaveCollapse(hopeless, 3, 1, { seed: 1, backtracking: false, pick: 'fewest' })
    without.solve()
    assert.equal(without.failed, false)
    assert.ok(without.holes() > 0)
    assert.ok(without.stats.contradictions > 0)
})
