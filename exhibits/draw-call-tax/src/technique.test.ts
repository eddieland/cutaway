import assert from 'node:assert/strict'
import { test } from 'node:test'

import {
    MAX_DRAWS_PER_KIND,
    PARK_COUNTS,
    PARK_KINDS,
    PARK_RADIUS_M,
    PARK_TOTAL,
    PER_DRAW_STEPS,
    TaxPlot,
    drawsFor,
    fitTax,
    parkDraws,
    scatterPark,
} from './technique.ts'

test('20,000 objects of three kinds are three draw calls when every call takes all it can', () => {
    assert.equal(
        PARK_COUNTS.reduce((sum, count) => sum + count, 0),
        PARK_TOTAL,
    )
    assert.equal(parkDraws(PER_DRAW_STEPS[0]), 3)
})

test('fewer objects per call is more calls, and no object is left out or drawn twice', () => {
    let previous = 0
    for (const perDraw of PER_DRAW_STEPS) {
        const draws = parkDraws(perDraw)
        assert.ok(draws >= previous, `${perDraw} per call: ${draws} calls`)
        previous = draws
        for (const count of PARK_COUNTS) {
            const calls = drawsFor(count, perDraw, MAX_DRAWS_PER_KIND)
            // Each call takes the same share, rounded up; the last takes what is left.
            const each = Math.ceil(count / calls)
            assert.ok(each * calls >= count && each * (calls - 1) < count)
            assert.ok(each <= Math.max(perDraw, Math.ceil(count / MAX_DRAWS_PER_KIND)))
        }
    }
    assert.equal(parkDraws(500), 34 + 4 + 2)
})

test('the worst case is capped: ten per call is 2,000 calls, and one per call would be no more than 3,700', () => {
    assert.equal(parkDraws(10), 1700 + 200 + 100)
    assert.equal(parkDraws(1), 1700 + 1700 + 1000)
    assert.equal(drawsFor(0, 10, MAX_DRAWS_PER_KIND), 0)
})

test('the park is the same for the same seed, inside its disk, and sorted by kind', () => {
    const park = scatterPark(4)
    const again = scatterPark(4)
    assert.equal(park.count, PARK_TOTAL)
    assert.deepEqual(park.x, again.x)
    assert.notDeepEqual(park.x, scatterPark(5).x)
    for (let kind = 0; kind < PARK_KINDS.length; kind++) {
        assert.equal(park.kindStart[kind + 1]! - park.kindStart[kind]!, PARK_COUNTS[kind])
    }
    for (let i = 0; i < park.count; i++) {
        assert.ok(Math.hypot(park.x[i]!, park.z[i]!) <= PARK_RADIUS_M + 1e-3)
    }
})

test('a line through costs that really are "fixed plus so much per call" gives back the price of a call', () => {
    const plot = new TaxPlot()
    for (const draws of [3, 40, 200, 1000, 2000]) {
        plot.add(draws, 1.5 + draws * 0.004)
    }
    const tax = { msPerDraw: 0, baseMs: 0 }
    assert.equal(fitTax(plot, tax), true)
    assert.ok(Math.abs(tax.msPerDraw - 0.004) < 1e-5)
    assert.ok(Math.abs(tax.baseMs - 1.5) < 1e-3)
})

test('a point is a running average of its frames, and one point is not yet a line', () => {
    const plot = new TaxPlot()
    const tax = { msPerDraw: 0, baseMs: 0 }
    plot.add(3, 2)
    assert.equal(fitTax(plot, tax), false)
    for (let frame = 0; frame < 200; frame++) {
        plot.add(3, 4)
    }
    assert.equal(plot.count, 1, 'the same draw-call count is the same point')
    assert.equal(plot.frames[0], 201)
    assert.ok(Math.abs(plot.ms[0]! - 4) < 0.01, 'it has settled on the newer cost')
    plot.clear()
    assert.equal(plot.count, 0)
})
