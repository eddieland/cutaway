import assert from 'node:assert/strict'
import { test } from 'node:test'

import {
    TILE,
    TILE_CELLS,
    createTile,
    dartTile,
    fingerprint,
    keptShare,
    marginFor,
    rankedTile,
    thresholdTile,
} from './technique.ts'
import type { ParkSettings, Tile } from './technique.ts'

const SIDE = 16

/** A square of tiles made one at a time, as the exhibit makes them. */
function park(make: (tx: number, tz: number, out: Tile) => Tile, side = SIDE): Tile[] {
    const tiles: Tile[] = []
    for (let tz = 0; tz < side; tz++) {
        for (let tx = 0; tx < side; tx++) {
            const tile = createTile()
            make(tx, tz, tile)
            tiles.push(tile)
        }
    }
    return tiles
}

/** The distance from kept point `n` of a tile to the nearest other kept point, in its tile or the eight round it. */
function nearestOther(tiles: readonly Tile[], side: number, tx: number, tz: number, n: number): number {
    const tile = tiles[tz * side + tx]
    let nearest = Infinity
    for (let o = 0; o < 9; o++) {
        const ox = tx + (o % 3) - 1
        const oz = tz + Math.floor(o / 3) - 1
        const other = ox >= 0 && oz >= 0 && ox < side && oz < side ? tiles[oz * side + ox] : undefined
        for (let m = 0; m < TILE_CELLS; m++) {
            if (other?.kept[m] === 1 && (other !== tile || m !== n)) {
                const dx = (other.x[m] ?? 0) - (tile?.x[n] ?? 0)
                const dz = (other.z[m] ?? 0) - (tile?.z[n] ?? 0)
                nearest = Math.min(nearest, Math.hypot(dx, dz))
            }
        }
    }
    return nearest
}

/** How many points a park kept, the closest pair among them, and how many have a neighbor inside the radius. */
function measure(
    tiles: readonly Tile[],
    side: number,
    radiusM: number,
): { kept: number; closest: number; crowded: number } {
    let kept = 0
    let closest = Infinity
    let crowded = 0
    for (let t = 0; t < side * side; t++) {
        for (let n = 0; n < TILE_CELLS; n++) {
            if (tiles[t]?.kept[n] === 1) {
                const nearest = nearestOther(tiles, side, t % side, Math.floor(t / side), n)
                kept += 1
                closest = Math.min(closest, nearest)
                crowded += nearest < radiusM ? 1 : 0
            }
        }
    }
    return { kept, closest, crowded }
}

test('no kept pair is closer than the radius, at every radius and pass count, across tile borders', () => {
    for (const radiusM of [1.5, 2, 3]) {
        for (const passes of [1, 2, 3]) {
            const settings: ParkSettings = { seed: 7, radiusM, passes }
            const tiles = park((tx, tz, out) => rankedTile(settings, tx, tz, out), 6)
            const { closest, crowded, kept } = measure(tiles, 6, radiusM)
            assert.ok(closest >= radiusM, `radius ${radiusM}, ${passes} passes: closest ${closest}`)
            assert.equal(crowded, 0)
            assert.ok(kept > 100)
        }
    }
})

test('a thousand seeds: a tile and its own count of the closest pair never fall under the radius', () => {
    const tile = createTile()
    for (let seed = 1; seed <= 1000; seed++) {
        rankedTile({ seed, radiusM: 2, passes: 3 }, seed % 7, -(seed % 5), tile)
        assert.ok(tile.closestM >= 2, `seed ${seed}: ${tile.closestM}`)
        assert.equal(tile.crowded, 0)
    }
})

test('the count kept after each pass: about 10,900, 15,800 and 16,700 of 65,536 at radius 2', () => {
    const counts = [1, 2, 3].map((passes) => {
        const settings: ParkSettings = { seed: 1, radiusM: 2, passes }
        return measure(
            park((tx, tz, out) => rankedTile(settings, tx, tz, out)),
            SIDE,
            2,
        ).kept
    })
    assert.ok(Math.abs((counts[0] ?? 0) - 10_900) < 400, `${counts[0]}`)
    assert.ok(Math.abs((counts[1] ?? 0) - 15_800) < 400, `${counts[1]}`)
    assert.ok(Math.abs((counts[2] ?? 0) - 16_700) < 400, `${counts[2]}`)
    // And the share the threshold park is told to match, counted over four tiles, is near the whole park's.
    const share = keptShare({ seed: 1, radiusM: 2, passes: 3 }, createTile())
    assert.ok(Math.abs(share - (counts[2] ?? 0) / 65_536) < 0.03, `${share}`)
})

test('a tile is the same whatever was made before it, and whichever tile asks about a shared border', () => {
    const settings: ParkSettings = { seed: 3, radiusM: 2, passes: 3 }
    const forward = park((tx, tz, out) => rankedTile(settings, tx, tz, out), 5).map((tile) => fingerprint(tile))
    const order = Array.from({ length: 25 }, (_, n) => (n * 7) % 25)
    const tile = createTile()
    for (const n of order) {
        rankedTile(settings, n % 5, Math.floor(n / 5), tile)
        assert.equal(fingerprint(tile), forward[n])
    }
})

test('the margin read grows with each pass: one more pass, two more reaches', () => {
    assert.equal(marginFor(2, 1), 4)
    assert.equal(marginFor(2, 3), 12)
    assert.equal(marginFor(3, 3), 18)
    assert.equal(marginFor(1.4, 1), 2)
    assert.ok(TILE + 2 * marginFor(3, 3) <= 52)
})

test('a loser in the first pass knows the rival that outranked it, within the radius', () => {
    const tile = rankedTile({ seed: 5, radiusM: 2, passes: 1 }, 0, 0, createTile())
    let losers = 0
    for (let n = 0; n < TILE_CELLS; n++) {
        if (tile.kept[n] === 1) {
            assert.ok(Number.isNaN(tile.rivalX[n]))
            continue
        }
        losers += 1
        const d = Math.hypot((tile.rivalX[n] ?? 0) - (tile.x[n] ?? 0), (tile.rivalZ[n] ?? 0) - (tile.z[n] ?? 0))
        assert.ok(d < 2)
    }
    assert.ok(losers > 150)
})

test('the plain threshold at the same count clumps: most points have a neighbor inside the radius', () => {
    const settings: ParkSettings = { seed: 1, radiusM: 2, passes: 3 }
    const share = keptShare(settings, createTile())
    const tiles = park((tx, tz, out) => thresholdTile(settings, share, tx, tz, out))
    const { kept, closest, crowded } = measure(tiles, SIDE, 2)
    assert.ok(Math.abs(kept - 16_700) < 1500, `${kept} kept`)
    assert.ok(closest < 0.2, `closest pair ${closest} m`)
    assert.ok(crowded / kept > 0.65 && crowded / kept < 0.9, `${crowded / kept} crowded`)
    // The tiles' own counts agree with the brute-force one, but for neighbors beyond this park's edge, which only
    // the tiles can see.
    const counted = tiles.reduce((sum, tile) => sum + tile.crowded, 0)
    assert.ok(counted >= crowded && counted - crowded < 0.02 * crowded, `${counted} against ${crowded}`)
})

test('darts keep their distance, and fail the order test', () => {
    const settings: ParkSettings = { seed: 1, radiusM: 2, passes: 3 }
    const side = 4
    const fill = (order: readonly number[]): Tile[] => {
        const tiles: (Tile | null)[] = Array.from({ length: side * side }, () => null)
        for (const n of order) {
            const tx = n % side
            const tz = Math.floor(n / side)
            const others: (Tile | null)[] = []
            for (let oz = tz - 1; oz <= tz + 1; oz++) {
                for (let ox = tx - 1; ox <= tx + 1; ox++) {
                    const inside = ox >= 0 && oz >= 0 && ox < side && oz < side && (ox !== tx || oz !== tz)
                    others.push(inside ? (tiles[oz * side + ox] ?? null) : null)
                }
            }
            tiles[n] = dartTile(settings, tx, tz, others, createTile())
        }
        return tiles.map((tile) => tile ?? createTile())
    }
    const rowByRow = Array.from({ length: side * side }, (_, n) => n)
    const forward = fill(rowByRow)
    const backward = fill(rowByRow.toReversed())
    for (const tiles of [forward, backward]) {
        const { closest, kept } = measure(tiles, side, 2)
        assert.ok(closest >= 2, `closest ${closest}`)
        assert.ok(kept > 600, `${kept} kept`)
    }
    const same = forward.filter((tile, n) => fingerprint(tile) === fingerprint(backward[n] ?? tile)).length
    // Only a tile that was first in both orders could match, and none is.
    assert.ok(same <= 1, `${same} of ${side * side} tiles the same from both directions`)
})
