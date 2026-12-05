import assert from 'node:assert/strict'
import { test } from 'node:test'

import { WFC_DX, WFC_DZ, WaveCollapse } from '@cutaway/core'

import { TOWN_CELLS, socketsFit, townTiles } from './technique.ts'

const town = townTiles()
const SEEDS = 200

function solve(seed: number, backtracking: boolean, pick: 'fewest' | 'random' = 'fewest'): WaveCollapse {
    const wave = new WaveCollapse(town.set, TOWN_CELLS, TOWN_CELLS, { seed, backtracking, pick })
    wave.solve()
    return wave
}

test('28 tiles, and every rule works both ways', () => {
    assert.equal(town.set.tiles.length, 28)
    const n = town.set.tiles.length
    for (let d = 0; d < 4; d++) {
        for (let a = 0; a < n; a++) {
            for (let b = 0; b < n; b++) {
                const ab = ((town.set.allow[d * n + a] ?? 0) >>> b) & 1
                const ba = ((town.set.allow[((d + 2) % 4) * n + b] ?? 0) >>> a) & 1
                assert.equal(ab, ba)
            }
        }
    }
})

/** Every touching pair of a solved town fits: east and south of each cell, so each pair once. */
function checkFits(wave: WaveCollapse, seed: number): void {
    for (let cell = 0; cell < TOWN_CELLS * TOWN_CELLS; cell++) {
        const x = cell % TOWN_CELLS
        const z = Math.floor(cell / TOWN_CELLS)
        const here = town.set.tiles[wave.tileAt(cell)]
        assert.ok(here !== undefined, `seed ${seed}: cell ${x}, ${z} undecided`)
        for (const d of [1, 2]) {
            const nx = x + (WFC_DX[d] ?? 0)
            const nz = z + (WFC_DZ[d] ?? 0)
            const there = nx < TOWN_CELLS && nz < TOWN_CELLS ? town.set.tiles[wave.tileAt(nz * TOWN_CELLS + nx)] : null
            if (there === null) {
                continue
            }
            assert.ok(there !== undefined)
            assert.ok(
                socketsFit(here.edges[d] ?? -1, there.edges[(d + 2) % 4] ?? -1),
                `seed ${seed}: ${here.name} and ${there.name} at ${x}, ${z}`,
            )
        }
    }
}

test('a solved town satisfies every adjacency rule, in every one of 200 towns', () => {
    for (let seed = 1; seed <= SEEDS; seed++) {
        const wave = solve(seed, true)
        assert.equal(wave.failed, false, `seed ${seed} failed`)
        assert.equal(wave.decided(), TOWN_CELLS * TOWN_CELLS)
        checkFits(wave, seed)
    }
})

test('the same seed gives the same town, and another seed another', () => {
    const a = solve(7, true)
    const b = solve(7, true)
    assert.deepEqual(a.domain, b.domain)
    assert.deepEqual(a.stats, b.stats)
    assert.notDeepEqual(solve(8, true).domain, a.domain)
})

test('contradictions are left as holes without backtracking, and none are left with it', () => {
    let holedWithout = 0
    let holedWith = 0
    let met = 0
    for (let seed = 1; seed <= SEEDS; seed++) {
        holedWithout += solve(seed, false).holes() > 0 ? 1 : 0
        const wave = solve(seed, true)
        holedWith += wave.holes() > 0 ? 1 : 0
        met += wave.stats.contradictions
    }
    // Measured: 171 of 200 towns have holes without backtracking; with it, none, though it met about 3 a town.
    assert.ok(holedWithout > SEEDS / 2, `${holedWithout} towns with holes`)
    assert.equal(holedWith, 0)
    assert.ok(met > SEEDS, `${met} contradictions met`)
})

test('choosing the most constrained cell first meets fewer contradictions than choosing at random', () => {
    let fewest = 0
    let random = 0
    for (let seed = 1; seed <= 50; seed++) {
        fewest += solve(seed, false).holes()
        random += solve(seed, false, 'random').holes()
    }
    // Measured over 200 towns: about 2 holes a town against about 8.
    assert.ok(random > fewest * 2, `fewest ${fewest}, random ${random}`)
})
