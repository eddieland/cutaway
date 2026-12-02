import assert from 'node:assert/strict'
import { test } from 'node:test'

import {
    BALL_RADIUS_CELLS,
    GRID,
    TABLE_RADIUS_CELLS,
    createSandTable,
    moveBall,
    reposeGrains,
    setRepose,
    tick,
    totalGrains,
} from './technique.ts'
import type { SandTable } from './technique.ts'
import { advance, trackPoint } from './tracks.ts'
import type { Track, TrackPoint } from './tracks.ts'

const SEED = 24
const point: TrackPoint = { x: 0, y: 0 }

/** Walk the ball along a track for some ticks, a cell a tick, and return where on the track it got to. */
function run(table: SandTable, track: Track, ticks: number, sleeping: boolean, u = 0): number {
    let at = u
    for (let i = 0; i < ticks; i++) {
        at = advance(track, at, 1)
        trackPoint(track, at, point)
        moveBall(table, point.x, point.y)
        tick(table, sleeping)
    }
    return at
}

/** Cells that stand steeper than the angle of repose above a neighbour the ball is not covering. */
function unstableCells(table: SandTable): number {
    const { heights, solid } = table
    const sides = [-1, 1, -GRID, GRID]
    const corners = [-GRID - 1, -GRID + 1, GRID - 1, GRID + 1]
    let count = 0
    for (let c = 0; c < heights.length; c++) {
        if (solid[c] === 1) {
            continue
        }
        const h = heights[c] ?? 0
        const steep = (offset: number, limit: number): boolean => {
            const n = c + offset
            return solid[n] === 0 && table.coveredTick[n] !== table.tick - 1 && h - (heights[n] ?? 0) > limit
        }
        if (sides.some((o) => steep(o, table.reposeSide)) || corners.some((o) => steep(o, table.reposeCorner))) {
            count += 1
        }
    }
    return count
}

test('the raked bed it starts from is stable, even at a low angle of repose', () => {
    const table = createSandTable(SEED, 20)
    assert.equal(table.awakeCount, table.tableCells, 'a new table is all awake')
    assert.equal(unstableCells(table), 0)
    tick(table, true)
    assert.equal(table.checked, table.tableCells)
})

test('the angle of repose becomes a slope in grains per cell', () => {
    assert.equal(reposeGrains(34), 7)
    assert.equal(reposeGrains(45), 10)
    assert.equal(reposeGrains(1), 1, 'never flatter than one grain')
})

test('no grain is made or lost, through thousands of ticks of ploughing and avalanches', () => {
    const table = createSandTable(SEED, 34)
    const before = totalGrains(table)
    const u = run(table, 'star', 1500, true)
    assert.equal(totalGrains(table), before)
    setRepose(table, 18)
    run(table, 'rose', 1500, true, u)
    assert.equal(totalGrains(table), before)
})

test('sleeping changes the work and not the sand: both make the same table, grain for grain', () => {
    const asleep = createSandTable(SEED, 34)
    const everyCell = createSandTable(SEED, 34)
    let checkedAsleep = 0
    let checkedAll = 0
    let at = 0
    for (let i = 0; i < 400; i++) {
        if (i === 200) {
            // A global change in the middle: everything wakes, and both must still agree.
            setRepose(asleep, 25)
            setRepose(everyCell, 25)
        }
        at = advance('star', at, 1)
        trackPoint('star', at, point)
        moveBall(asleep, point.x, point.y)
        moveBall(everyCell, point.x, point.y)
        tick(asleep, true)
        tick(everyCell, false)
        checkedAsleep += asleep.checked
        checkedAll += everyCell.checked
    }
    assert.deepEqual(asleep.heights, everyCell.heights)
    assert.ok(checkedAll > checkedAsleep * 10, `${checkedAll} checks against ${checkedAsleep}`)
})

test('with the ball moving, only a small band of the table is awake', () => {
    const table = createSandTable(SEED, 34)
    run(table, 'star', 300, true)
    let most = 0
    let sum = 0
    for (let i = 0; i < 300; i++) {
        run(table, 'star', 1, true, 300 + i)
        most = Math.max(most, table.checked)
        sum += table.checked
    }
    assert.ok(sum / 300 < table.tableCells * 0.03, `on average ${Math.round(sum / 300)} cells a tick`)
    assert.ok(most < table.tableCells * 0.06, `at most ${most} cells in one tick`)
})

test('stop the ball and the table falls asleep, with no slope left steeper than repose', () => {
    const table = createSandTable(SEED, 34)
    run(table, 'rose', 800, true)
    let ticks = 0
    while (table.awakeCount > 0 && ticks < 5000) {
        tick(table, true)
        ticks += 1
    }
    assert.equal(table.awakeCount, 0, 'everything settled')
    assert.ok(ticks < 400, `settled in ${ticks} ticks`)
    assert.equal(unstableCells(table), 0)
})

test('a lower angle of repose slumps the whole table, then it settles again', () => {
    const table = createSandTable(SEED, 34)
    run(table, 'star', 600, true)
    setRepose(table, 15)
    tick(table, true)
    assert.equal(table.checked, table.tableCells, 'every cell is checked once')
    assert.ok(table.toppled > 1000, `${table.toppled} cells slid at once`)
    let ticks = 0
    while (table.awakeCount > 0 && ticks < 5000) {
        tick(table, true)
        ticks += 1
    }
    assert.equal(table.awakeCount, 0)
    assert.equal(unstableCells(table), 0)
})

test('the ball cuts a groove and heaps ridges beside it', () => {
    const table = createSandTable(SEED, 34)
    const centre = (GRID - 1) / 2
    // A straight run along the middle row, then rest.
    for (let i = 0; i <= 80; i++) {
        moveBall(table, centre - 40 + i, centre)
        tick(table, true)
    }
    const row = Math.round(centre)
    const groove = table.heights[row * GRID + Math.round(centre)] ?? 0
    let ridge = 0
    for (let dy = BALL_RADIUS_CELLS; dy <= BALL_RADIUS_CELLS + 6; dy++) {
        ridge = Math.max(ridge, table.heights[(row + dy) * GRID + Math.round(centre)] ?? 0)
    }
    assert.ok(groove <= 2, `groove floor ${groove} grains`)
    assert.ok(ridge >= 36, `ridge ${ridge} grains, against a bed of about 24`)
})

test('every track keeps the ball far enough inside the rim, at a steady speed', () => {
    const centre = (GRID - 1) / 2
    for (const track of ['star', 'rose', 'spiral'] as const) {
        let u = 0
        let prevX = Number.NaN
        let prevY = Number.NaN
        for (let i = 0; i < 6000; i++) {
            u = advance(track, u, 1)
            trackPoint(track, u, point)
            const r = Math.hypot(point.x - centre, point.y - centre)
            assert.ok(r <= TABLE_RADIUS_CELLS - BALL_RADIUS_CELLS - 2, `${track} at ${r.toFixed(1)}`)
            if (i > 0) {
                const step = Math.hypot(point.x - prevX, point.y - prevY)
                assert.ok(step > 0.6 && step < 1.4, `${track} stepped ${step.toFixed(2)} cells`)
            }
            prevX = point.x
            prevY = point.y
        }
    }
})
