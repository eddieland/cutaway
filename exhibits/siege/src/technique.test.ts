import assert from 'node:assert/strict'
import { test } from 'node:test'

import { FlowSolver, SIEGE_DEFAULT, createSiege, pathSteps, setTowersBlock, towerPrice } from '@cutaway/sim'

import { fastForward, refusalText, stepsUnderFire, tapCell, tracePath } from './technique.ts'

const DT = 1 / 60

test('a tap builds, a second tap on the same cell sells, and a refused tap says why', () => {
    const siege = createSiege()
    const scratch = new FlowSolver(siege.grid)
    assert.deepEqual(tapCell(siege, scratch, 8, 4), { action: 'built', verdict: 'ok' })
    assert.equal(siege.towerCount, 1)
    assert.deepEqual(tapCell(siege, scratch, 8, 4), { action: 'sold', verdict: 'ok' })
    assert.equal(siege.towerCount, 0)
    assert.deepEqual(tapCell(siege, scratch, 0, 4), { action: 'refused', verdict: 'edge' })
    siege.money = 0
    const refused = tapCell(siege, scratch, 8, 4)
    assert.equal(refused.verdict, 'money')
    assert.equal(refusalText(refused.verdict, towerPrice(siege)), `a tower costs ${SIEGE_DEFAULT.towerCost}`)
    assert.equal(refusalText('seals', 0), 'that would seal the gate')
})

test('the traced path follows the field; a fence bends it, and only the towers by the gap have it in range', () => {
    const siege = createSiege()
    const scratch = new FlowSolver(siege.grid)
    const path = new Int32Array(siege.grid.width * siege.grid.height)
    // A path of n steps visits n + 1 cells.
    assert.equal(tracePath(siege, path), pathSteps(siege) + 1)
    assert.equal(stepsUnderFire(siege, path, tracePath(siege, path)), 0)

    siege.money = 1e6
    tapCell(siege, scratch, 10, 6)
    const one = stepsUnderFire(siege, path, tracePath(siege, path))
    assert.ok(one >= 3 && one <= 7, `${one} cells of the path in range of one tower beside it`)

    for (let cy = 0; cy < SIEGE_DEFAULT.height - 1; cy++) {
        tapCell(siege, scratch, 14, cy)
    }
    // A diagonal step is two of the field's steps, so the cells visited are at most the steps plus one.
    const cells = tracePath(siege, path)
    assert.ok(
        cells <= pathSteps(siege) + 1 && cells > pathSteps(siege) / 2,
        `${cells} cells, ${pathSteps(siege)} steps`,
    )
    assert.ok(pathSteps(siege) > SIEGE_DEFAULT.width - 1)
    // The path now dips to the gap at the bottom of column 14, out of the first tower's reach. Of the eleven
    // towers in the fence, the ones by the gap are the ones the path passes.
    const byTheGap = stepsUnderFire(siege, path, cells)
    assert.ok(byTheGap >= 4 && byTheGap <= 7, `${byTheGap} cells of the bent path in range`)
    let dipped = false
    for (let p = 0; p < cells; p++) {
        dipped ||= Math.floor((path[p] ?? 0) / siege.grid.width) === SIEGE_DEFAULT.height - 1
    }
    assert.ok(dipped, 'the path goes through the gap')
})

test('with towers not blocking, the path is the straight one whatever is built', () => {
    const siege = createSiege()
    const scratch = new FlowSolver(siege.grid)
    fastForward(siege, scratch, 600, DT)
    assert.ok(siege.towerCount >= 11)
    assert.ok(pathSteps(siege) > SIEGE_DEFAULT.width - 1)
    setTowersBlock(siege, false)
    assert.equal(pathSteps(siege), SIEGE_DEFAULT.width - 1)
    setTowersBlock(siege, true)
    assert.ok(pathSteps(siege) > SIEGE_DEFAULT.width - 1)
})

test('fast-forwarding is the same game as playing it tick by tick', () => {
    const a = createSiege()
    const b = createSiege()
    fastForward(a, new FlowSolver(a.grid), 2400, DT)
    const scratch = new FlowSolver(b.grid)
    for (let chunk = 0; chunk < 4; chunk++) {
        fastForward(b, scratch, 600, DT)
    }
    assert.equal(a.kills, b.kills)
    assert.equal(a.money, b.money)
    assert.equal(a.towerCount, b.towerCount)
    assert.ok(a.wave >= 1 && a.kills > 500, `wave ${a.wave + 1}, ${a.kills} kills`)
})
